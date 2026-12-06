// Independent applicant and reviewer, from ordinary forms to durable final state.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {DatabaseSync}=require('node:sqlite');
(async()=>{
  const {startStewardPreview}=await import('./steward-preview.mjs');
  const dir=await mkdtemp(join(tmpdir(),'dg-supplement-')),database=join(dir,'study.db');
  const server=await startStewardPreview({fixtureAccounts:true,database}),{origin}=server;
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const db=new DatabaseSync(database);
  try{
    async function session(who){
      const context=await b.newContext();
      await context.request.post(origin+'/en/login?as='+who,{headers:{origin,'sec-fetch-site':'same-origin'}});
      return context;
    }
    const owner=await session('primary'),staff=await session('reviewer'),other=await session('second');
    const p=await owner.newPage(),r=await staff.newPage();
    const apply=origin+'/monastery/earth/sites/DG-61/steward?lang=en',queue=origin+'/admin/stewards?site=DG-61';
    const headers={origin,'sec-fetch-site':'same-origin'};
    await p.goto(apply);await p.getByLabel('Application statement').fill('I will maintain the public catalogue and check its sources.');
    await p.getByRole('button',{name:'Submit application'}).click();await p.getByText(/awaiting review/).waitFor();
    await r.goto(queue);const row=r.locator('article').first();
    const id=await row.getAttribute('data-task');
    await row.locator('[data-supplement-topic]').selectOption('source');
    await row.getByRole('button',{name:'请申请人补充'}).click();await r.getByText('已请申请人补充，队列已刷新。').waitFor();
    await p.reload();await p.getByRole('heading',{name:'More information requested'}).waitFor();
    await p.getByText(/asks how you would verify sources/).waitFor();
    const token=await p.locator('input[name=requestId]').inputValue();
    const originalRevision=await p.locator('input[name=supplementRevision]').inputValue();
    const post=(ctx,text)=>ctx.request.post(apply,{headers,form:{requestId:token,supplementRevision:originalRevision,statement:text},maxRedirects:0});
    assert.equal((await post(other,'A different account cannot attach this private addition.')).status(),403);
    assert.equal((await post(owner,'short')).status(),422);
    const supplement='I will compare the catalogue against the linked institution record.';
    await p.getByLabel('Additional information').fill(supplement);
    await p.getByRole('button',{name:'Send additional information'}).click();await p.getByText(/awaiting review/).waitFor();
    assert.equal((await post(owner,supplement)).status(),303);
    await r.reload();await r.getByText(supplement,{exact:true}).waitFor();
    await r.getByRole('button',{name:'请申请人补充'}).click();await r.getByText('已请申请人补充，队列已刷新。').waitFor();
    assert.equal((await post(owner,supplement)).status(),409);
    await p.reload();assert.equal(await p.getByLabel('Additional information').inputValue(),'');
    await p.getByLabel('Additional information').fill('I will follow the revised citation checklist for this catalogue.');
    await p.getByRole('button',{name:'Send additional information'}).click();await p.getByText(/awaiting review/).waitFor();
    await r.reload();await r.getByRole('button',{name:'通过',exact:true}).click();await r.getByRole('link',{name:'查看最终处理结果'}).waitFor();
    await p.reload();await p.getByText(/has been approved/).waitFor();
    assert.equal(await p.locator('form').count(),0);
    const events=db.prepare('SELECT payload FROM dg_ops_events WHERE task_id=? ORDER BY revision').all(id)
      .map(e=>JSON.parse(e.payload)).map(e=>e.toStatus||e.status);
    assert.deepEqual(events,['pending','needs-info','pending','needs-info','pending','approved']);
    console.log(JSON.stringify({site:'DG-61',events,ownerFormsAtFinal:0,otherAccount:403,staleRound:409,shortSupplement:422,
      duplicateSupplementExtraEvents:0}));
  }finally{db.close();await b.close();await server.close();await rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
