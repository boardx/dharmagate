import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,copyFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const dir=await mkdtemp(join(tmpdir(),'private-reading-')),keyDir=join(dir,'keys'),file=join(dir,'mn10.json');
const original=new URL('baselines/development-r105/DG-024/mn10_translation-en-sujato.json',import.meta.url);
let browser,host;
try{
  await copyFile(original,file);
  await provisionDevelopmentAccounts(keyDir,{withSecondApplicant:true});
  host=await startStewardPreview({database:join(dir,'study.db'),credentialFile:join(keyDir,'bindings.json'),studyTranslationFile:file});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const owner=await browser.newContext(),secondDevice=await browser.newContext();
  async function login(page,id){
    await page.goto(host.origin+'/zh/login');
    await page.getByLabel('账户凭据').fill((await readFile(join(keyDir,id+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByText('已登录。',{exact:false}).waitFor();
  }
  const study=await owner.newPage(),other=await secondDevice.newPage();
  await login(study,'local-demo');await login(other,'local-demo');
  await study.goto(host.origin+'/study');await study.getByRole('link',{name:/打开固定版本/}).click();
  await study.locator('p').filter({hasText:'When standing'}).getByRole('link').click();
  await study.getByText(/已选中原文位置/).waitFor();await study.locator('#note').fill('本地阅读位置回归');
  await study.locator('#save').click();await study.getByText(/服务器已返回保存回执/).waitFor();
  await study.getByRole('button',{name:'重新读取',exact:true}).click();
  await study.getByText('继续上次的阅读位置').click();await study.locator('#saved-position').waitFor();
  const resume=study.url();
  const recordId=new URL(resume).pathname.split('/').pop();
  const returnControl=study.getByRole('link',{name:'返回书房',exact:true});
  const back=await returnControl.getAttribute('href');
  await returnControl.focus();await study.keyboard.press('Enter');
  await study.getByText(/已读取当前账号的私人学习记录/).waitFor();
  const focus=await study.evaluate(()=>({control:document.activeElement.textContent,
    ownNote:document.activeElement.closest('article')?.textContent.includes('本地阅读位置回归')??false,
    fragment:location.hash,position:document.getElementById('position').value}));
  assert.ok(focus.ownNote);
  assert.equal(focus.control,'载入笔记与阅读位置');assert.equal(focus.fragment,'');
  assert.equal(back,'/study#item='+recordId);
  await study.keyboard.press('Enter');
  assert.equal(await study.locator('#note').inputValue(),'本地阅读位置回归');
  const position=await study.locator('#position').inputValue();assert.ok(Number(position)>0);
  await study.getByText('继续上次的阅读位置').click();
  await study.locator('#saved-position').waitFor();

  const assertCleared=async()=>{
    await study.getByText('此私人阅读位置当前不可用。请返回书房重新读取。',{exact:true}).waitFor({timeout:30000});
    assert.equal(await study.locator('article').count(),0);
    assert.equal(await study.locator('#saved-position').count(),0);
  };
  // Normal login in another tab sends the host's actual account-change event.
  const switcher=await owner.newPage();await login(switcher,'local-second');
  await assertCleared();assert.equal((await study.request.get(resume)).status(),404);
  assert.equal(await returnControl.getAttribute('href'),'/study');
  await switcher.goto(host.origin+back);await switcher.getByText(/已读取当前账号的私人学习记录/).waitFor();
  assert.equal(await switcher.locator('#items article').count(),0);
  assert.equal(new URL(switcher.url()).hash,'');
  await login(switcher,'local-demo');await study.bringToFront();assert.equal((await study.reload()).status(),200);await study.locator('#saved-position').waitFor();
  await writeFile(file,'{}');await assertCleared();assert.equal((await study.request.get(resume)).status(),404);
  await copyFile(original,file);assert.equal((await study.reload()).status(),200);await study.locator('#saved-position').waitFor();
  await owner.setOffline(true);await study.getByText('连接中断，已隐藏私人阅读位置。').waitFor({timeout:30000});
  assert.equal(await study.locator('article').isVisible(),false);
  await owner.setOffline(false);await study.locator('#saved-position').waitFor();
  await other.goto(host.origin+'/study');await other.getByText('本地阅读位置回归',{exact:true}).waitFor();
  await other.locator('#delete-confirm').fill('DELETE_MY_PRIVATE_STUDY');await other.locator('#delete').click();
  await other.getByText(/服务器确认已删除本账号/).waitFor();
  await assertCleared();assert.equal((await study.request.get(resume)).status(),404);
  assert.deepEqual(await readFile(file),await readFile(original));
  console.log(JSON.stringify({normalSavedPosition:true,returnedToOriginalNote:focus.ownNote,focusedControl:focus.control,restoredPosition:Number(position),foreignRecordHidden:true,twoAuthenticatedDevices:true,switchedAccount:404,
    sourceUnavailable:404,offlineHidden:true,networkRecovered:true,deletedOnSecondDevice:404,sourcePreserved:true,
    periodicCheckMs:15000,requestTimeoutMs:5000}));
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
