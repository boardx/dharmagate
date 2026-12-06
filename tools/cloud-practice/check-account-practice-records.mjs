import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';
import {recordsPath} from './account-practice-records.mjs';
const dir=await mkdtemp(join(tmpdir(),'practice-metrics-test-')),keys=join(dir,'keys');
let host,browser;
try{
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  const opts={database:join(dir,'account.sqlite'),credentialFile:join(keys,'bindings.json')};
  host=await startStewardPreview(opts);
  const {chromium}=createRequire(import.meta.url)('playwright');
  browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
  const a=await browser.newPage(),b=await browser.newPage();
  const url=()=>host.origin+recordsPath;
  async function login(page,id){
    await page.goto(host.origin+'/en/login');
    await page.getByLabel('Account credential').fill((await readFile(join(keys,id+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.goto(host.origin+'/?lang=en');await page.getByRole('link',{name:'My practice records'}).click();
  }
  const post=(page,fields)=>page.request.post(url(),{form:fields,headers:{origin:host.origin,'sec-fetch-site':'same-origin'},maxRedirects:0});
  const button=(p,text)=>p.getByRole('button',{name:text,exact:true});
  const all=p=>p.locator('[data-period="all"]').innerText();
  async function confirm(p,selector,values,label){
    const form=p.locator(selector);for(const [key,value] of Object.entries(values))await form.locator('[name="'+key+'"]').fill(value);
    await form.getByRole('button',{name:label}).click();
  }
  const form=(action)=>'form:has([name=action][value='+action+'])';
  assert.equal((await a.goto(url())).status(),401);
  await login(a,'local-demo');await login(b,'local-demo');
  await a.goto(host.origin+'/practice/chant');await a.locator('.chant-more summary').click();await a.getByRole('link',{name:'在账户中确认念佛声数'}).click();
  assert.equal(new URL(a.url()).hash,'#chant');
  await b.goto(host.origin+'/practice/history');await b.getByRole('link',{name:'在账户中确认未暂停静坐区间'}).click();
  assert.equal(new URL(b.url()).hash,'#sit');
  assert.equal(await a.locator('article').count(),0);await button(a,'开启账户统计').click();await b.reload();
  const until=Math.floor(Date.now()/1000)*1000-60000,stamp=ms=>new Date(ms).toISOString().slice(0,19);
  await confirm(a,form('sit'),{start:stamp(until-600000),finish:stamp(until-240000)},'确认本段未暂停静坐');
  const stale=b.waitForResponse(r=>r.request().method()==='POST');
  await confirm(b,form('chant'),{amount:'20'},'确认本次念佛声数');assert.equal((await stale).status(),409);
  await b.goto(url());await confirm(b,form('sit'),{start:stamp(until-360000),finish:stamp(until)},'确认本段未暂停静坐');
  assert.match(await all(b),/600 秒 · 念佛 0 声/);
  const repeat=await b.locator(form('chant')).evaluate(el=>Object.fromEntries(new FormData(el)));repeat.amount='40';
  await confirm(b,form('chant'),{amount:'40'},'确认本次念佛声数');assert.match(await all(b),/600 秒 · 念佛 40 声/);
  assert.equal((await post(b,repeat)).status(),409);
  await b.reload();assert.match(await all(b),/600 秒 · 念佛 40 声/);
  await confirm(b,'article[data-kind=chant] '+form('edit'),{amount:'30'},'保存更正');assert.match(await all(b),/600 秒 · 念佛 30 声/);
  await confirm(b,'article[data-kind=sit]:first-of-type '+form('edit'),{start:stamp(until-480000),finish:stamp(until-240000)},'保存更正');
  assert.match(await all(b),/480 秒 · 念佛 30 声/);
  await b.locator('article[data-kind=sit]').first().getByRole('button',{name:'删除本条'}).click();
  assert.match(await all(b),/360 秒 · 念佛 30 声/);
  await a.goto(url());await login(b,'local-second');await button(b,'开启账户统计').click();
  await confirm(b,form('chant'),{amount:'10'},'确认本次念佛声数');assert.match(await all(b),/0 秒 · 念佛 10 声/);
  const old=await a.locator(form('chant')).evaluate(el=>Object.fromEntries(new FormData(el)));old.amount='8';
  assert.equal((await post(b,old)).status(),403);
  await button(a,'关闭统计并删除本账户活动记录').click();assert.equal((await post(a,old)).status(),409);
  await button(a,'开启账户统计').click();assert.match(await all(a),/0 秒 · 念佛 0 声/);
  await b.reload();assert.match(await all(b),/0 秒 · 念佛 10 声/);
  await host.close();host=await startStewardPreview(opts);await login(b,'local-second');assert.match(await all(b),/0 秒 · 念佛 10 声/);
  console.log(JSON.stringify({guest:401,optIn:false,confirmedIntervalsSeconds:[360,360],uniqueSeconds:600,confirmedVoices:40,correctedVoices:30,correctedIntervalUnion:480,afterOneIntervalDeleted:360,concurrentStale:409,duplicateConfirmedChant:409,otherActor:403,afterDisableStale:409,reopenedBalance:[0,0],otherAfterRestart:[0,10],periods:['UTC today','UTC Monday week','all']},null,2));
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
