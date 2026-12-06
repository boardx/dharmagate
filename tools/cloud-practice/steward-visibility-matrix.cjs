// Loopback development probe. Each run starts with a fresh disk SQLite database and independent account credentials.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run() {
  const {startStewardPreview} = await import('./steward-preview.mjs');
  const {provisionDevelopmentAccounts}=await import('../accounts/steward-development-credentials.mjs');
  const {mkdtemp,readFile,rm}=require('node:fs/promises'),{join}=require('node:path'),{tmpdir}=require('node:os');
  const dir=await mkdtemp(join(tmpdir(),'steward-visibility-')),keys=join(dir,'credentials');
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  const subjects={primary:'local-demo',second:'local-second',reviewer:'local-reviewer'};
  const credential=async role=>(await readFile(join(keys,subjects[role]+'.key'),'utf8')).trim();
  const loginForm=async(page,role)=>{
    await page.getByLabel('Account credential').fill(await credential(role));
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
  };
  const preview = await startStewardPreview({database:join(dir,'site.sqlite'),credentialFile:join(keys,'bindings.json')});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  const report = {directory:{}, roles:{}, site:'DG-01', server:'loopback', database:'isolated disk SQLite',authentication:'E02 host-verified credentials for two distinct applicants and one reviewer'};
  const ids = Array.from({length:81}, (_,i) => 'DG-' + String(i+1).padStart(2,'0'));
  const roles = {};
  try {
    for (const name of ['guest','primary','second','reviewer']) {
      const context = await browser.newContext({baseURL:preview.origin});
      await context.route('**/*',route=>new URL(route.request().url()).origin===preview.origin ? route.continue() : route.abort());
      const page = await context.newPage();
      if(name!=='guest'){
        await page.goto('/en/login');await loginForm(page,name);
        await page.getByText('Signed in.',{exact:false}).waitFor();
      }
      roles[name] = {context,page};
      assert.equal((await page.goto('/monastery/earth?lang=en')).status(),200);
      const entries = await page.locator('li[id^="DG-"] [data-steward-site]').evaluateAll(links => links.map(a=>({
        row:a.closest('li').id,site:a.dataset.stewardSite,path:new URL(a.href).pathname
      })));
      assert.deepEqual(entries.map(r=>r.row).sort(),ids);
      for (const entry of entries) {
        assert.equal(entry.site,entry.row);
        assert.equal(entry.path,'/monastery/earth/sites/'+entry.site+'/steward');
      }
      // Resolve each directory link against the mounted application, including the signed-out gate.
      for(let start=0;start<entries.length;start+=8){
        await Promise.all(entries.slice(start,start+8).map(async entry=>{
          const response=await context.request.head(entry.path+'?lang=en');
          assert.equal(response.status(),name==='guest'?401:200,entry.site);
          assert.match(response.headers()['cache-control'],/private, no-store/);
        }));
      }
      report.directory[name]=entries.length;
      await page.locator('[data-steward-site="DG-01"]').click();
      assert.equal(new URL(page.url()).pathname,'/monastery/earth/sites/DG-01/steward');
    }
    const application='/monastery/earth/sites/DG-01/steward?lang=en';
    const canaries={primary:'Private development proposal for visitor cedar.',second:'Private development proposal for visitor maple.'};
    for (const [name,statement] of Object.entries(canaries)) {
      const page=roles[name].page;
      await page.getByLabel('Application statement').fill(statement);
      await page.getByRole('button',{name:'Submit application'}).click();
      await page.getByText('Your application has been submitted and is awaiting review.',{exact:true}).waitFor();
    }
    for (const [name,{context,page}] of Object.entries(roles)) {
      const app = await context.request.get(application);
      const content = await app.text();
      const queue = await context.request.get('/admin/stewards?lang=en&site=DG-01');
      const queueHtml = await queue.text();
      const row = {application:app.status(),queue:queue.status(),canariesOnApplication:[],
        canariesInQueue:[],publicArchive:0};
      for (const [holder,value] of Object.entries(canaries)) {
        if (content.includes(value)) row.canariesOnApplication.push(holder);
        if (queueHtml.includes(value)) row.canariesInQueue.push(holder);
      }
      assert.equal(row.application,name==='guest'?401:200);
      assert.equal(row.queue,name==='guest'?401:name==='reviewer'?200:403);
      assert.deepEqual(row.canariesInQueue,name==='reviewer'?['primary','second']:[]);
      assert.ok(row.canariesOnApplication.every(holder=>holder===name));
      if (name==='primary'||name==='second') assert.match(content,/awaiting review/);
      for(const publicPath of ['/monastery/earth?lang=en','/monastery/earth/sites/DG-01?lang=en']){
        const publicPage=await page.goto(publicPath);
        assert.equal(publicPage.status(),200);
        const html=await page.content();
        for(const value of Object.values(canaries))assert.ok(!html.includes(value));
      }
      row.publicArchive=200;
      report.roles[name]=row;
    }
    const reviewer=roles.reviewer.page;
    await reviewer.goto('/admin/stewards?lang=en');
    await reviewer.locator('li[data-site="DG-01"] a').click();
    const chosen=reviewer.locator('article').filter({hasText:canaries.primary});
    await chosen.getByRole('button',{name:'Approve',exact:true}).click();
    for (const [name,status,text] of [
      ['primary','approved','Your application has been approved.'],
      ['second','pending','Your application has been submitted and is awaiting review.']
    ]) {
      await roles[name].page.goto(application);
      await roles[name].page.getByText(text,{exact:true}).waitFor();
      report.roles[name].statusAfterOneApproval=status;
    }
    // Reuse one cookie jar and the already-open GET documents across actual login changes.
    const {context,page:personal}=roles.guest;
    const queue=await context.newPage(),login=await context.newPage();
    const queuePath='/admin/stewards?lang=en&site=DG-01';
    for(const [page,path] of [[personal,application],[queue,queuePath]]){
      const response=await page.goto(path);
      assert.equal(response.status(),401);
      assert.match(response.headers()['cache-control'],/no-store/);
    }
    report.sameBrowser=[];
    for(const [role,personalText,queueStatus] of [
      ['primary','Your application has been approved.',403],
      ['second','Your application has been submitted and is awaiting review.',403],
      ['reviewer','Application statement',200],
      ['primary','Your application has been approved.',403]
    ]){
      await login.goto('/en/login');
      const refreshed=[personal,queue].map((page,i)=>page.waitForResponse(response=>
        response.request().isNavigationRequest()&&new URL(response.url()).pathname===new URL(i?queuePath:application,preview.origin).pathname));
      await loginForm(login,role);
      const [applicationResponse,queueResponse]=await Promise.all(refreshed);
      assert.equal(applicationResponse.status(),200);assert.equal(queueResponse.status(),queueStatus);
      for(const response of [applicationResponse,queueResponse])assert.match(response.headers()['cache-control'],/private, no-store/);
      await personal.getByText(personalText,{exact:true}).waitFor();
      const queueRows=queue.locator('blockquote');
      if(queueStatus===200)await queueRows.filter({hasText:canaries.second}).waitFor();
      else await queue.getByRole('alert').waitFor();
      const applicationHtml=await personal.content(),queueHtml=await queue.content();
      for(const statement of Object.values(canaries))assert.ok(!applicationHtml.includes(statement));
      assert.equal(queueHtml.includes(canaries.second),queueStatus===200);
      assert.ok(!queueHtml.includes(canaries.primary));
      report.sameBrowser.push({role,application:applicationResponse.status(),personalText,queue:queueStatus,visibleStatements:await queueRows.allTextContents()});
    }
    await personal.goto('/monastery/earth/sites/DG-01?lang=en');
    await queue.goto('/monastery/earth/sites/DG-01?lang=en');
    await context.clearCookies();
    for(const [tab,path] of [[personal,application],[queue,queuePath]]){
      await tab.goBack();
      await tab.getByText(tab===personal?'Sign in in a new tab, then return to this tab to continue.':'Sign in with a reviewer account.',{exact:true}).waitFor();
      assert.equal((await context.request.get(path)).status(),401);
      const html=await tab.content();
      for(const value of Object.values(canaries))assert.ok(!html.includes(value));
    }
    report.afterCookieRemoval={historyBack:'both previously open pages showed sign-in',application:401,queue:401};
    // Use the approved account to propose a directory correction, without adopting it into the public record.
    const profile='/monastery/earth/sites/DG-01',edits=profile+'/record-edits';
    const record=roles.primary.page;
    await record.goto(edits);
    await record.locator('[name=zh]').fill('开发资料校正记录');
    const privateText='Development-only proposed correction for the record.';
    await record.locator('[name=en]').fill(privateText);
    await record.getByRole('button',{name:'提交校正'}).click();
    await record.getByText(privateText,{exact:true}).waitFor();
    const authTab=await roles.primary.context.newPage();
    report.recordSwitches=[];
    for(const [role,status] of [
      ['reviewer',200],['second',403],
      ['primary',200]
    ]){
      await authTab.goto('/en/login');
      const refresh=record.waitForResponse(r=>r.request().isNavigationRequest()&&new URL(r.url()).pathname===edits);
      await loginForm(authTab,role);
      assert.equal((await refresh).status(),status);
      if(status===200)await record.getByText(privateText,{exact:true}).waitFor();
      else await record.getByRole('alert').waitFor();
      const visible=await record.getByText(privateText,{exact:true}).isVisible();
      assert.equal(visible,status===200);
      assert.equal(await record.getByRole('button',{name:'审核采用'}).isVisible(),role==='reviewer');
      assert.equal(await record.getByRole('button',{name:'提交校正'}).isVisible(),role==='primary');
      report.recordSwitches.push({role,status,unpublishedSuggestion:visible});
    }
    // An HTTP-only cookie replacement has no cross-tab broadcast. The live page must still drop its private view.
    const silent=await roles.primary.context.request.post('/en/login',{form:{credential:await credential('second')},headers:{origin:preview.origin,'sec-fetch-site':'same-origin'}});
    assert.equal(silent.status(),200);
    await record.getByRole('alert').waitFor({timeout:25000});
    assert.ok(!(await record.content()).includes(privateText));
    report.recordSwitches.push({role:'second',change:'silent cookie replacement',status:(await roles.primary.context.request.head(edits)).status(),unpublishedSuggestion:false});
    assert.equal(report.recordSwitches.at(-1).status,403);
    const publicRecord=await roles.guest.context.request.get(profile+'?lang=en');
    assert.equal(publicRecord.status(),200);assert.ok(!(await publicRecord.text()).includes(privateText));
    assert.equal((await roles.guest.context.request.get(edits)).status(),401);
    const draftPath='/monastery/earth/sites/DG-02/steward?lang=en';
    await record.goto(draftPath);
    const field=record.getByLabel('Application statement');
    const draftA='Private local draft for applicant A.',draftB='Private local draft for applicant B.';
    async function switchDraft(role){
      await authTab.goto('/en/login');
      const refreshed=record.waitForResponse(r=>r.request().isNavigationRequest()&&new URL(r.url()).pathname===draftPath.split('?')[0]);
      await loginForm(authTab,role);assert.equal((await refreshed).status(),200);
      await field.waitFor();
    }
    await field.fill(draftB);
    await record.waitForFunction(()=>sessionStorage.getItem('dg.steward.'+document.querySelector('[data-draft-slot]').dataset.draftSlot));
    await switchDraft('primary');assert.equal(await field.inputValue(),'');
    await field.fill(draftA);
    await record.waitForFunction(()=>sessionStorage.getItem('dg.steward.'+document.querySelector('[data-draft-slot]').dataset.draftSlot));
    await switchDraft('second');await record.waitForFunction(v=>document.querySelector('#statement')?.value===v,draftB);
    await switchDraft('primary');await record.waitForFunction(v=>document.querySelector('#statement')?.value===v,draftA);
    const clock=performance.now();
    const replaced=await roles.primary.context.request.post('/en/login',{form:{credential:await credential('second')},headers:{origin:preview.origin,'sec-fetch-site':'same-origin'}});
    assert.equal(replaced.status(),200);
    await record.waitForFunction(v=>document.querySelector('#statement')?.value===v,draftB,{timeout:10000});
    report.draftIsolation={site:'DG-02',sameTab:true,separateAccounts:true,ownDraftRestoredForBoth:true,silentAccountSwitchRestoredOnlyNewOwnersDraft:true,silentSwitchObservedMs:Math.round(performance.now()-clock)};
    // Hold status probes open: old private fields must stop being visible even before a reply arrives.
    let releaseProbe;
    const held=new Promise(resolve=>{releaseProbe=resolve;});
    await record.route('**/DG-02/steward?*',async route=>{
      if(route.request().method()==='HEAD')await held;
      try{await route.continue();}catch{/* an aborted probe can already be gone */}
    });
    const stall=performance.now();
    try{
      await record.locator('main[data-draft-view]').waitFor({state:'hidden',timeout:8000});
      report.draftIsolation.stalledProbeConcealedMs=Math.round(performance.now()-stall);
    }finally{releaseProbe();}
    await field.waitFor();
    assert.equal(await field.inputValue(),draftB);
    // The normal sign-in form still notifies other tabs when BroadcastChannel is unavailable.
    await authTab.addInitScript(()=>Object.defineProperty(window,'BroadcastChannel',{value:undefined}));
    let changed;
    const signal=new Promise(resolve=>{changed=resolve;});
    await record.exposeFunction('recordStorageSignal',changed);
    await record.evaluate(()=>window.addEventListener('storage',event=>{
      if(event.key==='dg.steward.auth-change'&&event.newValue==='changed')window.recordStorageSignal();
    }));
    await switchDraft('primary');
    await Promise.race([signal,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('No sign-in storage signal')),5000);t.unref()})]);
    await record.waitForFunction(v=>document.querySelector('#statement')?.value===v,draftA);
    report.draftIsolation.normalSignInWithoutBroadcastRestoredOnlyNewOwnersDraft=true;
    report.directory.resolvedApplicationHandlersPerRole=ids.length;
    report.directory.stableIds=ids;
    // Leave the applicant document open: a decision changes the record, not its account cookie.
    const owner=roles.second.page;
    await owner.goto(application);
    await owner.getByText(/awaiting review/).waitFor();
    await reviewer.goto(queuePath);
    await reviewer.locator('article').filter({hasText:canaries.second}).getByRole('button',{name:'Request additional information'}).click();
    await owner.getByLabel('Additional information').waitFor({timeout:20000});
    const supplement='I will check each source against the parish catalogue before editing.';
    await owner.getByLabel('Additional information').fill(supplement);
    await owner.getByRole('button',{name:'Send additional information'}).click();
    await owner.getByText(/awaiting review/).waitFor();
    await reviewer.reload();
    await reviewer.locator('article').filter({hasText:supplement}).getByRole('button',{name:'Reject',exact:true}).click();
    await owner.getByText('Your application was not approved.',{exact:true}).waitFor({timeout:20000});
    assert.equal(await owner.locator('form').count(),0);
    for(const name of ['guest','primary','second']){
      const queueResponse=await roles[name].context.request.get(queuePath);
      assert.equal(queueResponse.status(),name==='guest'?401:403);
      for(const response of [queueResponse,await roles[name].context.request.get(profile)]){
        assert.ok(!(await response.text()).includes(supplement));
      }
    }
    report.liveDecision={site:'DG-01',states:['pending','needs-info','pending','rejected'],
      ownerReloadedManually:false,finalForms:0,anonymousQueue:401,applicantQueues:403};

    console.log(JSON.stringify(report,null,2));
  } finally {
    await browser.close();
    await preview.close();
    await rm(dir,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
