// Exercise the development login and the same operations routes used by the main router.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const {startStewardPreview}=await import('./steward-preview.mjs');
  const dev=await startStewardPreview({fixtureAccounts:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:320,height:780}});
    await page.goto(dev.origin+'/admin');
    await page.getByRole('link',{name:'前往登录'}).click();
    await page.getByRole('button',{name:'以本地审核员登录'}).click();
    await page.getByRole('link',{name:'进入运营后台'}).click();
    await page.getByRole('heading',{name:'运营后台',exact:true}).waitFor();
    const links=await page.getByRole('navigation',{name:'运营模块'}).getByRole('link').evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.pathname]));
    for(const [label,path] of links){
      await page.getByRole('link',{name:label,exact:true}).click();await page.waitForURL(dev.origin+path);
      assert.ok(await page.locator('main h1').isVisible());await page.goto(dev.origin+'/admin');
    }
    dev.setReviewAccess('local-reviewer',false);
    const denied=await page.reload();assert.equal(denied.status(),403);
    await page.getByRole('link',{name:'切换登录账户'}).waitFor();
    assert.equal(await page.getByRole('navigation',{name:'运营模块'}).count(),0);
    console.log(JSON.stringify({viewport:320,loginToAdmin:true,reachable:links.map(([,path])=>path),demotion:403}));
  }finally{await browser.close();await dev.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
