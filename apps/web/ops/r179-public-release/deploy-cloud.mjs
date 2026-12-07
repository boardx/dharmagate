import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const [component] = process.argv.slice(2);
const smokePaths = {
  main: ['/zh/login', '/canon/zh', '/zh/library', '/zh/practice'],
  earth: ['/monastery/earth/capacity', '/monastery/earth/sites/DG-28/route-notes?lang=en&area=campus',
    '/monastery/earth/sites/DG-01/guide/baoguo', '/monastery/earth/build/editor.js'],
};
assert.ok(Object.hasOwn(smokePaths, component));
const {WORKERS_CI: ci, WORKERS_CI_BRANCH: branch, WORKERS_CI_COMMIT_SHA: commit, CLOUDFLARE_ACCOUNT_ID: accountId} = process.env;
assert.equal(ci, '1');
assert.equal(branch, 'main');
assert.match(commit ?? '', /^[0-9a-f]{40}$/);
assert.match(accountId ?? '', /^[0-9a-f]{32}$/);

const worker = component === 'main' ? 'dharmagate-web' : 'dharmagate-earth-ux20';
const scratch = await mkdtemp(join(tmpdir(), 'dg-workers-builds-'));
const buildPath = join(scratch, 'worker');
const records = process.env.WRANGLER_OUTPUT_FILE_PATH || join(scratch, 'wrangler.jsonl');
const cliEnv = {...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: join(scratch, 'wrangler.log'),
  WRANGLER_OUTPUT_FILE_PATH: records};

function wrangler(args, step) {
  try {
    return execFileSync('wrangler', args, {env: cliEnv, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
      timeout: 240000, maxBuffer: 4 * 1024 * 1024});
  } catch (error) {
    throw new Error(`${step} failed (exit ${error.status ?? error.code ?? 'unknown'})`);
  }
}

function ensureCurrentCommit() {
  const remote = execFileSync('git', ['ls-remote', 'https://github.com/boardx/dharmagate.git', 'refs/heads/main'],
    {encoding: 'utf8', timeout: 30000}).trim().split(/\s+/)[0];
  assert.equal(remote, commit, 'A newer main commit superseded this build');
}

async function get(path, token) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`;
  const res = await fetch(url, {headers: {authorization: `Bearer ${token}`}, redirect: 'error', signal: AbortSignal.timeout(30000)});
  assert.equal(res.status, 200, 'Cloudflare version readback failed');
  const {success, result} = await res.json();
  assert.ok(success);
  return result;
}

async function active(token) {
  const {deployments: [current]} = await get(`/workers/scripts/${worker}/deployments`, token);
  assert.equal(current.versions.length, 1, 'Production traffic is split');
  assert.equal(current.versions[0].percentage, 100);
  return current.versions[0].version_id;
}

async function readContract(version, token) {
  const v = await get(`/workers/workers/${worker}/versions/${version}`, token);
  return {assets: v.assets, bindings: v.bindings.toSorted((a, b) => a.name.localeCompare(b.name)),
    date: v.compatibility_date, flags: v.compatibility_flags, migration: v.migration_tag,
    pendingMigrations: v.migrations, placement: v.placement, limits: v.limits, usageModel: v.usage_model};
}

function matchesStaged(candidate, baseline) {
  // A staged version does not report the lifecycle tag until it receives traffic.
  return isDeepStrictEqual({...candidate, migration: candidate.migration ?? baseline.migration}, baseline);
}

async function smoke() {
  const attempts = 5;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const statuses = await Promise.all(smokePaths[component].map(async path => {
      try {
        const response = await fetch(new URL(path, 'https://dharmagate.us'), {signal: AbortSignal.timeout(12000)});
        await response.body?.cancel();
        return response.ok;
      } catch {
        return false;
      }
    }));
    if (statuses.every(Boolean) && (component !== 'main' || await mainFeatureSmoke())) return;
    if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 4000));
  }
  throw new Error(`Production smoke failed for ${worker}`);
}

async function mainFeatureSmoke() {
  const origin = 'https://dharmagate.us';
  const timeout = () => AbortSignal.timeout(12000);
  try {
    const [account, evidence] = await Promise.all([
      fetch(`${origin}/account`, {headers: {accept: 'text/html'}, redirect: 'error', signal: timeout()}),
      fetch(`${origin}/api/evidence-search/search`, {method: 'POST',
        headers: {origin, 'sec-fetch-site': 'same-origin', 'x-dg-evidence-request': '1', 'content-type': 'application/json'},
        body: JSON.stringify({query: '觀自在', mode: 'phrase'}), redirect: 'error', signal: timeout()}),
    ]);
    const accountHtml = await account.text();
    const result = await evidence.json();
    return account.status === 401 && /text\/html/i.test(account.headers.get('content-type') ?? '') &&
      accountHtml.includes('请先登录') && evidence.ok && result.items?.length > 0 &&
      result.items.every(item => item.citation?.editionId === 'T08n0251');
  } catch {
    return false;
  }
}

try {
  ensureCurrentCommit();
  const token = process.env.CLOUDFLARE_API_TOKEN ?? JSON.parse(wrangler(['auth', 'token', '--json'], 'Cloudflare authentication')).token;
  assert.ok(token, 'Workers Builds deploy token missing');
  const prepare = fileURLToPath(new URL('./prepare-cloud.mjs', import.meta.url));
  execFileSync(process.execPath, [prepare, component, buildPath], {env: {...cliEnv, CLOUDFLARE_API_TOKEN: token}, stdio: 'inherit'});
  const {activeVersion: baseline} = JSON.parse(await readFile(join(buildPath, 'production-version.json'), 'utf8'));
  const previousContract = await readContract(baseline, token);
  const latestContract = await readContract('latest', token);
  assert.ok(matchesStaged(latestContract, previousContract), 'Latest upload and active version have different production contracts');
  assert.equal(await active(token), baseline, 'Production changed while building');
  const config = join(buildPath, 'wrangler.json');
  wrangler(['versions', 'upload', '--config', config, '--tag', commit, '--message', `Workers Builds ${commit}`], 'Version upload');
  const lines = (await readFile(records, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const candidate = lines.findLast(line => line.type === 'version-upload' && line.worker_name === worker)?.version_id;
  assert.match(candidate ?? '', /^[a-f0-9-]{36}$/);
  const candidateContract = await readContract(candidate, token);
  assert.ok(matchesStaged(candidateContract, previousContract), 'Staged version changed the production contract');
  ensureCurrentCommit();
  assert.equal(await active(token), baseline, 'Production changed after staging');
  const switchTraffic = (version, message) => wrangler(['versions', 'deploy', `${version}@100%`, '--config', config,
    '--yes', '--message', message], 'Production traffic switch');
  switchTraffic(candidate, `Workers Builds ${commit}`);
  try {
    await smoke();
    assert.equal(await active(token), candidate);
    assert.ok(isDeepStrictEqual(await readContract(candidate, token), previousContract), 'Active version changed the production contract');
  } catch (error) {
    if (await active(token) === candidate) switchTraffic(baseline, `Rollback Workers Builds ${commit}`);
    throw error;
  }
  console.log(`${worker} ${candidate} serves 100% production traffic from ${commit}`);
} finally {
  await rm(scratch, {recursive: true, force: true});
}
