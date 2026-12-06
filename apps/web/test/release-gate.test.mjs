import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRelease, inspectReportedRouting, landingPaths } from '../ops/release-gate.mjs';
function fixture() {
  const baseline = {version:'baseline-fixture',bindings:[{name:'TEST_DB',type:'d1',id:'test-only'}],migrationTag:'fixture-lifecycle',runtime:{compatibility_date:'2025-12-01'},assets:{raw_headers:'fixture-header'}};
  const candidate = structuredClone(baseline); candidate.version='candidate-fixture';
  candidate.assets.raw_run_worker_first=[...landingPaths];
  const evidence={source:'official-version-get',candidateVersion:candidate.version,activeBaselineVersion:baseline.version,retainedAssetCollectionVerified:true,supportedAssetRoutingMethod:true,routingSemanticsVerified:true};
  return {baseline,candidate,evidence};
}
test('rejects an unverified routing conflict despite upload HTTP success', () => {
  const input=fixture(); input.candidate.assets.raw_run_worker_first=false;
  assert.equal(assessRelease(input).evidenceReady,false);
});
test('requested metadata or evidence for another version cannot substitute for returned runtime', () => {
  const input=fixture(); input.evidence.source='upload-request';
  assert.equal(assessRelease(input).evidenceReady,false);
  input.evidence.source='official-version-get'; input.evidence.candidateVersion='other';
  assert.equal(assessRelease(input).evidenceReady,false);
});
test('rejects drift, resource loss, lifecycle changes and local release contamination', () => {
  const mutations=[x=>x.evidence.activeBaselineVersion='drift',x=>x.candidate.bindings=[],x=>x.candidate.migrationTag='changed-fixture-lifecycle',x=>x.candidate.runtime={},x=>x.candidate.assets.raw_headers='',x=>x.evidence.containsLocalDatabase=true,x=>x.evidence.containsSecrets=true,x=>x.evidence.containsMigrations=true,x=>x.evidence.retainedAssetCollectionVerified=false,x=>x.evidence.supportedAssetRoutingMethod=false];
  for(const mutate of mutations){const input=fixture();mutate(input);assert.equal(assessRelease(input).evidenceReady,false);}
});
test('synthetic complete evidence exercises pass branch, not a production deployment receipt', () => {
  assert.equal(assessRelease(fixture()).evidenceReady,true);
  assert.equal(assessRelease(fixture()).readyForDeployment,false);
});
test('missing assets metadata is unknown, distinct from explicitly reported false', () => {
  assert.equal(inspectReportedRouting(undefined).status,'unknown');
  assert.equal(inspectReportedRouting({}).status,'unknown');
  assert.equal(inspectReportedRouting({raw_run_worker_first:false}).status,'reported_conflict');
  assert.equal(inspectReportedRouting({run_worker_first:[...landingPaths]}).status,'reported_match');
});
test('a reported match does not prove effective edge routing without verified semantics', () => {
  const input=fixture(); delete input.evidence.routingSemanticsVerified;
  assert.equal(assessRelease(input).reportedRouting.status,'reported_match');
  assert.equal(assessRelease(input).evidenceReady,false);
  input.candidate.assets.raw_run_worker_first=false;
  input.evidence.isolatedCandidateBehaviorVerified=true;
  assert.equal(assessRelease(input).reportedRouting.status,'reported_conflict');
  assert.equal(assessRelease(input).evidenceReady,true);
});

