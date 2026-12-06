const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const {startStewardPreview}=await import('./steward-preview.mjs');
  const dev=await startStewardPreview({fixtureAccounts:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    const a=await browser.newPage({viewport:{width:390,height:820}}),r=await browser.newPage();
    const dir=dev.origin+'/monastery/earth/sites/DG-28',edit=dir+'/record-edits';
    for(const [p,button] of [[a,'Sign in as local test applicant'],[r,'Sign in as local reviewer']]){
      await p.goto(dev.origin+'/en/login');await p.getByRole('button',{name:button,exact:true}).click();
    }
    await a.goto(dir+'/steward?lang=en');
    await a.getByLabel('Application statement').fill('I can verify sources for this synthetic development revision.');
    await a.getByRole('button',{name:'Submit application'}).click();
    await r.goto(dev.origin+'/admin/stewards?site=DG-28&lang=en');
    await r.getByRole('button',{name:'Approve',exact:true}).click();
    await r.getByRole('link',{name:'View the final decision'}).waitFor();
    await a.goto(edit);await a.getByLabel('中文介绍').fill('本地校对说明');
    await a.getByLabel('English introduction').fill('Only a local development correction.');
    await a.getByRole('button',{name:'提交校正'}).click();
    await r.goto(edit);await r.getByLabel('审阅理由').fill('Reviewed in a local development session.');
    await r.getByRole('button',{name:'审核采用'}).click();
    await a.goto(dir+'?lang=en');await a.getByText('Only a local development correction.',{exact:true}).waitFor();
    await r.getByLabel('审阅理由').fill('Restore the packaged record.');
    await r.getByRole('button',{name:'恢复目录原版'}).click();
    await a.reload();assert.equal(await a.getByText('Only a local development correction.',{exact:true}).count(),0);
    console.log(JSON.stringify({site:'DG-28',nativeFormPost:['submit','approve','restore'],restored:true}));
  }finally{await browser.close();await dev.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
