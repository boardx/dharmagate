// Run against two local recovered source trees. All state lives in a new temporary directory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const args=process.argv.slice(2);
const options=new Set();
while(args[0]?.startsWith('--')){
  const option=args.shift();
  assert.ok(['--faults','--reserved-room','--campus'].includes(option)&&!options.has(option),'Unknown or repeated option');
  options.add(option);
}
const faults=options.has('--faults'), reserved=options.has('--reserved-room'), campus=options.has('--campus');
assert.ok(!campus||(!faults&&!reserved),'Use the campus/application replay separately from room checks');
assert.equal(args.length,2,'Expected [--campus | --faults --reserved-room] prior and candidate source directories');
const [prior,candidate]=await Promise.all(args.map(p=>realpath(p)));
const hash=value=>createHash('sha256').update(value).digest('hex');
const workspace=await mkdtemp(join(tmpdir(),'earth-rollback-'));
const database=join(workspace,'applications.sqlite');
const directory='/monastery/earth?lang=en';
const profile='/monastery/earth/sites/DG-01/steward?lang=en';
const guidePath='/monastery/earth/sites/DG-01/guide/huazang?lang=en&globeReturn='+encodeURIComponent('/preview/globe?site=DG-01&point=huazang&lang=en&scene=gate&stop=inside');
const phases=[];
const extra=faults?await import('./earth-rollback-faults.mjs'):null;
const wsPath=faults?await realpath(process.env.DG_FIXED_ROOM_WS||assert.fail('Set DG_FIXED_ROOM_WS to a local ws/wrapper.mjs')):null;
const fixture=join(workspace,'socket-only.html');
const faultReport={scope:'replayed source and loopback WebSocket binding; synthetic broken asset mapping and incompatible join payload'};
const event=reserved?await import('./earth-rollback-event.mjs'):null;
const eventDb=join(workspace,'reserved-room.sqlite');
const eventState={now:Date.now()},reservedRoomPhases=[];
let firstFault;
let service;
let directoryTarget=directory;

