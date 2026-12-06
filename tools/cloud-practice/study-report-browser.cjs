// Local Chromium smoke test. Every request is intercepted before network dispatch.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');

(async()=>{
  const {createPrivateStudyApplication}=await import('../../iterations-20261029/private-study-ui/application.mjs');
  const {createIdentityBoundary}=await import('../../apps/web/src/identity-boundary.mjs');
  const db=new DatabaseSync(':memory:'),origin='https://dharmagate.us';
  const identity=createIdentityBoundary({readLegacySession(request){
    const id=request.headers.get('cookie')?.split('=')[1];
    return ['reader','reviewer'].includes(id)&&{user:{id},expires:new Date(Date.now()+60000).toISOString()};
  },lookupMembership:(subjectId,tenantId)=>({tenantId,subjectId,role:subjectId==='reviewer'?'reviewer':'member'})});
  const app=createPrivateStudyApplication({enabled:true,db,tenantId:'demo',identity,
    resolveCitation:({versionId,segmentKey})=>({segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:'a'.repeat(64)}),
    readReportEvidence:({versionId,locator})=>({versionId,locator,workId:'mn2',published:true,current:true,actions:{read:true},contentSha256:(versionId==='v1'?'a':'b').repeat(64)})});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||
    (require('node:fs').existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  async function workspace(id){
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.addCookies([{name:'test_session',value:id,url:origin,httpOnly:true}]);
    await context.route('**/*',async route=>{
      const r=route.request();
      if(new URL(r.url()).origin!==origin)return route.abort();
      const response=await app.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postData()||undefined}));
      if(!response)return route.fulfill({status:404,body:''});
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    });
    const page=await context.newPage();page.setDefaultTimeout(6000);await page.goto(origin+'/study');return page;
  }
  try{
    const owner=await workspace('reader'),reviewer=await workspace('reviewer');
    await owner.locator('#version').fill('v1');await owner.locator('#segment').fill('mn2:1.1');
    await owner.locator('#category').selectOption('misquotation');await owner.locator('#complaint').fill('Private complaint only.');
    await owner.locator('#report-submit').click();await owner.waitForFunction(()=>document.getElementById('status').textContent.includes('报告已私存'));
    await reviewer.getByRole('link',{name:'进入资料纠错审核'}).click();
    await reviewer.getByText('当前没有待处理报告。').waitFor();
    await owner.locator('#refresh').click();await owner.getByRole('button',{name:'将此报告原文送交本租户的独立审核员'}).click();
    await owner.getByText(/已送审 · 原版本 v1/).waitFor();
    await reviewer.locator('#refresh').click();await reviewer.getByText('Private complaint only.').waitFor();
    await reviewer.getByRole('button',{name:'受理',exact:true}).click();
    await reviewer.getByLabel('已核准的更正版本').fill('v2');
    await reviewer.getByLabel(/处理理由/).fill('更正版本已与原段落核对。');
    await reviewer.getByRole('button',{name:'关联更正版本'}).click();await reviewer.getByText('处理已保存。').waitFor();
    await owner.locator('#refresh').click();await owner.getByText(/已更正 · 审核员-.+ · 更正版本 v2/).waitFor();
    assert(await owner.getByText(/已送审 · 原版本 v1/).isVisible());
    console.log('Private report, opt-in handoff, reviewer decision and owner version history passed.');
  }finally{await browser.close();db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
