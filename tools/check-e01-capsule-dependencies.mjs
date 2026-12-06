// Usage: node tools/check-e01-capsule-dependencies.mjs CAPSULE_DIRECTORY LOCAL_ASSET_MAP.json [EXPECTED_WORKER_SHA256]
// Asset map entries: {path: '/monastery/walkthrough.js', file: '...', bytes: 123, sha256: '...'}.
// file is relative to the map. Only explicit assets are read. No imported code is executed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, realpath, stat} from 'node:fs/promises';
import {isBuiltin} from 'node:module';
import path from 'node:path';

const [directory, mapPath, expectedWorker] = process.argv.slice(2);
if (![4,5].includes(process.argv.length)) throw Error('Expected capsule, asset map and optional expected Worker SHA-256');
if (expectedWorker !== undefined) assert.match(expectedWorker,/^[a-f0-9]{64}$/,'Invalid expected Worker SHA-256');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const capsuleRoot = await realpath(directory);
const mapFile = await realpath(mapPath);
async function readLocal(root, name) {
  assert.ok(typeof name === 'string' && name.length && !path.isAbsolute(name), 'Expected a relative file path');
  const file = await realpath(path.resolve(root, name));
  const rel = path.relative(root, file);
  assert.ok(rel && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel), 'File outside input directory');
  assert.ok((await stat(file)).isFile(), 'Expected a regular file');
  return readFile(file);
}

const capsule = JSON.parse(await readLocal(capsuleRoot, 'capsule.json'));
assert.equal(capsule.kind, 'private-offline-e01-code-capsule');
assert.equal(capsule.schemaVersion, 1);
assert.equal(capsule.artifact.path, 'worker.mjs');
const artifact = await readLocal(capsuleRoot, 'worker.mjs');
assert.equal(artifact.length, capsule.artifact.bytes);
assert.equal(digest(artifact), capsule.artifact.sha256);
if(expectedWorker!==undefined) assert.equal(capsule.artifact.sha256,expectedWorker,'Different Worker candidate');
const receiptBytes = await readLocal(capsuleRoot, 'build-receipt.json');
assert.equal(digest(receiptBytes), capsule.provenance.buildReceiptSha256);
const receipt = JSON.parse(receiptBytes);
assert.equal(receipt.candidate.sha256, capsule.artifact.sha256);
assert.equal(receipt.candidate.bytes, artifact.length);
assert.deepEqual([...capsule.exports].sort(),[...receipt.checks.exports].sort(),'Capsule exports differ from build receipt');
assert.equal(capsule.provenance.historicalBaselineVersion,receipt.baseline.version,'Different historical baseline');
assert.equal(capsule.provenance.historicalBaselineSha256,receipt.baseline.sha256,'Different historical baseline bytes');
const imports = capsule.dependencies.map(({path, kind}) => ({path, kind}));
assert.deepEqual(imports, receipt.checks.imports.map(({path, kind}) => ({path, kind})));

const mapBytes = await readFile(mapFile);
const map = JSON.parse(mapBytes);
assert.ok(Array.isArray(map.assets), 'Expected an assets array');
const candidateScoped=Object.hasOwn(map,'artifactSha256');
if(candidateScoped) assert.equal(map.artifactSha256,capsule.artifact.sha256,'Asset map belongs to a different Worker candidate');
const verified = new Set();
for (const asset of map.assets) {
  assert.ok(typeof asset.path === 'string' && imports.some(i => i.path === asset.path), 'Asset absent from frozen imports');
  assert.ok(!isBuiltin(asset.path) && !verified.has(asset.path), 'Unexpected runtime or duplicate asset');
  const bytes = await readLocal(path.dirname(mapFile), asset.file);
  assert.equal(bytes.length, asset.bytes, 'Asset size changed');
  assert.equal(digest(bytes), asset.sha256, 'Asset digest changed');
  verified.add(asset.path);
}
const dependencies = imports.map(({path, kind}) => ({
  path, kind, status: isBuiltin(path) ? 'requires_platform_runtime' : verified.has(path) ? 'local_bytes_match' : 'missing_local_asset',
}));
console.log(JSON.stringify({
  artifactSha256: capsule.artifact.sha256,
  assetMapSha256:digest(mapBytes),
  assetMapCandidate:candidateScoped?'declares_matching_candidate':'unscoped_local_files',
  expectedWorkerMatched:expectedWorker===undefined?null:true,
  dependencies,
  resourceContract: capsule.resourceContract,
  deploymentReady: false,
}, null, 2));
if (dependencies.some(d => d.status === 'missing_local_asset') || expectedWorker!==undefined&&!candidateScoped) process.exitCode = 1;
