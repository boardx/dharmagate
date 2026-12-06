import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

test('package and check frozen E01 dependencies offline', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'dg-e01-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const save = (name, data) => writeFile(path.join(root, name), data);
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const run = (script, ...args) => spawnSync(process.execPath, [
    fileURLToPath(new URL(script, import.meta.url)), ...args,
  ], {cwd: root, encoding: 'utf8'});

  const worker = "throw Error('Synthetic candidate must never be executed');\n";
  const asset = "throw Error('Synthetic asset must never be executed');\n";
  const url = '/monastery/walkthrough.js';
  const imports = [
    {path: url, kind: 'dynamic-import'},
    ...['node:events', 'node:async_hooks', 'node:stream', 'async_hooks'].map(path => ({path, kind: 'import-statement'})),
  ];
  await save('candidate.mjs', worker);
  await save('baseline.mjs', 'synthetic baseline');
  await save('BUILD.json', JSON.stringify({
    candidate: {file: 'candidate.mjs', sha256: hash(worker), bytes: Buffer.byteLength(worker)},
    baseline: {worker: 'baseline.mjs', sha256: hash('synthetic baseline'), version: 'synthetic'},
    checks: {imports, exports: ['RealtimeRelay', 'VoiceRoomDO', 'default']},
  }));
  const packaged = run('./package-e01-local-capsule.mjs', 'BUILD.json', 'capsule');
  assert.equal(packaged.status, 0, packaged.stderr);
  const check = (...pins) => run('./check-e01-capsule-dependencies.mjs', 'capsule', 'map.json',...pins);
  await save('map.json', JSON.stringify({assets: []}));
  const missing = check();
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(missing.stdout).dependencies[0].status, 'missing_local_asset');

  await save('walkthrough.js', asset);
  await save('map.json', JSON.stringify({assets: [
    {path: url, file: 'walkthrough.js', bytes: Buffer.byteLength(asset), sha256: hash(asset)},
  ]}));
  const matched = check();
  assert.equal(matched.status, 0, matched.stderr);
  const report = JSON.parse(matched.stdout);
  assert.equal(report.dependencies[0].status, 'local_bytes_match');
  assert.deepEqual(report.dependencies.slice(1).map(i => i.status), Array(4).fill('requires_platform_runtime'));
  assert.equal(report.deploymentReady, false);

  assert.equal(report.assetMapCandidate,'unscoped_local_files');
  assert.equal(check(hash(worker)).status,1,'Unscoped bytes cannot satisfy a same-candidate check');
  const mapping={assets:[{path:url,file:'walkthrough.js',bytes:Buffer.byteLength(asset),sha256:hash(asset)}]};
  await save('map.json',JSON.stringify({...mapping,artifactSha256:hash('other')}));
  assert.match(check().stderr,/different Worker candidate/);
  await save('map.json',JSON.stringify({...mapping,artifactSha256:hash(worker)}));
  assert.match(check(hash('other')).stderr,/Different Worker candidate/);
  const pinned=check(hash(worker));
  assert.equal(pinned.status,0,pinned.stderr);
  assert.equal(JSON.parse(pinned.stdout).assetMapCandidate,'declares_matching_candidate');
  await save('walkthrough.js', asset.toUpperCase());
  const changed = check();
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /Asset digest changed/);
});
