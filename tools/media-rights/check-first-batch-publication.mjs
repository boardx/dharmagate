import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {originalIntakePin} from '../canon/first-batch-intake.mjs';
import {join} from 'node:path';
import {openPublicationGate} from './publication-gate.mjs';
import {createOperationsWorkbench} from '../../apps/web/src/operations-workbench/application.mjs';
import {createD1OperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {firstBatch,firstBatchCommit} from '../../apps/web/src/canon-first-batch.mjs';

const [directory,output]=process.argv.slice(2);
const tmp=await mkdtemp(join(tmpdir(),'intake-publication-')),database=join(tmp,'state.db');
const pin=await originalIntakePin('T08n0251',directory,'noncommercial-intact-original');
const intake=command=>execFileSync('python3',[fileURLToPath(new URL('../canon/check_receipt_publication.py',import.meta.url)),
  database,join(directory,pin.unit+'.xml'),command],{input:JSON.stringify(pin)});
intake('acquire');
const db=new DatabaseSync(database),origin='https://dev.invalid';
db.exec(`CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT);
CREATE TABLE dg_ops_events(task_id TEXT,revision INTEGER,payload TEXT,PRIMARY KEY(task_id,revision));
CREATE TABLE dg_ops_requests(actor TEXT,request_id TEXT,digest TEXT,result TEXT,PRIMARY KEY(actor,request_id));
CREATE TABLE local_sessions(token TEXT PRIMARY KEY,role TEXT);
INSERT INTO local_sessions VALUES ('curator','reviewer'),('checker','reviewer'),('compiler','editor'),('guest','member');`);
function stmt(sql,args=[]){
  const query=db.prepare(sql);return {bind:(...v)=>stmt(sql,v),run:()=>query.run(...args),first:()=>query.get(...args),all:()=>({results:query.all(...args)})};
}
const store=createD1OperationsStore({prepare:stmt,batch(stmts){db.exec('BEGIN IMMEDIATE');try{for(const s of stmts)s.run();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}},
  {mutationGuard:({actor})=>stmt("SELECT CASE WHEN EXISTS(SELECT 1 FROM local_sessions WHERE token=? AND role='reviewer') THEN 1 ELSE abs(-9223372036854775808) END",[actor.subject])});
const user=request=>db.prepare('SELECT * FROM local_sessions WHERE token=?').get(request.headers.get('cookie'));
const identity=createIdentityBoundary({readLegacySession:r=>{const u=user(r);return u&&{user:{id:u.token},expires:'2099-01-01T00:00:00Z'};},
  lookupMembership:(id,tenantId)=>{const u=db.prepare('SELECT * FROM local_sessions WHERE token=?').get(id);return u&&{tenantId,subjectId:id,role:u.role};}});
const gate=openPublicationGate({db,origin,tenantId:'local',managedCanonEditions:[{unit:'T08n0251',publicationId:'heart-original',requireIntakeReceipt:true}],identity,assertCurrentActor:(_,request,p)=>{const u=user(request);return u?.role===p.role&&u.token===p.subjectId;}});
const sample=firstBatch.find(e=>e.id==='T08n0251');
const workbench=createOperationsWorkbench({enabled:true,origin,store,authorize(request){const who=user(request);
  return who&&{subject:who.token,scope:'all',allowed:who.role==='reviewer',sessionRevision:'dev',expiresAt:Date.now()+60000};},
  readEvidence:async ref=>({...ref,workId:'local-proof',current:true,published:true,actions:{read:true},contentSha256:ref.versionId==='publisher-header'?sample.headerSha256:'c'.repeat(64)})});
const router=createRouter({fetch:()=>new Response(null,{status:404})},'',{operationsWorkbench:workbench,publicationGate:gate});
const req=(path,as,body,form=false)=>new Request(origin+path,{method:body?'POST':'GET',headers:{...(as?{cookie:as}:{}),...(body?{origin,'sec-fetch-site':'same-origin',...(!form?{'content-type':'application/json','x-dg-operations':'1'}:{})}:{})},...(body?{body:form?new URLSearchParams(body):JSON.stringify(body)}:{})});
const call=(...args)=>router.fetch(req(...args));
const rights='/api/operations/rights/',review='/admin/rights/publications';
const operation=(asset,op,fields)=>call(rights+asset+'/'+op,'curator',{expectedRevision:op==='register'?0:1,requestId:crypto.randomUUID(),...fields});
const scope={sourceId:'cbeta-intact-'+sample.id,sourceVersion:firstBatchCommit,proof:{versionId:'publisher-header',locator:'availability'},contact:'development reviewer',permissions:{download:'allowed',redistribution:'allowed'},expiresAt:null,dependsOn:[]};
const publicPath=(surface,id)=>'/local-publication/'+surface+'/'+id;
async function approve(id){
  const html=await(await call(review,'checker')).text();
  const card=html.split('<article>').find(s=>s.startsWith('<h2>'+id+'</h2>'));
  const fields=Object.fromEntries([...card.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]+)">/g)].slice(0,3).map(m=>[m[1],m[2]]));
  assert.equal((await call(review,'guest',fields,true)).status,403);
  assert.equal((await call(review,'curator',fields,true)).status,403);
  assert.equal((await call(review,'checker',fields,true)).status,303);
}
const bytes=await readFile(join(directory,sample.id+'.xml'));
try{
  assert.match(await(await call('/admin/rights','curator')).text(),/href="\/admin\/rights\/publications"/);
  assert.equal((await call(review)).status,403);
  for(const purpose of ['public_display','fulltext_index','embedding','rag_quote','model_training']){
    assert.equal((await operation('sutra','register',{registration:{...scope,permissions:{...scope.permissions,[purpose]:'allowed'}}})).status,400);
  }
  assert.equal((await operation('sutra','register',{registration:{...scope,proof:{versionId:'different',locator:'elsewhere'}}})).status,409);
  assert.equal((await operation('sutra','register',{registration:scope})).status,200);
  const stage=(id,surface,dep,bytes)=>gate.stage({request:req('/','compiler'),id,surface,dependencies:[dep],bytes});
  for(const surface of ['index','embedding','answer','training'])await assert.rejects(stage('blocked-'+surface,surface,'sutra',bytes));
  await assert.rejects(stage('modified','intact','sutra',Buffer.concat([bytes,Buffer.from(' ')])));
  await stage('heart-original','intact','sutra',bytes);
  assert.equal((await call(publicPath('intact','heart-original'))).status,404);
  const canonical='/canon/zh/api/source/'+sample.id;
  assert.equal((await call(canonical)).status,404);
  assert.deepEqual(Buffer.from(await(await call(review+'?item=heart-original','checker')).arrayBuffer()),bytes);
  await approve('heart-original');
  const original=await call(publicPath('intact','heart-original'));assert.deepEqual(Buffer.from(await original.arrayBuffer()),bytes);
  assert.deepEqual(Buffer.from(await(await call(canonical)).arrayBuffer()),bytes);
  assert.equal((await call('/canon/zh/api/page/'+sample.id+'?page=1')).status,404);
  assert.match(original.headers.get('link'),/cbeta.org\/copyright/);
  // A same-length corrupt source cannot be masked by an intact copy or by the old receipt.
  const putSource=db.prepare('UPDATE canon_intake SET body=? WHERE unit=?');
  const corrupt=Buffer.from(bytes);corrupt[0]^=1;
  putSource.run(corrupt,sample.id);
  assert.equal((await call(canonical)).status,404);
  putSource.run(bytes,sample.id);
  assert.equal((await call(canonical)).status,200);
  // With the separate publication grant still active, the private operator withdraws only its original.
  intake('withdraw');
  for(const path of [canonical,publicPath('intact','heart-original'),'/canon/zh/api/page/'+sample.id+'?page=1']){
    for(const method of ['GET','HEAD']){
      const result=await router.fetch(new Request(origin+path,{method}));
      assert.equal(result.status,404);assert.equal(await result.text(),'');
    }
  }
  const reopened=openPublicationGate({db,origin,tenantId:'local',identity,assertCurrentActor:()=>false});
  assert.equal((await reopened.canonResponse(req(canonical))).status,404);
  const fixture={...scope,sourceId:'synthetic',sourceVersion:'v1',proof:{versionId:'fixture',locator:'clause'},permissions:{metadata_index:'allowed',public_display:'allowed',rag_quote:'allowed'}};
  assert.equal((await operation('local-meta','register',{registration:fixture})).status,200);
  await assert.rejects(stage('metadata-does-not-grant-index','index','local-meta',Buffer.from('private body')));
  fixture.permissions.fulltext_index='allowed';assert.equal((await operation('local-text','register',{registration:fixture})).status,200);
  for(const surface of ['index','answer']){
    await stage(surface,surface,'local-text',Buffer.from('synthetic '+surface));await approve(surface);
    assert.equal(await(await call(publicPath(surface,surface))).text(),'synthetic '+surface);
  }
  for(const dep of ['local-text','sutra'])assert.equal((await operation(dep,'withdraw',{reason:'development withdrawal',dueAt:new Date(Date.now()+86400000).toISOString()})).status,200);
  for(const [surface,id] of [['intact','heart-original'],['index','index'],['answer','answer']]){
    for(const method of ['GET','HEAD']){
      const r=await router.fetch(new Request(origin+publicPath(surface,id),{method,headers:{'if-none-match':'*',range:'bytes=0-10'}}));
      assert.equal(r.status,404);assert.equal(await r.text(),'');assert.match(r.headers.get('cache-control'),/no-store/);
    }
  }
  assert.equal((await call(canonical)).status,404);
  const cleanup=await(await call(review+'?cleanup=1','checker')).text();
  for(const id of ['heart-original','index','answer']){
    const card=cleanup.split('<article>').find(s=>s.startsWith('<h2>'+id+'</h2>')).split('</article>')[0];
    const fields=Object.fromEntries([...card.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]+)">/g)].map(m=>[m[1],m[2]]));
    assert.equal((await call(review,'checker',fields,true)).status,303);
    assert.equal(db.prepare('SELECT length(body) AS n FROM dg_local_publication WHERE id=?').get(id).n,0);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM dg_local_publication_quarantine').get().n,3);
  await writeFile(output,JSON.stringify({realIntact:sample.id,version:firstBatchCommit,bytes:bytes.length,sha256:sample.rawSha256,
    reviewer:'separate local development session',rightsWithdrawals:2,intakeTransientFaultRecovered:true,sameLengthSourceDamage:404,duplicateDeliverySingleReceipt:true,intakeWithdrawalBeforeRightsWithdrawal:true,oldIntakeAfterRestart:404,oldIntactLink:404,oldMainCanonSourceLink:404,syntheticIndex:404,syntheticCachedAnswer:404,
    quarantinedBodies:3,indexNotGrantedByMetadata:true,production:false},null,2)+'\n');
}finally{db.close();await rm(tmp,{recursive:true,force:true});}
