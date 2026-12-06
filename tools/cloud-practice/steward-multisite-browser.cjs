// Re-run one applicant's two-site journey with real session expiry and form retries.
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

async function run() {
  const { startStewardPreview } = await import('./steward-preview.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'dg-multisite-'));
  const database = join(dir, 'test.sqlite');
  const service = await startStewardPreview({fixtureAccounts:true, database });
  const db = new DatabaseSync(database);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']
  });
  try {
    const owner = await browser.newContext();
    const page = await owner.newPage();
    const origin = service.origin;
    const headers = { origin, 'sec-fetch-site': 'same-origin' };
    const path = id => origin + '/monastery/earth/sites/' + id + '/steward?lang=en';
    const siteA = 'DG-61', siteB = 'DG-28';
    const statementA = 'Synthetic maintenance plan for the first site.';
    const statementB = 'Synthetic reference update for the second site.';
    async function login(as, context = owner) {
      assert.equal((await context.request.post(origin + '/en/login?as=' + as, { headers })).status(), 200);
    }
    const version = id => db.prepare("SELECT id,revision,payload FROM dg_ops_tasks WHERE json_extract(payload,'$.siteId')=?").get(id);
    const post = (id, requestId, statement) => owner.request.post(path(id), {
      headers, form: { requestId, statement }, maxRedirects: 0
    });
    const pending = 'Your application has been submitted and is awaiting review.';
    await login('primary');
    await page.goto(path(siteB));
    await page.getByLabel('Application statement').fill(statementB);
    const oldToken = await page.locator('[name=requestId]').inputValue();
    await page.waitForFunction(() => Object.keys(sessionStorage).some(k => k.startsWith('dg.steward.')));
    const cookie = (await owner.cookies()).find(c => c.name === 'dg_steward_dev');
    service.expireSession(cookie.value);
    await page.evaluate(() => window.dispatchEvent(new Event('dg:session-changed')));
    await page.getByRole('link', { name: 'Sign in (opens in a new tab)' }).waitFor();
    assert.equal(await page.locator('textarea').count(), 0);
    assert.equal((await post(siteB, oldToken, statementB)).status(), 401);
    await login('second');
    await page.goto(path(siteB));
    assert.equal(await page.locator('textarea').inputValue(), '');
    assert.equal((await post(siteB, oldToken, statementB)).status(), 403);
    assert.equal(version(siteB), undefined);

    await login('primary');
    await page.goto(path(siteA));
    const firstToken = await page.locator('[name=requestId]').inputValue();
    await page.reload();
    const secondToken = await page.locator('[name=requestId]').inputValue();
    assert.notEqual(firstToken, secondToken);
    const outcomes = await Promise.all([firstToken, secondToken].map(token => post(siteA, token, statementA)));
    for (const response of outcomes) {
      assert.equal(response.status(), 303);
      assert.equal(new URL(response.headers().location, origin).href, path(siteA));
    }
    assert.equal((await post(siteA, firstToken, statementA)).status(), 303);
    await page.reload();
    await page.getByText(pending, { exact: true }).waitFor();
    const first = version(siteA);
    assert.equal(first.revision, 1);
    assert.equal(JSON.parse(first.payload).statement, statementA);
    assert.equal(db.prepare('SELECT count(*) AS n FROM dg_ops_events WHERE task_id=?').get(first.id).n, 1);

    await page.goto(path(siteB));
    await page.waitForFunction(text => document.querySelector('textarea')?.value === text, statementB);
    await page.getByRole('button', { name: 'Submit application' }).click();
    await page.getByText(pending, { exact: true }).waitFor();
    const second = version(siteB);
    assert.notEqual(first.id, second.id);
    assert.equal(JSON.parse(second.payload).statement, statementB);
    const staff = await browser.newContext();
    await login('reviewer', staff);
    const result = await staff.request.post(origin + '/api/operations/stewards/' + first.id + '/review', {
      headers: { ...headers, 'x-dg-operations': '1' },
      data: { requestId: 'multisite-decision', expectedRevision: 1, status: 'approved' }
    });
    assert.equal(result.status(), 200);
    await page.goto(path(siteA));
    await page.getByText('Your application has been approved.', { exact: true }).waitFor();
    await page.goto(path(siteB));
    await page.getByText(pending, { exact: true }).waitFor();
    assert.equal(version(siteA).revision, 2);
    assert.equal(version(siteB).revision, 1);
    console.log(JSON.stringify({ sites: [siteA, siteB], originalSiteSubmissions: 3, originalSiteCreationEvents: 1,
      finalStates: ['approved', 'pending'], staleFormExpired: 401, staleFormDifferentUser: 403,
      differentUserDraftEmpty: true, originalUserDraftRestored: true }));
  } finally {
    await browser.close();
    db.close();
    await service.close();
    await rm(dir, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
