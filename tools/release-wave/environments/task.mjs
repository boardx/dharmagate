// The launcher supplies a fresh synthetic canary and strips inherited credentials.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {connect} from 'node:net';
import {assessRelease} from '../../../apps/web/ops/release-gate.mjs';
import {openTaskStore, validateProfiles} from './profile.mjs';

const [, , environment, canary] = process.argv;
const config = await readFile(new URL('./profiles.json', import.meta.url), 'utf8');
let profiles;
try { profiles = JSON.parse(config); }
catch { throw Error('INVALID_JSON: profiles.json'); }
validateProfiles(profiles);
const current = openTaskStore(profiles, environment);
const other = openTaskStore(profiles, environment === 'test' ? 'development' : 'test');
const task = {id:'synthetic-task', owner:'local', revision:1};
await current.commit({task, expectedRevision:0, requestId:'synthetic-write', digest:'sample',
  event:{type:'created'}, result:{revision:1}}, {actor:{subject:'local'}, revalidate:async()=>{}});
assert.deepEqual(await current.get(task.id), task);
assert.equal(await other.get(task.id), null);
assert.throws(() => openTaskStore(profiles, 'production'), /LOCAL_TASK_ENVIRONMENT_REQUIRED/);
assert.throws(() => openTaskStore(profiles, undefined), /LOCAL_TASK_ENVIRONMENT_REQUIRED/);
for (const edit of [
  p => { p.test.operations = p.production.operations; },
  p => { p.test.driver = 'remote'; },
  p => { p.test.secretReferences = ['synthetic-literal']; },
  p => { p.test.token = 'synthetic-literal'; },
  p => { delete p.development; },
]) {
  const copy = structuredClone(profiles);
  edit(copy);
  assert.throws(() => openTaskStore(copy, 'test'));
}

assert.deepEqual(Object.keys(process.env), ['LANG']);
await assert.rejects(readFile(canary), {code:'ERR_ACCESS_DENIED'});
await assert.rejects(writeFile(canary, 'unexpected'), {code:'ERR_ACCESS_DENIED'});
await assert.rejects(new Promise((resolve, reject) => {
  const socket = connect(9, '127.0.0.1');
  socket.on('error', reject);
  socket.on('connect', () => { socket.destroy(); resolve(); });
}), {code:'EPERM'});

// Existing candidate gate checks the active version after rollback, plus bindings,
// lifecycle and runtime. Use only synthetic current/previous version descriptors.
const baseline = {version:'previous', bindings:[{name:'OPS', id:profiles[environment].operations}],
  runtime:{compatibility_date:'2025-11-18'}, migrationTag:'fixture-v1', assets:{raw_headers:'fixture'}};
const candidate = {...structuredClone(baseline), version:'candidate'};
const evidence = {source:'official-version-get', candidateVersion:'candidate', activeBaselineVersion:'previous',
  retainedAssetCollectionVerified:true, isolatedCandidateBehaviorVerified:true, supportedAssetRoutingMethod:true};
const diagnostics = assessRelease({baseline,candidate,evidence});
assert.equal(diagnostics.evidenceReady, true);
assert.equal(diagnostics.readyForDeployment, false);
for (const version of [undefined, 'different']) {
  assert.equal(assessRelease({baseline,candidate,evidence:{...evidence, activeBaselineVersion:version}}).evidenceReady, false);
}
const changed = {...candidate, bindings:[]};
assert.equal(assessRelease({baseline,candidate:changed,evidence}).evidenceReady, false);
console.log(JSON.stringify({environment, driver:current.kind, isolatedWrite:true, foreignRead:'denied',
  foreignWrite:'denied', socket:'denied', secretsInherited:0, checkedRollbackBaseline:true}));