test('inspects actual package bytes against a separate candidate-specific inventory',async t=>{
  const {mkdtemp,mkdir,writeFile,rm,symlink}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {createHash}=await import('node:crypto');
  const {inspectCandidate}=await import('../ops/release-gate.mjs');
  const dir=await mkdtemp(join(tmpdir(),'local-gate-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const digest=body=>createHash('sha256').update(body).digest('hex');
  const worker='export default {}',file='worker.mjs';
  const model=fixture(),inventory={version:model.candidate.version,files:{[file]:digest(worker)}};
  // The original pass branch also requires independent routing evidence when the readback is inconclusive.
  model.evidence.isolatedCandidateBehaviorVerified=true;
  await writeFile(join(dir,file),worker);
  const assess=(input=model,pins=inventory)=>inspectCandidate(input,dir,pins);
  assert.equal((await assess()).readyForDeployment,true);
  for(const [name,body] of [
    ['local.sqlite',''],['migrations/001.sql','select 1;'],['.dev.vars','SYNTHETIC=placeholder'],
    ['payload.bin',Buffer.from('SQLite format 3\0synthetic')],['settings.json','{"client_secret":"unit-test-fixture"}'],
    ['split.txt',' '.repeat(65525)+'-----BEGIN PRIVATE KEY-----']
  ]){
    if(name.includes('/'))await mkdir(join(dir,'migrations'));
    await writeFile(join(dir,name),body);
    const result=await assess(model,{...inventory,files:{...inventory.files,[name]:digest(body)}});
    assert.equal(result.readyForDeployment,false,name);
    assert.match(result.packageCheck.failures.join('\n'),/local state|database or credential/);
    assert.ok(!JSON.stringify(result).includes('unit-test-fixture'));
    await rm(join(dir,name.includes('/')?'migrations':name),{recursive:true});
  }
  await symlink(join(dir,file),join(dir,'alias'));
  assert.match((await assess()).failures.join('\n'),/non-regular entry/);
  await rm(join(dir,'alias'));
  await writeFile(join(dir,'unexpected.js'),'unreviewed');
  assert.match((await assess()).failures.join('\n'),/not in the reviewed inventory/);
  await rm(join(dir,'unexpected.js'));
  await writeFile(join(dir,file),'changed');
  assert.match((await assess()).failures.join('\n'),/digest mismatch/);
  await writeFile(join(dir,file),worker);
  assert.equal((await assess(model,{...inventory,version:'different'})).readyForDeployment,false);
  const changed=structuredClone(model);changed.candidate.bindings.push({name:'unreviewed',type:'service'});
  assert.equal((await assess(changed)).readyForDeployment,false);
  delete changed.candidate.bindings;delete changed.baseline.bindings;
  assert.equal((await assess(changed)).readyForDeployment,false);
  await rm(join(dir,file));
  assert.match((await assess()).failures.join('\n'),/reviewed file missing/);
});

test('binding names and JSON object fields are unordered, nested arrays and resource IDs stay exact',()=>{
  const input=fixture(),first=input.baseline.bindings[0];
  const second={name:'CACHE',type:'kv',id:'local-only',metadata:{parts:['one','two'],mode:'read'}};
  input.baseline.bindings.push(second);
  input.candidate.bindings=[{metadata:{mode:'read',parts:['one','two']},id:second.id,type:second.type,name:second.name},{...first}];
  input.baseline.runtime.flags=['a','b'];
  input.candidate.runtime={flags:['a','b'],compatibility_date:input.baseline.runtime.compatibility_date};
  assert.equal(assessRelease(input).evidenceReady,true);
  for(const edit of [
    x=>x.candidate.bindings[0].metadata.parts.reverse(),x=>x.candidate.bindings[1].id='different',
    x=>x.candidate.runtime.flags.reverse(),
    x=>{for(const side of [x.baseline,x.candidate])side.bindings=[first,first]},
    x=>{for(const side of [x.baseline,x.candidate])side.bindings=[{type:'kv'}]},
    x=>{for(const side of [x.baseline,x.candidate])delete side.runtime},
    x=>{for(const side of [x.baseline,x.candidate])delete side.assets.raw_headers}
  ]){
    const changed=structuredClone(input);edit(changed);assert.equal(assessRelease(changed).evidenceReady,false);
  }
});

test('textual booleans cannot prove readback, retention or routing',()=>{
  for(const field of ['routingSemanticsVerified','retainedAssetCollectionVerified','supportedAssetRoutingMethod']){
    const input=fixture();input.evidence[field]='false';assert.equal(assessRelease(input).evidenceReady,false);
  }
  const input=fixture();input.evidence.routingSemanticsVerified=false;input.evidence.isolatedCandidateBehaviorVerified='false';
  assert.equal(assessRelease(input).evidenceReady,false);
  assert.equal(assessRelease(null).evidenceReady,false);
});
