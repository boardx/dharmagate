import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {openPublicationGate} from './publication-gate.mjs';

function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'dg-publication-')), file=join(dir,'synthetic.db');
  const db=new DatabaseSync(file), otherDb=new DatabaseSync(file);
  t.after(()=>{db.close();otherDb.close();rmSync(dir,{recursive:true,force:true});});
  db.exec(`CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,payload TEXT);
    CREATE TABLE sessions(token TEXT PRIMARY KEY,subject TEXT,tenant TEXT,role TEXT);`);
  const session=db.prepare('SELECT * FROM sessions WHERE token=?');
  for (const [subject,role] of [['reviewer','reviewer'],['editor','editor'],['other','reviewer'],['member','member']]){
    db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(subject,subject,'test',role);
  }
  const request=subject=>new Request('https://local.invalid/',{headers:{cookie:subject}});
  const identity=createIdentityBoundary({
    readLegacySession:r=>{const s=session.get(r.headers.get('cookie'));return s&&{user:{id:s.subject},expires:'2099-01-01T00:00:00Z'};},
    lookupMembership:(id,tenant)=>{const s=session.get(id);return s&&{subjectId:s.subject,tenantId:s.tenant,role:s.role};},
  });
  let beforeCommit,onCapture;
  const gate=openPublicationGate({db,tenantId:'test',identity,clock:()=>{if(!db.isTransaction&&onCapture){const f=onCapture;onCapture=null;f(otherDb);}return Date.now();},assertCurrentActor:(_,r,p)=>{
    beforeCommit?.();const s=session.get(r.headers.get('cookie'));
    return s?.subject===p.subjectId&&s.tenant===p.tenantId&&s.role===p.role;
  }});
  function write(assetId,rightsVersion,permissions,status='approved'){
    const row={assetId,category:'asset-rights',status,rightsVersion,proof:{contentSha256:'1'.repeat(64)},reviewedBy:'arbiter',
      registration:{permissions,dependsOn:assetId==='derived'?['source']:[],expiresAt:null}};
    db.prepare('INSERT OR REPLACE INTO dg_ops_tasks VALUES(?,?)').run('rights.'+assetId,JSON.stringify(row));
  }
  const allowed={metadata_index:'allowed',fulltext_index:'allowed',rag_quote:'allowed',public_display:'allowed',download:'allowed',redistribution:'allowed',model_training:'allowed'};
  write('source',1,allowed);write('derived',1,allowed);
  const stage=(id,surface=id,who='editor')=>gate.stage({request:request(who),id,surface,dependencies:['derived'],bytes:Buffer.from('fixture '+surface)});
  const approve=(item,who='reviewer')=>gate.approve(request(who),item.id,item.digest);
  const read=(surface,id=surface,headers={})=>gate.publicResponse(new Request('https://local.invalid/local-publication/'+surface+'/'+id,{headers}));
  return {db,gate,allowed,write,stage,approve,read,onCapture:fn=>onCapture=fn,onCommit:fn=>beforeCommit=fn};
}
test('surface and parent purpose negatives prevent staging bytes and issuing approval',async t=>{
  const f=setup(t);
  for(const [surface,purpose,value] of [['download','download','denied'],['redistribution','redistribution','denied'],['training','model_training','denied'],['original','public_display','unknown']]){
    f.write('source',2,{...f.allowed,[purpose]:value});
    await assert.rejects(f.stage(surface),/UNAVAILABLE/);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM dg_local_publication').get().n,0);
  }
});
test('public old links, populated index and materialized answer cache all consult current authority',async t=>{
  const f=setup(t);
  for(const surface of ['original','index','answer','download','redistribution','training']){
    const item=await f.stage(surface);
    assert.equal((await f.read(surface)).status,404);
    await f.approve(item);
    const r=await f.read(surface);
    if(surface==='training')assert.equal(r.status,404);
    else {assert.equal(await r.text(),'fixture '+surface);assert.equal(r.headers.get('cache-control'),'private, no-store');}
  }
  f.write('source',2,f.allowed,'withdrawn');
  for(const surface of ['original','index','answer','download','redistribution']){
    const r=await f.read(surface,surface,{'if-none-match':'*'});assert.equal(r.status,404);assert.equal(await r.text(),'');
  }
  f.write('source',3,f.allowed);
  assert.equal((await f.read('answer')).status,404);
  const replacement=await f.stage('new-answer','answer');await f.approve(replacement);
  assert.equal((await f.read('answer','new-answer')).status,200);
  assert.equal((await f.read('answer')).status,404);
});
test('reviewer separation, lost role, stale proof, payload corruption and replay',async t=>{
  const f=setup(t);
  await assert.rejects(f.stage('x','original','member'),/UNAVAILABLE/);
  const self=await f.stage('self','original','reviewer');
  await assert.rejects(f.approve(self,'reviewer'),/UNAVAILABLE/);
  await assert.rejects(f.approve(self,'member'),/UNAVAILABLE/);
  await assert.rejects(f.approve({...self,digest:'0'.repeat(64)},'other'),/UNAVAILABLE/);
  f.onCommit(()=>f.db.exec("UPDATE sessions SET role='member' WHERE token='other'"));
  await assert.rejects(f.approve(self,'other'),/UNAVAILABLE/);
  f.onCommit(null);
  assert.equal((await f.read('original','self')).status,404);
  const item=await f.stage('index');
  f.onCommit(()=>f.write('source',2,f.allowed,'withdrawn'));
  await assert.rejects(f.approve(item),/UNAVAILABLE/);
  f.onCommit(null);
  const first=await f.approve(item);assert.deepEqual(await f.approve(item),first);
  f.db.prepare('UPDATE dg_local_publication SET body=? WHERE id=?').run(Buffer.from('bad cache'),'index');
  assert.equal((await f.read('index')).status,404);
});

test('withdrawal committed on a second connection while computing approval survives the failed approval',async t=>{
  const f=setup(t), item=await f.stage('original');
  f.onCapture(other=>{
    const row=JSON.parse(other.prepare("SELECT payload FROM dg_ops_tasks WHERE id='rights.source'").get().payload);
    row.status='withdrawn';row.rightsVersion++;
    other.prepare("UPDATE dg_ops_tasks SET payload=? WHERE id='rights.source'").run(JSON.stringify(row));
  });
  await assert.rejects(f.approve(item),/UNAVAILABLE/);
  assert.equal(JSON.parse(f.db.prepare("SELECT payload FROM dg_ops_tasks WHERE id='rights.source'").get().payload).status,'withdrawn');
  assert.equal((await f.read('original')).status,404);
  f.write('source',3,f.allowed);
  await assert.rejects(f.approve(item),/UNAVAILABLE/);
  await assert.rejects(f.stage('original'),/UNAVAILABLE/);
  const next=await f.stage('fresh','original');await f.approve(next);
  assert.equal((await f.read('original','fresh')).status,200);
});
