import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {reconcileUpload} from '../ops/reconcile-upload-receipt.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(){
  const contract={bindingIdentitySha256:sha('local binding'),durableObjectClassesSha256:sha('local class'),
    migrationHistorySha256:sha('local history'),activeMigrationTag:'local-tag'};
  const previous={id:'prior',artifactSha256:sha('previous-code'),contract};
  const expected={account:'local',worker:'local-worker',attemptTag:'attempt-one',attemptedAt:'2026-01-01T00:00:00Z',
    previous,artifactSha256:sha('candidate-code')};
  const next={id:'next',attemptTag:expected.attemptTag,createdAt:'2026-01-01T00:00:01Z',artifactSha256:expected.artifactSha256,contract};
  const observed={account:'local',worker:'local-worker',versionSource:'official-read-only-version-and-code',
    trafficSource:'official-read-only-active-deployment',observedAt:'2026-01-01T00:00:02Z',
    versions:structuredClone([previous,next]),traffic:[{version:'prior',percent:100}]};
  return {expected,observed};
}

test('read-only reconciliation distinguishes storage, split traffic and active code',()=>{
  const {expected,observed}=fixture();
  for(const [status,traffic] of [
    ['candidate-stored',[{version:'prior',percent:100}]],
    ['split-traffic',[{version:'prior',percent:80},{version:'next',percent:20}]],
    ['candidate-active',[{version:'next',percent:100}]]
  ]){
    const r=reconcileUpload(expected,{...observed,traffic});assert.equal(r.status,status);assert.equal(r.matchingVersion,'next');
    assert.equal(r.automaticUpload,false);assert.equal(r.automaticTrafficChange,false);assert.equal(r.businessDataAction,'none');
  }
});
test('explicit zero allocations reconcile in both directions and preserve other gates',()=>{
  const {expected,observed}=fixture();
  for(const [fraction,status] of [[0,'candidate-stored'],[15,'split-traffic'],[100,'candidate-active']]){
    observed.traffic=[{version:'next',percent:fraction},{version:'prior',percent:100-fraction}];
    const r=reconcileUpload(expected,observed);
    assert.equal(r.status,status);assert.equal(r.candidatePercent,fraction);
    assert.deepEqual(r.activeTraffic,observed.traffic);assert.equal(r.businessDataAction,'none');
  }
  observed.traffic=[{version:'next',percent:0},{version:'prior',percent:100}];
  observed.versions[1].contract={...expected.previous.contract,activeMigrationTag:'different'};
  assert.equal(reconcileUpload(expected,observed).status,'unresolved');
});
test('normalized UTC receipts reject impossible dates and respect precision finer than milliseconds',()=>{
  const {expected,observed}=fixture(),next=observed.versions[1];
  expected.attemptedAt='2026-02-30T00:00:00Z';
  next.createdAt=observed.observedAt='2026-03-02T00:00:00Z';
  assert.equal(reconcileUpload(expected,observed).status,'unresolved');
  expected.attemptedAt='2026-01-01T00:00:00.12345Z';
  next.createdAt='2026-01-01T00:00:00.12344Z';
  observed.observedAt='2026-01-01T00:00:00.12346Z';
  assert.equal(reconcileUpload(expected,observed).status,'unresolved');
  next.createdAt='2026-01-01T00:00:00.12347Z';
  assert.equal(reconcileUpload(expected,observed).status,'unresolved');
  next.createdAt='2026-01-01T00:00:00.1234500Z';
  assert.equal(reconcileUpload(expected,observed).status,'candidate-stored');
});
test('ambiguous, stale, mismatched and lifecycle-changing readbacks stay unresolved',()=>{
  for(const alter of [
    r=>r.versions.pop(),r=>r.versions.push({...r.versions[1],id:'duplicate'}),r=>r.versions[1].artifactSha256=sha('different'),
    r=>r.versions[1].createdAt='2025-12-31T00:00:00Z',r=>r.observedAt='2025-12-31T00:00:00Z',
    r=>r.worker='unrelated',r=>r.versionSource='upload-response',r=>r.traffic[0].percent=20,r=>r.traffic[0].version='unrelated',
    r=>r.versions[1].contract={...r.versions[1].contract,activeMigrationTag:'different'},
    r=>r.versions[1].contract={...r.versions[1].contract,durableObjectClassesSha256:sha('different')},
    r=>r.versions[1].contract={...r.versions[1].contract,migrationHistorySha256:sha('different')},
    r=>r.versions[1].contract={...r.versions[1].contract,bindingIdentitySha256:sha('different')}
  ]){
    const {expected,observed}=fixture();alter(observed);
    const r=reconcileUpload(expected,observed);assert.equal(r.status,'unresolved');assert.equal(r.automaticUpload,false);
  }
});
test('returning local traffic to prior code retains post-change business records',()=>{
  const {expected,observed}=fixture();const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE contributions(id INTEGER PRIMARY KEY,note TEXT NOT NULL)');
    const add=db.prepare('INSERT INTO contributions(note) VALUES (?)');
    add.run('before version switch');
    observed.traffic=[{version:'next',percent:100}];
    assert.equal(reconcileUpload(expected,observed).status,'candidate-active');
    add.run('written under candidate');
    observed.traffic=[{version:'prior',percent:100}];
    const back=reconcileUpload(expected,observed);assert.equal(back.status,'candidate-stored');assert.equal(back.businessDataAction,'none');
    assert.deepEqual(db.prepare('SELECT note FROM contributions ORDER BY id').all().map(r=>r.note),['before version switch','written under candidate']);
  }finally{db.close();}
});

