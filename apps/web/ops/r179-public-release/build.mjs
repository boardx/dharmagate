import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const [component, baselinePath, configPath, outputFolder] = process.argv.slice(2);
const contracts = {
  main: {worker: 'dharmagate-web', delegate: '__DGR179ThemeCandidate', activeVersion: '951143fa-c3ec-4497-9d38-9897f13d8528',
    baselineHash: 'b035cb7e456907b6f722751b73016fd9e371b45e8472f0e82324c061aab4f4ec'},
  earth: {worker: 'dharmagate-earth-ux20', delegate: 'Na', activeVersion: 'a3bc59ff-4088-4558-92f2-9ae377ffda28',
    baselineHash: 'a3ccf12d504b3b47883341d33fb784c5b614e1cb23d375bd44bc1ca5737bc0a2'},
};
assert.ok(Object.hasOwn(contracts, component) && baselinePath && configPath && outputFolder);
const {worker, delegate, activeVersion, baselineHash} = contracts[component];
const folder = resolve(outputFolder);
const hash = contents => createHash('sha256').update(contents).digest('hex');
const baseline = await readFile(baselinePath, 'utf8');
const config = JSON.parse(await readFile(configPath, 'utf8'));
assert.equal(hash(baseline), baselineHash);
assert.equal(config.name, worker);
assert.ok(!config.assets && !config.migrations);
if (component === 'main') assert.equal(config.keep_vars, true);

const globalName = '__DGR179PublicOverlay';
const entry = new URL(`./${component}.mjs`, import.meta.url);
const {outputFiles: [overlay]} = await build({entryPoints: [fileURLToPath(entry)], bundle: true,
  format: 'iife', globalName, minify: true, write: false, platform: 'browser'});
const oldExport = `${delegate} as default`;
const newExport = '__DGR179PublicWorker as default';
assert.equal(baseline.split(oldExport).length, 2);
const retained = baseline.replace(oldExport, newExport);
assert.equal(hash(retained.replace(newExport, oldExport)), baselineHash);
const source = `${overlay.text}\n${retained}\nconst __DGR179PublicWorker = ${globalName}.attach(${delegate});\n`;
await mkdir(folder, {recursive: true, mode: 0o700});
await writeFile(resolve(folder, 'worker.mjs'), source, {flag: 'wx', mode: 0o600});
await writeFile(resolve(folder, 'wrangler.json'), JSON.stringify({...config, main: 'worker.mjs'}, null, 2) + '\n', {flag: 'wx', mode: 0o600});
const manifest = {worker, activeVersion, baselineHash, candidateHash: hash(source)};
await writeFile(resolve(folder, 'candidate.json'), JSON.stringify(manifest, null, 2) + '\n', {flag: 'wx', mode: 0o600});
console.log(JSON.stringify(manifest));
