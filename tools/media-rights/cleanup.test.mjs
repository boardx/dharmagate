import test from 'node:test';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openQuarantine} from './sqlite-quarantine.mjs';
import {createOperationsWorkbench} from '../../apps/web/src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';
import {cleanupKinds} from '../../apps/web/src/operations-workbench/managed-rights.mjs';
import {runDueCleanup} from '../../apps/web/src/operations-workbench/cleanup-schedule.mjs';

test('two source grants, seven derivatives, provider restart, bounded retries, separate audit and no permanent deletion',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'dg038-')),filename=join(dir,'artifacts.sqlite');
 let db=new DatabaseSync(filename),provider=openQuarantine(db);
 t.after(async()=>{db.close();await rm(dir,{recursive:true,force:true})});
 const server=createServer(async(req,res)=>{
  const parts=[];for await(const chunk of req)parts.push(chunk);
  const body=parts.length?Buffer.concat(parts):undefined;
  const response=await wb.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,body}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port,now=Date.now(),store=createMemoryOperationsStore();
 let clock=now,admin=true,uncertain=true;
 const adapters=Object.fromEntries(cleanupKinds.map(kind=>[kind,{async quarantineIfUnreferenced(pin){
  const receipt=await provider.cleanupAdapters[kind].quarantineIfUnreferenced(pin);
  if(kind==='cache'&&uncertain){uncertain=false;throw Error('local reply was lost after commit')}
  return receipt;
 }}]));
 const wb=createOperationsWorkbench({enabled:true,origin,allowLoopbackPreview:true,allowSyntheticStore:true,store,clock:()=>clock,
  authorize:()=>admin&&{allowed:true,subject:'developer',scope:'all',sessionRevision:'local-v1',expiresAt:clock+60000},
  readEvidence:ref=>({...ref,workId:'dev-mokugyo',current:true,published:true,actions:{read:true},contentSha256:'a'.repeat(64)}),
  readRightsInventory:pin=>provider.readRightsInventory(pin),cleanupAdapters:adapters});
 const call=async(id,op,fields)=>{
  const url=origin+'/api/operations/rights/'+id+(op?'/'+op:'');
  const res=await wb.fetch(new Request(url,op?{method:'POST',headers:{origin,'sec-fetch-site':'same-origin','x-dg-operations':'1','content-type':'application/json'},body:JSON.stringify(fields)}:{}));
  const data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;
 };
 const post=(id,op,rev,fields)=>call(id,op,{requestId:crypto.randomUUID(),expectedRevision:rev,...fields});
 const source=id=>({assetId:id,sourceId:'source-'+id,sourceVersion:'v1',rightsVersion:1});
 for(const id of ['mokugyo','testcard']){
  await post(id,'register',0,{registration:{sourceId:'source-'+id,sourceVersion:'v1',contact:'dev@example.invalid',expiresAt:null,
   permissions:{public_display:'allowed',metadata_index:'allowed'},proof:{versionId:'fixture-v1',locator:'development-license'},dependsOn:[]}});
 }
 const audio=await readFile(new URL('../../apps/web/public/practice-audio/1d9ff7584363-mokugyo.mp3',import.meta.url));
 const fixtureText=new TextEncoder().encode('开发样本 · 木鱼敲击');
 const thumbnail=new TextEncoder().encode('P3\n1 1\n255\n38 71 53\n');
 const byKind={original:audio,copy:audio,cache:audio,thumbnail,captions:new TextEncoder().encode('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n木鱼敲击\n'),
  transcript:fixtureText,index:new TextEncoder().encode(JSON.stringify({term:'木鱼',asset:'compiled'}))};
 const targets=cleanupKinds.map(kind=>({kind,assetId:'compiled',objectId:'dev-'+kind,generation:'v1'}));
 for(const target of targets)provider.add({...target,payload:byKind[target.kind],
  paths:[[source('mokugyo'),source('testcard')]]});
 const shared={kind:'thumbnail',assetId:'shared',objectId:'dev-independent',generation:'v1'};
 provider.add({...shared,payload:thumbnail,paths:[[source('mokugyo')],[source('testcard')]]});
 const auth={ledger:wb.managedRightsLedger,purpose:'public_display'};
 assert.equal((await provider.read(targets[0],auth)).length,audio.length);
 const operate=(id)=>runDueCleanup({load:()=>call(id),submit:(op,body)=>call(id,op,body),withdrawnVersion:2});
 const withdraw=id=>post(id,'withdraw',1,{reason:'local fixture withdrawal',dueAt:new Date(clock+15000).toISOString()});
 await withdraw('mokugyo');
 for(const target of targets)assert.equal(await provider.read(target,auth),null);
 assert.deepEqual(await provider.read(shared,auth),thumbnail);
 const active=await operate('mokugyo');assert.equal(active.state,'retry_wait');
 let detail=await call('mokugyo'),schedule=detail.cleanupSchedules[0];
 assert.equal(schedule.next.at,now+15000);assert.equal(schedule.remaining,1);assert.equal(schedule.overdue,false);
 assert.throws(()=>provider.add({...shared,generation:'late',payload:thumbnail,paths:[[source('mokugyo')]]}),/WITHDRAWN_INVENTORY/);
 const rev=detail.record.revision;
 assert.deepEqual(await operate('mokugyo'),{steps:0,state:'retry_wait'});
 assert.equal((await call('mokugyo')).record.revision,rev);
 db.close();db=new DatabaseSync(filename);provider=openQuarantine(db);
 clock+=16000;
 assert.equal((await call('mokugyo')).cleanupSchedules[0].overdue,true);
 const finished=await promisify(execFile)(process.execPath,['tools/media-rights/run-cleanup.mjs',origin,'mokugyo','2','--watch']);
 const cliReceipt=JSON.parse(finished.stdout);
 assert.equal(cliReceipt.steps,1);assert.equal(cliReceipt.state,'complete');assert.equal(cliReceipt.overdue,true);
 assert.deepEqual(await operate('mokugyo'),{steps:0,state:'complete'});
 detail=await call('mokugyo');
 const seen=detail.events.filter(event=>event.op==='process'&&event.receiptId);
 assert.equal(seen.length,8);assert.equal(new Set(seen.map(event=>event.receiptId)).size,8);
 assert.ok(seen.some(event=>event.status==='retained_shared'));
 assert.equal(db.prepare('SELECT count(*) AS n FROM dg_media_receipts').get().n,8);
 assert.equal(db.prepare('SELECT count(*) AS n FROM dg_media_objects WHERE quarantined=1').get().n,7);
 assert.equal(db.prepare("SELECT length(payload) AS size FROM dg_media_objects WHERE kind='original'").get().size,audio.length);
 assert.equal(detail.cleanupSchedules[0].overdue,true);
 await withdraw('testcard');assert.equal(await provider.read(shared,auth),null);
 assert.equal((await operate('testcard')).state,'complete');
 assert.equal(db.prepare('SELECT count(*) AS n FROM dg_media_objects WHERE quarantined=1').get().n,8);
 assert.equal((await call('mokugyo')).events.length,detail.events.length);
 admin=false;const denied=await wb.fetch(new Request(origin+'/api/operations/rights/mokugyo'));assert.equal(denied.status,401);
});
