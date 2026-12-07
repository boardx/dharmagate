import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [component, output] = process.argv.slice(2);
const profiles = {
  main: {name: 'dharmagate-web', version: '951143fa-c3ec-4497-9d38-9897f13d8528', bindings: 25,
    delegate: '__DGR179ThemeCandidate', codeBytes: 22035347},
  earth: {name: 'dharmagate-earth-ux20', version: 'a3bc59ff-4088-4558-92f2-9ae377ffda28', bindings: 4,
    delegate: 'Na', codeBytes: 3637777},
};
assert.ok(Object.hasOwn(profiles, component) && output, 'Expected main or earth and an output directory');
const profile = profiles[component];
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
assert.match(accountId ?? '', /^[0-9a-f]{32}$/);

function cloudflareToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  const executable = process.env.DG_WRANGLER_JS;
  const args = ['auth', 'token', '--json'];
  const stdout = execFileSync(executable ? process.execPath : 'wrangler', executable ? [executable, ...args] : args, {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
  });
  const {token} = JSON.parse(stdout);
  assert.ok(token, 'Wrangler did not provide a token');
  return token;
}

async function getCloudflare(path, token) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`;
  const response = await fetch(endpoint, {redirect: 'error', headers: {authorization: `Bearer ${token}`},
    signal: AbortSignal.timeout(120000)});
  assert.equal(response.status, 200, 'Cloudflare did not return the protected baseline');
  const {success, result} = await response.json();
  assert.equal(success, true);
  return result;
}

function recoverBaseline(version, code) {
  if (version.id === profile.version) return code;
  const end = Buffer.from(`\nconst __DGR179PublicWorker = __DGR179PublicOverlay.attach(${profile.delegate});\n`);
  assert.ok(code.subarray(-end.length).equals(end), 'Active Worker is not a recognized deployment baseline');
  const oldExport = `${profile.delegate} as default`;
  const newExport = '__DGR179PublicWorker as default';
  const retainedSize = profile.codeBytes + Buffer.byteLength(newExport) - Buffer.byteLength(oldExport);
  const retained = code.subarray(-end.length - retainedSize, -end.length).toString('utf8');
  assert.equal(retained.split(newExport).length, 2, 'Active Worker has an ambiguous default export');
  return Buffer.from(retained.replace(newExport, oldExport));
}

function workerConfig(version) {
  const config = {name: profile.name, account_id: accountId, main: 'baseline.mjs', no_bundle: true,
    compatibility_date: version.compatibility_date, compatibility_flags: version.compatibility_flags ?? [],
    keep_vars: true};
  const bindings = version.bindings.map(({name}) => ({name, type: 'inherit'}));
  assert.equal(new Set(bindings.map(({name}) => name)).size, bindings.length);
  config.unsafe = {bindings, ...(version.assets ? {metadata: {keep_assets: true}} : {})};
  return config;
}

const token = cloudflareToken();
const deployments = await getCloudflare(`/workers/scripts/${profile.name}/deployments`, token);
const [deployment] = deployments.deployments;
assert.equal(deployment.versions.length, 1, 'Production traffic is split');
const [{version_id: activeVersion, percentage}] = deployment.versions;
assert.equal(percentage, 100);
assert.match(activeVersion, /^[a-f0-9-]{36}$/);
const version = await getCloudflare(`/workers/workers/${profile.name}/versions/${activeVersion}?include=modules`, token);
assert.equal(version.id, activeVersion);
assert.equal(version.bindings.length, profile.bindings);
const module = version.modules.find(({name}) => name === version.main_module);
assert.equal(module?.content_type, 'application/javascript+module');
assert.ok(version.modules.every(({name}) => [version.main_module, '_headers', '_redirects'].includes(name)),
  'A supplemental executable module requires explicit packaging');
const source = recoverBaseline(version, Buffer.from(module.content_base64, 'base64'));
const moduleSha = createHash('sha256').update(source).digest('hex');
const temp = await mkdtemp(join(tmpdir(), 'dg-cf-source-'));
try {
  const baseline = join(temp, 'baseline.mjs');
  const config = join(temp, 'wrangler.json');
  await writeFile(baseline, source, {mode: 0o600, flag: 'wx'});
  await writeFile(config, JSON.stringify(workerConfig(version)), {mode: 0o600, flag: 'wx'});
  const builder = fileURLToPath(new URL('./build.mjs', import.meta.url));
  execFileSync(process.execPath, [builder, component, baseline, config, output], {stdio: 'inherit'});
  await writeFile(join(output, 'production-version.json'), JSON.stringify({worker: profile.name, activeVersion}),
    {mode: 0o600, flag: 'wx'});
  console.log(`Cloudflare baseline verified: ${profile.name} ${version.id} ${moduleSha}`);
} finally {
  await rm(temp, {recursive: true, force: true});
}
