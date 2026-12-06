import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';
import {recordsPath} from './account-practice-records.mjs';

const before=process.argv.includes('--before'),dir=await mkdtemp(join(tmpdir(),'auto-sit-')),keys=join(dir,'keys');
let host,browser,db;
try{
 await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
 const database=join(dir,'development.sqlite');
 host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
 db=new DatabaseSync(database);
 const {chromium}=createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
 const page=await browser.newPage(),other=await browser.newPage();
 const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
 for(const [p,actor] of [[page,'local-demo'],[other,'local-second']]){
  await p.goto(host.origin+'/en/login');await p.getByLabel('Account credential').fill((await readFile(join(keys,actor+'.key'),'utf8')).trim());
  await click(p,'Sign in');await p.goto(host.origin+recordsPath);await click(p,'开启账户统计');await click(p,'同意统计引导静坐时段');
 }
 await page.goto(host.origin+'/practice/timer');
 const grant=await page.locator('[data-practice-sitting]').getAttribute('data-practice-sitting');
 await page.locator('#open-settings').click();await page.locator('#preparation').selectOption('0');await page.keyboard.press('Escape');
 await page.locator('#start').click();await page.waitForTimeout(1250);await page.locator('#pause').click();
 await page.waitForTimeout(300);
 await page.locator('#resume').click();await page.waitForTimeout(1350);await page.locator('#end').click();
 await page.waitForTimeout(300);
 const [row,kept]=db.prepare('SELECT id,elapsed,closed FROM dev_sitting_span WHERE closed=1 ORDER BY start').all();
 assert.ok(kept?.elapsed>=1000);
 assert.ok(row?.elapsed>=1000);
 await page.goto(host.origin+recordsPath);
 assert.match(await page.locator('[data-period=all]').innerText(),new RegExp('自动静坐 '+Math.floor((row.elapsed+kept.elapsed)/1000)+' 秒'));
 const removeName='删除此自动静坐时段';
 if(before){assert.equal(await page.getByRole('button',{name:removeName}).count(),0);console.log(JSON.stringify({duration:row.elapsed,canDeleteOne:false}));}
 else{
  await other.reload();
  assert.equal(await other.getByRole('button',{name:removeName}).count(),0);
  const post=(p,path,form)=>p.request.post(host.origin+path,{form,headers:{origin:host.origin,'sec-fetch-site':'same-origin'},maxRedirects:0});
  const otherForm=await other.locator('form:has([value=sitting-off])').evaluate(f=>Object.fromEntries(new FormData(f)));
  assert.equal((await post(other,recordsPath,{...otherForm,action:'delete-auto-sit',id:row.id})).status(),404);
  await page.locator('form').filter({has:page.locator('input[value=\"'+row.id+'\"]')}).getByRole('button',{name:removeName}).click();
  assert.equal(await page.getByRole('button',{name:removeName}).count(),1);
  assert.match(await page.locator('[data-period=all]').innerText(),new RegExp('自动静坐 '+Math.floor(kept.elapsed/1000)+' 秒'));
  assert.ok(await page.getByRole('button',{name:'关闭自动静坐并清除自动时段'}).isVisible());
  for(const [ms,finish] of [['0','0'],[String(row.elapsed),'1']]){
   assert.equal((await post(page,'/practice/account-sitting',{grant,id:row.id,ms,finish})).status(),204);
  }
  await page.reload();assert.match(await page.locator('[data-period=all]').innerText(),new RegExp('自动静坐 '+Math.floor(kept.elapsed/1000)+' 秒'));
  console.log(JSON.stringify({duration:row.elapsed,canDeleteOne:true,consentStillOn:true,foreignDelete:404,replayed:[204,204],remainingMilliseconds:kept.elapsed,replayedSecondsAdded:0}));
 }
}finally{await browser?.close();db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
