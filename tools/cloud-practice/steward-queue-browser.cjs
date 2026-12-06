// Development-only Chromium flow using a temporary database and synthetic accounts.
const assert=require('node:assert/strict');
const {mkdtemp,rm}=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {chromium}=require('playwright');

async function main(){
  const {startStewardPreview}=await import('./steward-preview.mjs');
  const dir=await mkdtemp(join(tmpdir(),'dg-steward-queue-')),database=join(dir,'applications.sqlite');
  const preview=await startStewardPreview({fixtureAccounts:true,database}),{origin}=preview,db=new DatabaseSync(database);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||
    (require('node:fs').existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const queue=origin+'/admin/stewards',sitePath=id=>origin+'/monastery/earth/sites/'+id+'/steward?lang=en';
  async function login(as){
    const context=await browser.newContext();
    if(as)assert.equal((await context.request.post(origin+'/en/login?as='+as,{headers:{origin,'sec-fetch-site':'same-origin'}})).status(),200);
    return context;
  }
  async function keyboard(page,locator,activate=true){
    await locator.waitFor();
    for(let i=0;i<180;i++){
      if(await locator.evaluate(el=>el===document.activeElement))break;
      await page.keyboard.press('Tab');
    }
    assert(await locator.evaluate(el=>el===document.activeElement));
    if(activate)await locator.press('Enter');
  }
  try{
    const guest=await login(),a=await login('primary'),b=await login('second');
    const first=await login('reviewer'),second=await login('reviewer2');
    const read=(ctx,path)=>ctx.request.get(path);
    const guestSite=await read(guest,sitePath('DG-01'));assert.equal(guestSite.status(),401);
    assert.equal((await read(guest,queue)).status(),401);
    for(const [ctx,other,tag] of [[a,b,'one'],[b,a,'two']]){
      const site=sitePath('DG-01'),response=await read(ctx,site);
      const token=(await response.text()).match(/name="requestId" value="([^"]+)"/)[1];
      const statement='Private applicant '+tag+' statement for a specific site.';
      assert.equal((await ctx.request.post(site,{form:{requestId:token,statement},headers:{origin,'sec-fetch-site':'same-origin'}})).status(),200);
      for(const url of [site,queue]){
        const page=await read(other,url);assert.ok(!(await page.text()).includes(statement));
        if(url===queue)assert.equal(page.status(),403);
      }
    }
    // Crossing the page boundary with many identical timestamps exercises the ID tiebreaker.
    const now=Date.UTC(2020,0,1),insert=db.prepare('INSERT INTO dg_ops_tasks VALUES(?,?,?,?,?,?)');
    for(let i=0;i<31;i++){
      const task={id:'steward.'+(i+1).toString(16).padStart(64,'0'),createdAt:now+Math.floor(i/5)*1000,updatedAt:now,
        owner:'dev-seed-'+i,siteId:i<28?'DG-01':'DG-61',revision:1,category:'steward',status:'pending',statement:'Development queue entry '+i};
      insert.run(task.id,task.owner,task.status,1,now,JSON.stringify(task));
    }
    const page=await first.newPage(),peer=await second.newPage();page.setDefaultTimeout(6500);peer.setDefaultTimeout(6500);
    await page.goto(origin+'/admin/workbench');await keyboard(page,page.getByRole('link',{name:'道场主理人审核队列'}));
    assert.match(await page.locator('main').innerText(),/待审总数 33/);
    const summaries=await page.locator('main li').allTextContents();
    assert.match(summaries[0],/DG-01.*亚洲.*待审 30.*2020-01-01 00:00:00/);
    assert.match(summaries[1],/DG-61.*欧洲.*待审 3.*2020-01-01 00:00:05/);
    assert.equal(await page.locator('article').count(),0);
    assert(!(await page.content()).includes('Development queue entry'));
    await keyboard(page,page.locator('main li a').first());
    const ids=await page.locator('article').evaluateAll(rows=>rows.map(r=>r.dataset.task));
    await keyboard(page,page.getByRole('link',{name:'下一批待审申请'}));
    const rest=await page.locator('article').evaluateAll(rows=>rows.map(r=>r.dataset.task));
    assert.equal(ids.length,25);assert.equal(rest.length,5);assert.equal(new Set([...ids,...rest]).size,30);
    const ordered=db.prepare("SELECT id FROM dg_ops_tasks WHERE json_extract(payload,'$.siteId')='DG-01' ORDER BY json_extract(payload,'$.createdAt'),id").all().map(t=>t.id);
    assert.deepEqual([...ids,...rest],ordered);
    await page.locator('select[name=site]').selectOption('DG-28');await page.getByRole('button',{name:'打开队列'}).click();
    assert.ok(await page.getByText('当前页没有待审申请。').isVisible());
    db.exec('ALTER TABLE dg_ops_tasks RENAME TO hidden_dev_tasks');
    try{
      const res=await page.goto(queue+'?site=DG-61');assert.equal(res.status(),503);
      assert(await page.getByRole('alert').isVisible());
    }finally{db.exec('ALTER TABLE hidden_dev_tasks RENAME TO dg_ops_tasks');}
    await keyboard(page,page.getByRole('link',{name:'重新读取当前队列'}));
    const filtered=await page.locator('article').count();assert.equal(filtered,3);
    const row=page.locator('article').first();
    await keyboard(page,row,false);
    assert(await row.getAttribute('aria-describedby'));
    db.exec("CREATE TRIGGER fail_dev_review BEFORE UPDATE ON dg_ops_tasks BEGIN SELECT RAISE(ABORT,'development fault'); END;");
    try{
      await keyboard(page,row.getByRole('button',{name:'通过',exact:true}));
      await page.waitForFunction(()=>document.activeElement?.textContent.startsWith('暂时无法确认结果'));
      assert.equal(await row.getByRole('button',{name:'通过',exact:true}).isEnabled(),true);
    }finally{db.exec('DROP TRIGGER fail_dev_review');}
    await keyboard(page,page.getByRole('link',{name:'重新读取当前队列'}));
    await peer.goto(page.url());
    const target=await page.locator('article').first().getAttribute('data-task');
    // Release both decisions only once each browser has submitted the same revision.
    let release;const hold=new Promise(resolve=>{release=resolve;});
    for(const p of [page,peer]){
      await p.route('**/api/operations/stewards/*/review',async route=>{await hold;await route.continue();});
    }
    const outcomes=[page,peer].map(async(p,i)=>{
      const outcome=p.waitForResponse(res=>res.url().includes('/'+target+'/review'),{timeout:8000});
      await p.locator('article').first().getByRole('button',{name:i?'未通过':'通过',exact:true}).click();
      return (await outcome).status();
    });
    try{
      for(const p of [page,peer]){
        await p.waitForSelector('article[aria-busy="true"]');
        assert.equal(await p.locator('article').first().locator('button:disabled').count(),3);
        assert.equal(await p.locator('article').nth(1).locator('button:disabled').count(),0);
      }
    }finally{release();}
    const results=await Promise.all(outcomes);
    assert.deepEqual(results.sort(),[200,409]);
    for(const p of [page,peer]){
      await p.waitForFunction(()=>document.querySelector('#queue-feedback')?.textContent.includes('队列'));
      assert.equal(await p.locator('article[data-task="'+target+'"]').count(),0);
      assert.equal(await p.locator('article').count(),2);
      assert.ok((await p.getByRole('link',{name:'查看最终处理结果'}).getAttribute('href')).endsWith('task='+target));
    }
    assert.equal(db.prepare('SELECT count(*) n FROM dg_ops_events WHERE task_id=?').get(target).n,1);
    // Both reviewers independently retrieve the persisted winner from the processed list and detail.
    const committed=db.prepare('SELECT status,revision FROM dg_ops_tasks WHERE id=?').get(target);
    const detailHref=queue+'?history=1&site=DG-61&task='+target;
    for(const context of [first,second]){
      const resultsPage=await context.newPage();
      await resultsPage.goto(queue+'?site=DG-61');
      await resultsPage.getByRole('link',{name:'已处理申请'}).click();
      const finalRow=resultsPage.locator('li[data-result]').filter({has:resultsPage.locator('a[href*="'+target+'"]')});
      await finalRow.waitFor();
      assert.equal(await finalRow.getAttribute('data-result'),committed.status);
      assert.equal(Number(await finalRow.getAttribute('data-revision')),2);
      assert.match(await finalRow.innerText(),/修订 2/);
      await finalRow.getByRole('link').focus();await resultsPage.keyboard.press('Enter');
      await resultsPage.locator('article[data-result]').waitFor();
      assert.equal(resultsPage.url(),detailHref);
      assert.equal(await resultsPage.locator('article').getAttribute('data-result'),committed.status);
      assert.equal(Number(await resultsPage.locator('article').getAttribute('data-revision')),committed.revision);
      assert.equal(await resultsPage.locator('article button').count(),0);
      assert.equal((await context.request.get(detailHref.replace('site=DG-61','site=DG-01'))).status(),404);
      await resultsPage.close();
    }
    for(const [context,code] of [[guest,401],[a,403]]){
      for(const checkPath of [queue+'?history=1',detailHref]){
        const res=await context.request.get(checkPath);assert.equal(res.status(),code);
        assert.ok(!(await res.text()).includes(target));
      }
    }
    console.log(JSON.stringify({case:'EARTH-29.06',decisions:results,committedStatus:committed.status,committedRevision:committed.revision,
      decisionEvents:1,reviewerListAndDetailPairs:2,anonymous:401,member:403,mismatchedSite:404}));
    const statusUrl=origin+'/api/operations/stewards/status?site=DG-61';
    const summary=await (await first.request.get(statusUrl)).json();
    assert.deepEqual(summary,{sites:[{siteId:'DG-61',count:2,oldest:now+5000}]});
    for(const [ctx,code] of [[guest,401],[a,403]]){
      const denied=await ctx.request.get(statusUrl);assert.equal(denied.status(),code);
      assert.deepEqual(Object.keys(await denied.json()),['error']);
    }
    // An HTML queue response authorized before role loss must never reveal rows on arrival.
    const lateList=await first.newPage();
    await lateList.route('**/admin/stewards?site=DG-61',async route=>{
      const earlier=await route.fetch();assert.equal(earlier.status(),200);
      assert.match(await earlier.text(),/<section hidden id="queue-private"/);
      preview.setReviewAccess('local-reviewer',false);await route.fulfill({response:earlier});
    });
    await lateList.goto(queue+'?site=DG-61');
    await lateList.waitForFunction(()=>document.querySelector('#queue-feedback')?.textContent.includes('权限或账户已改变'));
    assert.equal(await lateList.locator('article,li[data-site]').count(),0);
    await lateList.close();preview.setReviewAccess('local-reviewer',true);
    const oldView=await page.locator('#queue-private').getAttribute('data-view');
    const openId=await page.locator('article').first().getAttribute('data-task');
    const switched=await second.request.post(origin+'/api/operations/stewards/'+openId+'/review',{
      headers:{origin,'sec-fetch-site':'same-origin','x-dg-operations':'1','x-dg-steward-view':oldView},
      data:{requestId:'stale-reviewer-form',expectedRevision:1,status:'approved'}});
    assert.equal(switched.status(),403);assert.equal(db.prepare('SELECT revision FROM dg_ops_tasks WHERE id=?').get(openId).revision,1);
    // Hold an authorized 200, revoke the grant, then deliver that earlier response after the 403.
    let intercepted,releaseOld,finished;
    const captured=new Promise(resolve=>{intercepted=resolve;});
    const waitOld=new Promise(resolve=>{releaseOld=resolve;});
    const delivered=new Promise(resolve=>{finished=resolve;});
    let firstRead=true;
    await page.route('**/api/operations/stewards/status?**',async route=>{
      if(!firstRead)return route.continue();
      firstRead=false;
      const original=await route.fetch();assert.equal(original.status(),200);
      intercepted();await waitOld;await route.fulfill({response:original});finished();
    });
    const transient={id:'steward.'+'f'.repeat(64),createdAt:now,updatedAt:now,category:'steward',status:'pending',siteId:'DG-61',owner:'fixture-stale',revision:1,statement:'Late read fixture'};
    insert.run(transient.id,transient.owner,transient.status,1,now,JSON.stringify(transient));
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await captured;
    db.prepare('DELETE FROM dg_ops_tasks WHERE id=?').run(transient.id);
    preview.setReviewAccess('local-reviewer',false);
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(()=>!document.querySelector('#queue-private'));
    assert.equal(await page.locator('blockquote,li[data-count],article').count(),0);
    releaseOld();await delivered;
    assert.equal(await page.locator('#queue-private').count(),0);
    assert(!((await page.locator('main').innerText()).includes('Development queue entry')));
    await keyboard(page,page.getByRole('link',{name:'重新读取当前队列'}));
    assert(await page.getByRole('alert').isVisible());
    preview.setReviewAccess('local-reviewer',true);await page.reload();
    assert.equal(await page.locator('article').count(),2);
    assert.equal(new URL(page.url()).searchParams.get('site'),'DG-61');
    // Expire a real SQLite-backed session. Recover this location and the same applicant's tab draft.
    const draftPage=await first.newPage(),draftUrl=sitePath('DG-28'),draftText='A private plan kept by the same reviewer as an applicant.';
    await draftPage.goto(draftUrl);await draftPage.locator('textarea').fill(draftText);
    await draftPage.waitForFunction(()=>Object.keys(sessionStorage).some(k=>k.startsWith('dg.steward.')));
    const cookie=(await first.cookies()).find(c=>c.name==='dg_steward_dev');
    preview.expireSession(cookie.value);
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(()=>document.querySelector('#queue-feedback')?.textContent.includes('登录已过期'));
    assert.equal((await first.request.get(statusUrl)).status(),401);
    await draftPage.reload();assert.equal(await draftPage.locator('textarea').count(),0);
    const signin=async as=>first.request.post(origin+'/en/login?as='+as,{headers:{origin,'sec-fetch-site':'same-origin'}});
    await signin('second');await draftPage.goto(draftUrl);assert.equal(await draftPage.locator('textarea').inputValue(),'');
    assert.equal((await first.request.get(statusUrl)).status(),403);
    await signin('reviewer');await draftPage.goto(draftUrl);
    await draftPage.waitForFunction(text=>document.querySelector('textarea').value===text,draftText);
    await keyboard(page,page.getByRole('link',{name:'重新读取当前队列'}));assert.equal(await page.locator('article').count(),2);
    assert.equal(new URL(page.url()).searchParams.get('site'),'DG-61');
    console.log('Two applicants isolated; 33 items summarized, 30 site records in order; empty, query retry and concurrent review synchronized.');
  }finally{await browser.close();db.close();await preview.close();await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