test('offline rollback archive verifies prior code, exact runtime config and retained assets together',async t=>{
  const {inspectRollbackArchive}=await import('../ops/reconcile-upload-receipt.mjs');
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'retained-worker-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const {expected,observed}=fixture(),files={'worker.mjs':'previous-code','config.json':'{"compatibility_date":"2026-01-01"}','icon.svg':'<svg/>'};
  for(const [name,body] of Object.entries(files))await writeFile(join(dir,name),body);
  const inventory=Buffer.from(JSON.stringify({version:'prior',workerFile:'worker.mjs',runtimeConfigFile:'config.json',
    files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,sha(v)]))}));
  const runtime=sha(files['config.json']);
  expected.previous.contract.runtimeConfigSha256=runtime;
  for(const v of observed.versions)v.contract.runtimeConfigSha256=runtime;
  expected.previous.archiveInventorySha256=sha(inventory);
  const check=(buf=inventory)=>inspectRollbackArchive(expected,observed,dir,buf);
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const external=await mkdtemp(join(tmpdir(),'independent-receipts-'));
  t.after(()=>rm(external,{recursive:true,force:true}));
  const paths=['expected','observed','inventory'].map(name=>join(external,name+'.json'));
  await Promise.all([writeFile(paths[0],JSON.stringify(expected)),writeFile(paths[1],JSON.stringify(observed)),writeFile(paths[2],inventory)]);
  const cli=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../ops/reconcile-upload-receipt.mjs',import.meta.url)),paths[0],paths[1],'--check-rollback',dir,paths[2]],{encoding:'utf8'});
  const accepted=cli();assert.equal(accepted.status,0);assert.equal(JSON.parse(accepted.stdout).rollbackArchive.verified,true);
  const first=await check();assert.equal(first.rollbackArchive.verified,true);assert.equal(first.rollbackArchive.checkedFiles,3);
  assert.equal(first.upload.automaticTrafficChange,false);assert.equal(first.upload.businessDataAction,'none');
  const previousOnly={...observed,versions:observed.versions.slice(0,1),traffic:[],trafficSource:null};
  await writeFile(paths[1],JSON.stringify(previousOnly));
  const pending=cli();
  assert.equal(pending.status,2);
  const pendingReport=JSON.parse(pending.stdout);
  assert.equal(pendingReport.upload.status,'unresolved');
  assert.equal(pendingReport.upload.automaticUpload,false);
  assert.equal(pendingReport.upload.automaticTrafficChange,false);
  assert.equal(pendingReport.upload.businessDataAction,'none');
  assert.equal(pendingReport.rollbackArchive.verified,true);
  assert.equal(pendingReport.rollbackArchive.checkedFiles,3);
  for(const alter of [
    r=>r.account='another-account',r=>r.worker='another-worker',r=>r.observedAt='2025-12-31T00:00:00Z',
    r=>r.versionSource='upload-response',r=>r.versions.push(r.versions[0]),r=>r.versions=[],
    r=>r.observedAt='2026-02-30T00:00:00Z',r=>r.versions[0].artifactSha256=sha('other'),r=>r.versions[0].contract.activeMigrationTag='other'
  ]){
    const invalid=structuredClone(previousOnly);
    alter(invalid);
    assert.equal((await inspectRollbackArchive(expected,invalid,dir,inventory)).rollbackArchive.verified,false);
  }
  await writeFile(paths[1],JSON.stringify(observed));
  observed.versions[1].contract.runtimeConfigSha256=sha('changed config');
  assert.equal((await check()).upload.status,'unresolved');
  observed.versions[1].contract.runtimeConfigSha256=runtime;
  assert.equal((await check(Buffer.from('changed inventory'))).rollbackArchive.verified,false);
  for(const name of ['worker.mjs','config.json','icon.svg']){
    await writeFile(join(dir,name),'changed');
    assert.equal((await check()).rollbackArchive.verified,false);
    await writeFile(join(dir,name),files[name]);
  }
  await rm(join(dir,'icon.svg'));assert.equal((await check()).rollbackArchive.verified,false);
  await writeFile(join(dir,'icon.svg'),files['icon.svg']);
  await writeFile(join(dir,'local.sqlite'),'synthetic fixture');
  assert.equal((await check()).rollbackArchive.verified,false);
  const denied=cli();assert.equal(denied.status,2);assert.equal(JSON.parse(denied.stdout).upload.status,'candidate-stored');
  delete expected.previous.archiveInventorySha256;
  assert.equal((await check()).rollbackArchive.verified,false);
  assert.equal(reconcileUpload(expected,observed).status,'candidate-stored');
});
