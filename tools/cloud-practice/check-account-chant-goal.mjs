import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const directory=await mkdtemp(join(tmpdir(),'account-chant-')),keys=join(directory,'keys');
const {chromium}=createRequire(import.meta.url)('playwright');
let host,browser;
try{
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  const options={database:join(directory,'development.sqlite'),credentialFile:join(keys,'bindings.json')};
  host=await startStewardPreview(options);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const first=await browser.newContext(),other=await browser.newContext(),a=await first.newPage(),b=await other.newPage();
  for(const page of [a,b]){
    page.setDefaultTimeout(15000);
  }
  const goal='/practice/chant/account-goal';
  async function login(page,subject){
    await page.goto(host.origin+'/en/login');
    await page.getByLabel('Account credential').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
  }
  const value=page=>page.locator('[name=voices]').inputValue();
  const save=async(page,n,status=303)=>{
    await page.locator('[name=voices]').fill(String(n));
    const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===goal);
    await page.getByRole('button',{name:'保存账户目标'}).click();
    assert.equal((await posted).status(),status,await page.locator('main').innerText());
  };
  assert.equal((await a.goto(host.origin+goal)).status(),401);
  await login(a,'local-demo');await login(b,'local-demo');
  await a.goto(host.origin+'/?lang=en');await a.getByRole('link',{name:'Recitation practice'}).click();
  await a.locator('#chant-open-settings').click();
  await a.locator('#chant-goal').fill('230');await a.locator('#chant-save-goal').click();
  await a.getByRole('link',{name:'可跨设备恢复的个人念佛目标'}).click();
  assert.equal(await value(a),'0');
  await save(a,310);assert.equal(await value(a),'310');
  await b.goto(host.origin+goal);assert.equal(await value(b),'310');
  await b.getByRole('link',{name:'按账户目标念佛'}).click();
  await b.getByText(/本次使用账户目标：310 声（31 组）/).waitFor();
  await b.getByRole('link',{name:'调整账户目标'}).click();
  await save(b,450);
  await save(a,120,409);await a.getByText('另一处已修改目标。').waitFor();
  await a.getByRole('link',{name:'重新读取当前账户目标'}).click();assert.equal(await value(a),'450');
  const switcher=await first.newPage();await login(switcher,'local-second');
  await save(a,510,403);await a.getByText('表单已过期或账户已变化。').waitFor();
  await a.getByRole('link',{name:'重新读取当前账户目标'}).click();assert.equal(await value(a),'0');
  await save(a,770);assert.equal(await value(a),'770');
  await b.reload();assert.equal(await value(b),'450');
  await host.close();host=await startStewardPreview(options);
  await login(b,'local-demo');await b.goto(host.origin+goal);assert.equal(await value(b),'450');
  await save(b,0);assert.equal(await value(b),'0');
  await login(a,'local-second');await a.goto(host.origin+goal);assert.equal(await value(a),'770');
  console.log(JSON.stringify({entry:'/ → /practice/chant → '+goal,anonymous:401,defaultGoal:0,deviceGoal:230,
    explicitlySaved:310,secondContextRead:310,edited:450,afterRestart:450,afterClear:0,
    separateAccount:770,staleWriteRejected:true,oldAccountFormRejected:true,scope:'loopback Chromium contexts and credential-bound SQLite'}));
}finally{await browser?.close();await host?.close();await rm(directory,{recursive:true,force:true});}
