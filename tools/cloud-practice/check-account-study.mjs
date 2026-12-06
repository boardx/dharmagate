// Full HTTP development host. No browser interception, injected cookie or sample edition.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {snapshotSqlite,restoreSqlite,openRecoveredSqlite} from '../media-rights/sqlite-recovery.mjs';
import {tmpdir} from 'node:os';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {mkdtemp,copyFile,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {startStewardPreview} from './steward-preview.mjs';
const [input,output,mullerInput,mode]=process.argv.slice(2);
if(mode!==undefined&&(mode!=='--recover'||!mullerInput))throw Error('Recovery requires both registered editions');
if(!output)throw Error('Usage: check-account-study.mjs MN10_SUJATO_JSON OUTPUT_DIRECTORY [MULLER_REGISTERED_TEXT [--recover]]');
const dir=await mkdtemp(join(tmpdir(),'main-study-')),file=join(dir,'mn10.json'),database=join(dir,'account.sqlite');
await copyFile(input,file);await mkdir(output,{recursive:true});
const keyDir=join(dir,'keys'),credentialFile=join(keyDir,'bindings.json');
await provisionDevelopmentAccounts(keyDir);
const mullerFile=join(dir,'muller.txt');
if(mullerInput)await copyFile(mullerInput,mullerFile);
const settings={database,studyTranslationFile:file,credentialFile,studyMullerFile:mullerInput?mullerFile:undefined};
let host,browser,mullerResume,mullerText,mullerURL,recovery;
const secondNote='第二部英译的开发笔记';
const card=(page,text)=>page.locator('#items article').filter({hasText:text});
const note='本地开发重放用的书房笔记';
try{
  host=await startStewardPreview(settings);
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const sameOrigin=new Set(),noteWrites=new Set();
  async function device(width){
    const context=await browser.newContext({viewport:{width,height:820},hasTouch:width<400});
    context.on('request',r=>{const url=new URL(r.url());sameOrigin.add(url.origin);if([note,secondNote].some(text=>r.postData()?.includes(text)))noteWrites.add(url.pathname);});
    return context.newPage();
  }
  async function login(page,second=false){
    await page.goto(host.origin+'/');
    await page.getByRole('link',{name:'资料库'}).click();
    await page.getByText('我的私人书签、笔记与阅读位置').click();
    await page.getByRole('heading',{name:'登录私人书房'}).waitFor();
    const popup=page.waitForEvent('popup');await page.getByText('打开登录').click();const auth=await popup;
    const subject=second?'local-reviewer':'local-demo';
    await auth.getByLabel('账户凭据').fill((await readFile(join(keyDir,subject+'.key'),'utf8')).trim());
    await auth.getByRole('button',{name:'登录',exact:true}).click();
    await auth.getByText('已登录。',{exact:false}).waitFor();await auth.close();
    await page.getByText('登录后重新读取').click();await page.locator('#items p').first().waitFor();
  }
  const a=await device(960);await login(a);
  await a.getByRole('link',{name:/打开固定版本/}).click();
  const sentence=a.locator('p').filter({hasText:'When standing'});
  const quote=await sentence.locator('span').innerText();
  await sentence.getByRole('link').click();
  await a.getByText(/已选中原文位置/).waitFor();
  const position=Number(await a.locator('#position').inputValue());assert.ok(position>0);
  await a.locator('#bookmarked').check();await a.locator('#note').fill(note);await a.locator('#save').click();
  await a.getByText(/服务器已返回保存回执/).waitFor();
  await a.getByRole('button',{name:'重新读取',exact:true}).click();
  await a.getByText('回到此版本的原文').click();
  assert.equal(await a.locator('p').filter({hasText:'When standing'}).locator('span').innerText(),quote);
  const readerURL=new URL(a.url()).pathname+new URL(a.url()).search;
  if(mullerInput){
    await a.goto(host.origin+'/');await a.getByRole('link',{name:'原文检索'}).click();
    await a.locator('#query').fill("purify one's mind");await a.locator('#search-submit').click();
    await a.locator('.result').filter({hasText:'法句 · 183'}).getByText('打开固定引用 →').click();
    await a.getByText('阅读该版本片段').click();mullerText=await a.locator('#dhp183').innerText();
    mullerURL=new URL(a.url()).pathname+new URL(a.url()).search;
    await a.getByRole('link',{name:'收藏到私人书房'}).click();
    await a.waitForFunction(()=>document.getElementById('bookmarked').checked);
    await a.locator('#position').fill('4');await a.locator('#note').fill(secondNote);await a.locator('#save').click();
    await a.getByText(/服务器已返回保存回执/).waitFor();await a.goto(host.origin+'/study');
    mullerResume=new URL(await card(a,secondNote).getByText('继续上次的阅读位置').getAttribute('href'),host.origin).pathname;
  }
  if(mode==='--recover'){
    const archive=join(dir,'snapshot'),restored=join(dir,'restored'),working=join(dir,'new-host.sqlite');
    const start=performance.now(),receipt=await snapshotSqlite(database,archive);
    const snapshotMs=performance.now()-start;
    await host.close();
    // In this isolated drill remove the scratch source database to preclude a silent restart on it.
    await rm(database);
    const began=performance.now();
    await restoreSqlite(join(archive,'image.sqlite'),receipt,restored);
    const verified=await openRecoveredSqlite(restored,receipt);
    let itemCount,citationCount;
    try{
      itemCount=verified.prepare('SELECT count(*) n FROM study_items').get().n;
      citationCount=verified.prepare('SELECT count(*) n FROM dg_search_citation_locations').get().n;
      assert.equal(itemCount,2);assert.ok(citationCount>=1);
      assert.equal(verified.prepare("SELECT count(*) n FROM sqlite_master WHERE name='dev_sessions'").get().n,0);
    }finally{verified.close();}
    await copyFile(join(restored,'image.sqlite'),working);
    host=await startStewardPreview({...settings,database:working});
    const response=await a.request.get(host.origin+'/api/study/items');
    assert.equal(response.status(),401);
    recovery={format:receipt.format,sha256:receipt.sha256,bytes:receipt.bytes,snapshotMs:Math.round(snapshotMs),
      localRestoreToListeningMs:Math.round(performance.now()-began),itemCount,citationCount,
      sourceDatabaseRemoved:true,newWorkingCopy:true,oldSessionStatus:response.status(),businessRpo:null,businessRto:null};
  }else{
    await host.close();host=await startStewardPreview(settings);
  }
  const b=await device(360);await login(b);
  await card(b,note).getByRole('button',{name:'载入笔记与阅读位置'}).click();
  assert.equal(await b.locator('#note').inputValue(),note);assert.equal(await b.locator('#bookmarked').isChecked(),true);
  assert.equal(Number(await b.locator('#position').inputValue()),position);
  await card(b,note).getByText('继续上次的阅读位置').click();
  assert.equal(await b.locator('#saved-position').innerText(),quote[0]);
  assert.ok((await b.locator('article').innerText()).includes(quote));
  const resume=new URL(b.url()).pathname;
  await b.screenshot({path:join(output,'account-resume.png')});
  const outsider=await device(800);await login(outsider,true);
  await outsider.getByText('尚无私人书签、笔记或阅读位置。').waitFor();
  assert.equal((await outsider.goto(host.origin+resume)).status(),404);
  if(mullerInput){
    assert.equal((await outsider.goto(host.origin+mullerResume)).status(),404);
    assert.equal((await b.goto(host.origin+mullerResume)).status(),200);
    assert.equal(await b.locator('article').innerText(),mullerText);
    assert.equal(await b.locator('#saved-position').innerText(),Array.from(mullerText)[4]);
  }
  const cancelled=await device(800);await cancelled.goto(host.origin+'/study');await cancelled.getByText('取消并返回资料库').click();
  await login(cancelled);await cancelled.getByText(note,{exact:true}).waitFor();
  await card(cancelled,note).getByRole('button',{name:'载入笔记与阅读位置'}).click();
  const unsaved=note+' · 未提交的草稿';
  await cancelled.locator('#note').fill(unsaved);
  await writeFile(file,'{}');
  await cancelled.locator('#refresh').click();
  await card(cancelled,note).getByText(/引用当前不可用/).waitFor();
  assert.equal(await cancelled.locator('#save').isDisabled(),true,'The open editor must agree with the refreshed unavailable bookmark');
  assert.match(await cancelled.locator('#availability').innerText(),/不可用/);
  assert.equal(await cancelled.locator('#note').inputValue(),unsaved);
  assert.equal((await b.goto(host.origin+resume)).status(),404);
  assert.equal((await b.goto(host.origin+readerURL)).status(),404);
  await b.goto(host.origin+'/study');await b.getByText(note,{exact:true}).waitFor();assert.equal(await card(b,note).getByText('继续上次的阅读位置').count(),0);
  if(mullerInput){
    assert.equal((await b.goto(host.origin+mullerResume)).status(),200);
    await copyFile(input,file);await writeFile(mullerFile,'local input changed');
    assert.equal((await b.goto(host.origin+mullerResume)).status(),404);
    assert.equal((await b.request.get(host.origin+mullerURL)).status(),404);
    assert.equal((await b.goto(host.origin+resume)).status(),200);
    await b.goto(host.origin+'/study');await card(b,secondNote).getByText(/引用当前不可用/).waitFor();
    assert.equal(await card(b,secondNote).getByText('继续上次的阅读位置').count(),0);
  }
  await copyFile(input,file);
  await cancelled.locator('#refresh').click();
  await card(cancelled,note).getByText('继续上次的阅读位置').waitFor();
  assert.equal(await cancelled.locator('#save').isEnabled(),true);
  assert.equal(await cancelled.locator('#note').inputValue(),unsaved);
  assert.equal(await cancelled.locator('#revision').innerText(),'1');
  for(const page of [b,cancelled]){
    await page.goto(host.origin+'/study');
    await card(page,note).getByRole('button',{name:'载入笔记与阅读位置'}).click();
  }
  const remote=note+' · 桌面补记',local=note+' · 手机补记',merged=remote+'，手机补记';
  await cancelled.locator('#note').fill(remote);await cancelled.locator('#save').click();
  await cancelled.getByText(/服务器已返回保存回执/).waitFor();
  await b.locator('#note').fill(local);await b.locator('#position').fill('2');await b.locator('#bookmarked').uncheck();
  await b.locator('#save').click();await b.getByText(/发生版本冲突/).waitFor();
  await b.locator('#refresh').click();
  await card(b,remote).getByRole('button',{name:/保留本页草稿/}).click();
  assert.equal(await b.locator('#note').inputValue(),local);
  assert.equal(await b.locator('#position').inputValue(),'2');assert.equal(await b.locator('#bookmarked').isChecked(),false);
  await cancelled.locator('#refresh').click();await card(cancelled,remote).waitFor();
  await b.locator('#note').fill(merged);await b.locator('#save').click();await b.getByText(/服务器已返回保存回执/).waitFor();
  await cancelled.locator('#refresh').click();
  await card(cancelled,merged).getByRole('button',{name:'载入笔记与阅读位置'}).click();
  assert.equal(await cancelled.locator('#revision').innerText(),'3');
  assert.equal(await cancelled.locator('#position').inputValue(),'2');assert.equal(await cancelled.locator('#bookmarked').isChecked(),false);
  assert.equal((await outsider.request.get(host.origin+resume)).status(),404);
  assert.deepEqual([...noteWrites],['/api/study/items']);assert.ok([...sameOrigin].every(x=>x.startsWith('http://127.0.0.1:')));
  await writeFile(join(output,'account-study.json'),JSON.stringify({editorPermissionAfterRefresh:{withdrawnSaveDisabled:true,restoredSaveEnabled:true,unsavedDraftPreserved:true},crossDeviceConflict:{stale:409,serverVersionPreservedUntilSave:true,localDraftPreserved:true,savedRevision:3,otherAccount:404},login:'主站开发账号从实际登录表单签发 HttpOnly 会话',storage:recovery?'校验在线备份，恢复到全新宿主工作副本':'重启原主站宿主并使用同一个磁盘 SQLite 数据库',...(recovery?{recovery}:{}),edition:'Bhikkhu Sujato, MN 10:6.1',revision:'c336b29972190d39ebbf758c6044b260b6b7d2dc',readerURL,position,marker:quote[0],savedNoteRecovered:true,bookmarkRecovered:true,otherAccountRead:404,cancelThenSignInPreserved:true,changedFileResume:404,changedFileOldReader:404,...(mullerInput?{sameHostSources:{secondEdition:'F. Max Müller, Dhammapada 183',readerURL:mullerURL,savedWithSameSignedInSession:true,bothRecoveredAfterHostRestart:true,otherAccountResume:404,changedMullerInput:{resume:404,reader:404,bilaraResume:200},changedBilaraInput:{resume:404,reader:404,mullerResume:200}}}:{}),noteWrites:[...noteWrites]},null,2)+'\n');
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