async function start(root){
  const modulePath=file=>pathToFileURL(join(root,file)).href;
  const {startStewardPreview}=await import(modulePath('tools/cloud-practice/steward-preview.mjs'));
  service=await startStewardPreview({fixtureAccounts:true,database});
  return {
    room:campus?null:await import(modulePath('apps/web/src/earth/fixed-practice-room.mjs')),
    source:hash(await readFile(join(root,'apps/web/src/earth/site-directory.mjs')))
  };
}
async function stop(){
  if(service){await service.close();service=null;}
}
const get=(path,init)=>fetch(new URL(path===directory?directoryTarget:path,service.origin),{...init,redirect:'manual'});
async function account(alias){
  const writeHeaders={origin:service.origin,'sec-fetch-site':'same-origin'};
  const reply=await get('/en/login?as='+alias,{method:'POST',headers:writeHeaders});
  assert.equal(reply.status,200);
  const cookie=reply.headers.getSetCookie()[0].split(';')[0];
  async function status(){
    const result=await get(profile,{headers:{cookie}});
    assert.equal(result.status,200);
    return result.text();
  }
  return {status,async submit(){
    const token=/name="requestId" value="([^"]+)"/.exec(await status());
    assert.ok(token,'New application form required');
    const reply=await get(profile,{method:'POST',headers:{...writeHeaders,cookie},body:new URLSearchParams({
      requestId:token[1],statement:'Local development submission for checking site records and documenting sources.'
    })});
    assert.equal(reply.status,303);
    assert.match(await status(),/awaiting review/);
  }};
}
async function currentDirectory(){
  const response=await get(directory);
  assert.equal(response.status,200);
  return hash(await response.text());
}
async function anonymousCampus(){
  const landing='/monastery/earth/sites/DG-28/campus?lang=en#stop-temple-3';
  const page=await get(landing);
  assert.equal(page.status,200,landing);
  const html=await page.text();
  assert.ok(html.includes('id="stop-temple-3"'),'Retained campus anchor missing');
  const link=/<a\b[^>]*\bdata-directory-return[^>]*\bhref="([^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;','&');
  const target=new URL(link||'',service.origin);
  assert.equal(target.origin,service.origin);
  assert.equal(target.pathname,'/monastery/earth');assert.equal(target.hash,'#DG-28');
  const returned=await get(target.pathname+target.search);
  assert.equal(returned.status,200);assert.ok((await returned.text()).includes('id="DG-28"'));
  const declared=/<script\b[^>]*\bid="walk-geometry"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1];
  const moduleUrl=new URL(declared?.replaceAll('&amp;','&')||'',new URL(landing,service.origin));
  assert.equal(moduleUrl.origin,service.origin);
  assert.equal(moduleUrl.pathname,'/monastery/earth/sites/DG-28/campus/walk.js');
  const script=moduleUrl.pathname+moduleUrl.search;
  const asset=await get(script);assert.equal(asset.status,200,script);
  assert.match(asset.headers.get('content-type')||'',/javascript/);
  return {landing,returnPath:target.pathname+target.search+target.hash,script,sha256:hash(new Uint8Array(await asset.arrayBuffer()))};
}
async function fixedLobby(room,retainedLink){
  const response=await get(guidePath);
  assert.equal(response.status,200);
  const page=await response.text();
  const link=/href="([^"]*room=huazang-preview)"/.exec(page)?.[1].replaceAll('&amp;','&');
  assert.ok(link);
  if(retainedLink)assert.equal(link,retainedLink);
  const target=new URL(retainedLink||link,service.origin);
  assert.equal(target.searchParams.get('site'),'DG-01');
  const bound=target.searchParams.get('room');
  const instance=room.createFixedPracticeRoom(),wire=[];
  const visitor=instance.connect({id:'local-recovery-participant',send:message=>wire.push(message)});
  try{
    assert.equal(visitor.command({type:'join',room:'different-room'}),false);
    assert.equal(visitor.command({type:'join',name:'Local visitor',room:bound}),true);
    assert.equal(wire.find(x=>x.type==='welcome')?.room,bound);
  }finally{visitor.leave();}
  return link;
}
function records(){
  const db=new DatabaseSync(database,{readOnly:true});
  try{
    const rows=['dg_ops_tasks','dg_ops_events','dg_ops_requests'].map(table=>
      db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all());
    return {rows,digest:hash(JSON.stringify(rows)),counts:rows.map(r=>r.length)};
  }finally{db.close();}
}
try{
  // Historical fixture hosts predate database mode markers. Record ownership of
  // these newly allocated scratch files before handing them to the old host.
  const candidateHost=await import(pathToFileURL(join(candidate,'tools/cloud-practice/steward-preview.mjs')).href);
  if(candidateHost.openDevelopmentDatabase){
    for(const path of reserved?[database,eventDb]:[database])
      (await candidateHost.openDevelopmentDatabase(path,'account-picker-fixture')).close();
  }
  if(reserved){
    const {startStewardPreview}=await import(pathToFileURL(join(prior,'tools/cloud-practice/steward-preview.mjs')).href);
    const schema=await startStewardPreview({fixtureAccounts:true,database:eventDb});await schema.close();
    reservedRoomPhases.push(await event.eventPhase(prior,eventDb,'prior',eventState));
  }
  const old=await start(prior);
  const before=await currentDirectory();
  const priorCampus=await anonymousCampus();
  const lobby=campus?null:await fixedLobby(old.room);
  if(faults){
    faultReport.prior={asset:await extra.directoryAsset(service.origin,false),join:await extra.lobbyHandshake(prior,wsPath,fixture,lobby,false)};
  }
  await (await account('primary')).submit();
  const initial=records();
  assert.deepEqual(initial.counts,[1,1,1]);
  phases.push({phase:'prior',source:old.source,directory:before,anonymousCampus:priorCampus,counts:initial.counts});
  await stop();
  const next=await start(candidate);
  const changed=await currentDirectory();
  const candidateCampus=await anonymousCampus();
  assert.ok(before!==changed||priorCampus.sha256!==candidateCampus.sha256,'Two distinct served directory/campus revisions required');
  assert.match(await (await account('primary')).status(),/awaiting review/);
  await (await account('second')).submit();
  if(!campus)await fixedLobby(next.room,lobby);
  if(reserved)reservedRoomPhases.push(await event.eventPhase(candidate,eventDb,'candidate',eventState));
  const atFailure=records();
  assert.deepEqual(atFailure.counts,[2,2,2]);
  initial.rows.forEach((group,index)=>assert.deepEqual(atFailure.rows[index].slice(0,group.length),group));
  if(faults){
    firstFault=performance.now();
    faultReport.candidate={asset:await extra.directoryAsset(service.origin,true),join:await extra.lobbyHandshake(candidate,wsPath,fixture,lobby,true)};
  }
  // An incorrect candidate mapping points the directory request to an absent asset.
  const misroutedPath='/monastery/earth/development-missing-directory';
  directoryTarget=misroutedPath;
  const failed=await get(directory);
  assert.equal(failed.status,404);
  phases.push({phase:'candidate',source:next.source,directory:changed,anonymousCampus:candidateCampus,fault:{requested:directory,mapped:misroutedPath,status:failed.status},counts:atFailure.counts,digest:atFailure.digest});
  await stop();
  directoryTarget=directory;
  const rollbackStart=performance.now();
  const restored=await start(prior);
  assert.equal(restored.source,old.source);
  const served=await currentDirectory();
  assert.equal(served,before);
  const restoredCampus=await anonymousCampus();
  assert.deepEqual(restoredCampus,priorCampus);
  for(const alias of ['primary','second'])assert.match(await (await account(alias)).status(),/awaiting review/);
  const recoveredLobby=campus?null:await fixedLobby(restored.room,lobby);
  if(reserved)reservedRoomPhases.push(await event.eventPhase(prior,eventDb,'restored',eventState));
  const after=records();
  assert.deepEqual(after.rows,atFailure.rows);
  phases.push({phase:'restored',source:restored.source,directory:served,anonymousCampus:restoredCampus,counts:after.counts,digest:after.digest,retainedFixedLobby:recoveredLobby});
  if(faults){
    const asset=await extra.directoryAsset(service.origin,false),join=await extra.lobbyHandshake(prior,wsPath,fixture,lobby,false);
    assert.deepEqual(asset,faultReport.prior.asset);
    assert.deepEqual(join,faultReport.prior.join);
    assert.deepEqual(records().rows,atFailure.rows);
    faultReport.restored={asset,join,rowsDigest:after.digest};
    faultReport.timingsMs={faultProbeStartToVerifiedRecovery:Math.round(performance.now()-firstFault),
      priorRestartToVerifiedRecovery:Math.round(performance.now()-rollbackStart)};
  }
  console.log(JSON.stringify({...(faults?{faultReport}:{}),...(reserved?{reservedRoomPhases}:{}),scope:campus?'loopback local development; anonymous campus and isolated steward applications only':'loopback development, local accounts and SQLite; fixed public lobby'+(reserved?' and persistently reserved event room':' binding only'),phases},null,2));
}finally{await stop();await rm(workspace,{recursive:true,force:true});}
