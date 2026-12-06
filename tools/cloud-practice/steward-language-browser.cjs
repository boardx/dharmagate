// Keyboard traversal and role-loss checks against the loopback development workbench.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const {startStewardPreview}=await import('./steward-preview.mjs');
  const service=await startStewardPreview({fixtureAccounts:true}),base=service.origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const reason='审核权限已改变。 This synthetic statement stays exactly as written.';
  const queue=base+'/admin/stewards?site=DG-61',ownerPath=base+'/monastery/earth/sites/DG-61/steward?lang=zh';
  async function login(role){
    const c=await browser.newContext({viewport:{width:320,height:820}});
    if(role)await c.request.post(base+'/en/login?as='+role,{headers:{origin:base,'sec-fetch-site':'same-origin'}});
    return c;
  }
  async function enter(page,target){
    await target.waitFor();
    for(let i=0;i<120;i++){
      if(await target.evaluate(x=>document.activeElement===x))break;
      await page.keyboard.press('Tab');
    }
    assert.ok(await target.evaluate(x=>document.activeElement===x));await page.keyboard.press('Enter');
  }
  try{
    const guest=await login(),owner=await login('primary'),reviewer=await login('reviewer');
    const a=await owner.newPage(),r=await reviewer.newPage();
    await a.goto(ownerPath);await enter(a,a.getByRole('link',{name:'English'}));
    await a.getByLabel('Application statement').fill(reason);await enter(a,a.getByRole('button',{name:'Submit application'}));
    await a.getByText(/submitted and is awaiting review/).waitFor();
    for(const [ctx,status] of [[guest,401],[owner,403]]){
      for(const lang of ['en','zh']){
        const res=await ctx.request.get(queue+'&lang='+lang);assert.equal(res.status(),status);
        const h=await res.text();assert.ok(!h.includes(reason));assert.ok(!h.includes('data-view='));
        if(status===401)assert.ok(h.includes('href="/'+lang+'/login"'));
      }
    }
    await r.goto(queue);await enter(r,r.getByRole('link',{name:'English'}));
    await r.getByRole('heading',{name:'Site steward review'}).waitFor();
    assert.equal(new URL(r.url()).searchParams.get('site'),'DG-61');
    assert.equal(await r.locator('blockquote').textContent(),reason);
    const target=await r.locator('article').getAttribute('data-task');
    await enter(r,r.getByRole('button',{name:'Approve',exact:true}));
    await enter(r,r.getByRole('link',{name:'View the final decision'}));
    await r.getByRole('heading',{name:'Application decision'}).waitFor();
    assert.ok(r.url().includes('lang=en'));assert.equal(await r.locator('article').getAttribute('data-result'),'approved');
    await enter(r,r.getByRole('link',{name:'中文'}));await r.getByRole('heading',{name:'申请处理详情'}).waitFor();
    assert.equal(new URL(r.url()).searchParams.get('task'),target);
    await enter(r,r.getByRole('link',{name:'English'}));
    await r.getByRole('heading',{name:'Application decision'}).waitFor();
    service.setReviewAccess('local-reviewer',false);
    await r.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await r.getByText('Your account or review access changed. Reload the queue.').waitFor();
    assert.equal(await r.locator('#queue-private').count(),0);
    assert.ok(!(await r.locator('main').innerText()).includes('revision 2'));
    assert.equal(await r.locator('a[hreflang]').count(),0);
    assert.ok(!(await r.locator('main').innerHTML()).includes(target));
    await a.reload();await a.getByText(/has been approved/).waitFor();
    const token=(await owner.cookies()).find(c=>c.name==='dg_steward_dev').value;
    service.expireSession(token);
    await a.evaluate(()=>window.dispatchEvent(new Event('dg:session-changed')));
    await a.getByRole('link',{name:'Sign in (opens in a new tab)'}).waitFor();
    assert.ok(!(await a.locator('main').innerText()).includes('has been approved'));
    console.log(JSON.stringify({keyboard:['applicant language switch','submit','reviewer language switch','decision','detail','return to Chinese'],
      preservedSiteAndDecision:true,applicantTextUnchanged:true,anonymous:401,member:403,reviewerPrivateDomAfterDemotion:0,expiredOwnerStatusCleared:true}));
  }finally{await browser.close();await service.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
