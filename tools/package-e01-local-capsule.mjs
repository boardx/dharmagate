/** Package an existing frozen E01 artifact for private, offline handoff only.
 * Usage: node tools/package-e01-local-capsule.mjs BUILD.json NEW_OUTPUT_DIRECTORY
 * No credentials, production config, asset discovery, network or runtime execution.
 */
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [buildArg,outArg]=process.argv.slice(2);
if(!buildArg||!outArg)throw Error('Usage: package-e01-local-capsule.mjs BUILD.json NEW_OUTPUT_DIRECTORY');
const root=await realpath(process.cwd());
function local(value){const p=path.resolve(root,value);if(!p.startsWith(root+path.sep))throw Error('PATH_OUTSIDE_PROJECT');return p;}
const hash=b=>createHash('sha256').update(b).digest('hex');
const buildPath=local(buildArg),output=local(outArg),receiptBytes=await readFile(buildPath);
const receipt=JSON.parse(receiptBytes);
assert.match(receipt.candidate.sha256,/^[a-f0-9]{64}$/);
assert.equal(path.basename(receipt.candidate.file),receipt.candidate.file);
const artifactPath=path.join(path.dirname(buildPath),receipt.candidate.file);
const artifact=await readFile(artifactPath);
assert.equal(hash(artifact),receipt.candidate.sha256,'FROZEN_CANDIDATE_CHANGED');
assert.equal(artifact.length,receipt.candidate.bytes);
const baseline=await readFile(local(receipt.baseline.worker));
assert.equal(hash(baseline),receipt.baseline.sha256,'ARCHIVED_BASELINE_CHANGED');
const imports=receipt.checks.imports;
assert.ok(Array.isArray(imports));
const exports=[...receipt.checks.exports].sort();
assert.deepEqual(exports,['RealtimeRelay','VoiceRoomDO','default']);
const manifest={
 schemaVersion:1,kind:'private-offline-e01-code-capsule',
 artifact:{path:'worker.mjs',bytes:artifact.length,sha256:hash(artifact)},
 provenance:{buildReceiptSha256:hash(receiptBytes),packagerSha256:hash(await readFile(new URL(import.meta.url))),historicalBaselineVersion:receipt.baseline.version,historicalBaselineSha256:hash(baseline)},
 exports,
 dependencies:imports.map(({path,kind})=>({path,kind,availability:'not_verified_in_capsule'})),
 resourceContract:{assets:'not_included_or_verified',bindings:'not_included_or_verified',durableObjectMigrations:'not_verified',currentProduction:'not_verified'},
 runnable:'Requires compatible platform runtime and independently approved isolated resource/asset mappings; this package provisions nothing.',
 deploymentReady:false,
};
// Exclusive directory creation prevents overwriting historical packages or other lanes.
await mkdir(output);
await writeFile(path.join(output,'worker.mjs'),artifact,{flag:'wx'});
await writeFile(path.join(output,'build-receipt.json'),receiptBytes,{flag:'wx'});
await writeFile(path.join(output,'capsule.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
await writeFile(path.join(output,'README.txt'),'Private offline E01 code capsule. No deployment configuration or credentials.\nUse capsule.json for exact code/dependency provenance. External assets, bindings, migrations and current production remain unverified.\nDo not deploy this directory as a complete application.\n',{flag:'wx'});
console.log(JSON.stringify({output:path.relative(root,output),artifactSha256:hash(artifact),capsuleSha256:hash(Buffer.from(JSON.stringify(manifest,null,2)+'\n')),deploymentReady:false}));
