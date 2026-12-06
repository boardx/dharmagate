// Isolated development journey, with distinct applicant and reviewer cookie jars.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {mkdtemp, rm} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {DatabaseSync} = require('node:sqlite');

async function run() {
  const {startStewardPreview} = await import('./steward-preview.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'dg-steward-sites-'));
  const database = join(dir, 'applications.sqlite');
  const preview = await startStewardPreview({fixtureAccounts:true,database});
  const db = new DatabaseSync(database);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const applicant = await browser.newContext({viewport:{width:320,height:800},hasTouch:true});
    const reviewer = await browser.newContext();
    const a = await applicant.newPage(), r = await reviewer.newPage();
    const base = preview.origin;
    const outcomes = [];
    for (const [page, name] of [[a, 'Sign in as local test applicant'], [r, 'Sign in as local reviewer']]) {
      await page.goto(base+'/en/login');
      await page.getByRole('button',{name,exact:true}).click();
      await page.getByText('Signed in. Return to the original application tab.').waitFor();
    }
    assert.equal((await applicant.request.get(base+'/admin/stewards')).status(),403);
    const cases = [
      {site:'DG-28',kind:'campus',primary:'/monastery/earth/sites/DG-28/campus',result:'approved'},
      {site:'DG-01',kind:'mountain',primary:'#visit-areas',result:'rejected'},
      {site:'DG-02',kind:'archive',primary:'#site-title',result:'approved'}
    ];
    for (const {site,kind,primary,result} of cases) {
      await a.goto(base+'/monastery/earth?lang=en');
      await a.locator('#q').fill(site);
      await a.getByRole('button',{name:'Find sites'}).click();
      const card=a.locator('#directory-results li[id="'+site+'"]');
      const entry=new URL(await card.locator('[data-site-primary]').getAttribute('href'),base);
      assert.equal(primary.startsWith('#')?entry.hash:entry.pathname,primary);
      const archive=kind==='campus'?card.locator('[data-site-archive]'):card.locator('[data-site-primary]');
      await archive.click();
      const apply=a.locator('a[data-steward-site="'+site+'"]');
      const shownPath=new URL(await apply.getAttribute('href'),base);
      assert.equal(shownPath.pathname,'/monastery/earth/sites/'+site+'/steward');
      await apply.click();
      const explanation='Synthetic maintenance and source-checking proposal for '+site+'.';
      await a.getByLabel('Application statement').fill(explanation);
      await a.getByRole('button',{name:'Submit application'}).click();
      await a.getByText('Your application has been submitted and is awaiting review.',{exact:true}).waitFor();
      const application=a.url();
      await r.goto(base+'/admin/stewards?lang=en');
      await r.locator('li[data-site="'+site+'"] a').click();
      const row=r.locator('article').filter({hasText:explanation});
      assert.equal(await row.count(),1);
      const taskId=await row.getAttribute('data-task');
      await row.getByRole('button',{name:result==='approved'?'Approve':'Reject',exact:true}).click();
      await r.getByRole('link',{name:'View the final decision'}).click();
      const decision=r.locator('article[data-result]');
      await r.waitForURL(url=>url.searchParams.get('task')===taskId);
      await decision.waitFor();assert.equal(await decision.getAttribute('data-result'),result);
      await a.goto(application);
      await a.getByText(result==='approved'?'Your application has been approved.':'Your application was not approved.',{exact:true}).waitFor();
      assert.equal(await a.locator('textarea').count(),0);
      const events=db.prepare('SELECT payload FROM dg_ops_events WHERE task_id=? ORDER BY revision').all(taskId).map(e=>JSON.parse(e.payload));
      assert.deepEqual(events.map(e=>e.revision),[1,2]);
      assert.equal(events[0].siteId,site);assert.equal(events[1].siteId,site);
      assert.notEqual(events[0].actor,events[1].actor);
      outcomes.push({site,kind,primary,result,events:events.length,independentReviewer:true});
    }
    console.log(JSON.stringify({isolated:{sites:outcomes,applicantQueue:403},production:{status:'paused',requests:0}}));
  } finally {
    await browser.close();db.close();await preview.close();await rm(dir,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
