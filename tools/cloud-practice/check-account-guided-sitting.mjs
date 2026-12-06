import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {startStewardPreview} from './steward-preview.mjs';
import {recordsPath} from './account-practice-records.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';

const dir=await mkdtemp(join(tmpdir(),'guided-sitting-')),keys=join(dir,'keys'),database=join(dir,'local.sqlite');
let host,browser,db;
try{
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database);
  const {chromium}=createRequire(import.meta.url)('playwright');
  browser=await chromium.launch({executablePath:'/usr/bin/chromium'});const context=await browser.newContext();
  const page=await context.newPage(),ledger=await context.newPage(),other=await browser.newPage();
  const go=(p,path)=>p.goto(host.origin+path);
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  const all=p=>p.locator('[data-period=all]').innerText();
  async function login(p,id){
    await go(p,'/en/login');await p.getByLabel('Account credential').fill((await readFile(join(keys,id+'.key'),'utf8')).trim());await click(p,'Sign in');
  }
  const spans=()=>db.prepare('SELECT start,elapsed,closed FROM dev_sitting_span ORDER BY start').all();
  async function until(fn,timeout=20000){
    const began=Date.now();while(!fn()){assert.ok(Date.now()-began<timeout,'timed out waiting for practice ledger');await wait(100);}
  }
  await login(page,'local-demo');await login(other,'local-second');
  await go(ledger,recordsPath);await click(ledger,'开启账户统计');
  await go(page,'/practice/timer');assert.equal(await page.locator('[data-practice-sitting]').count(),0);
  await click(ledger,'同意统计引导静坐时段');await page.reload();
  const grant=await page.locator('[data-practice-sitting]').getAttribute('data-practice-sitting');
  assert.ok(grant);assert.equal(await page.locator('[data-practice-online]').count(),0);
  await go(other,'/practice/timer');assert.equal(await other.locator('[data-practice-sitting]').count(),0);
  await page.bringToFront();await page.locator('#start').click();
  await page.waitForFunction(()=>document.body.dataset.sessionState==='running');
  assert.match(await page.locator('#phase').innerText(),/准备/);assert.deepEqual(spans(),[]);
  await until(()=>spans().length===1);
  await wait(1300);await ledger.bringToFront();await wait(1500);await page.bringToFront();
  await page.locator('#pause').click();await until(()=>spans()[0]?.closed===1);
  const first=spans()[0].elapsed;
  assert.ok(first>=2500&&first<8000);
  await wait(1700);assert.equal(spans()[0].elapsed,first);
  await page.locator('#resume').click();await until(()=>spans().length===2);
  await wait(1300);await page.locator('#end').click();await until(()=>spans().every(s=>s.closed===1));
  const measured=spans(),seconds=Math.floor(measured.reduce((a,s)=>a+s.elapsed,0)/1000);
  assert.ok(measured[1].start-measured[0].start-first>=1500);
  await go(ledger,recordsPath);assert.match(await all(ledger),new RegExp('静坐 '+seconds+' 秒 · 念佛 0 声 · 活跃在线 0 秒 · 自动静坐 '+seconds+' 秒'));
  const inside=Math.ceil(measured[0].start/1000)*1000,stamp=x=>new Date(x).toISOString().slice(0,19);
  await ledger.locator('#sit [name=start]').fill(stamp(inside));await ledger.locator('#sit [name=finish]').fill(stamp(inside+1000));await click(ledger,'确认本段未暂停静坐');
  assert.match(await all(ledger),new RegExp('静坐 '+seconds+' 秒 ·'));
  const replay=p=>p.request.post(host.origin+'/practice/account-sitting',{headers:{origin:host.origin,'sec-fetch-site':'same-origin'},form:{grant,id:crypto.randomUUID(),ms:'0',finish:'0'}});
  await go(other,recordsPath);await click(other,'开启账户统计');await click(other,'同意统计引导静坐时段');assert.equal((await replay(other)).status(),403);
  await page.locator('#start').click();await until(()=>spans().length===3);
  await click(ledger,'关闭自动静坐并清除自动时段');assert.deepEqual(spans(),[]);
  await wait(5500);assert.deepEqual(spans(),[]);assert.equal((await replay(page)).status(),403);
  assert.match(await all(ledger),/静坐 1 秒 · 念佛 0 声 · 活跃在线 0 秒 · 自动静坐 0 秒/);
  await click(ledger,'同意统计引导静坐时段');assert.equal((await replay(page)).status(),403);
  await go(other,'/practice/timer');
  await other.locator('#open-settings').click();
  await other.locator('#duration').fill('1');await other.locator('#preparation').selectOption('0');
  await other.keyboard.press('Escape');await other.locator('#start').click();
  await until(()=>spans().some(r=>r.closed===1),75000);
  const complete=spans().filter(r=>r.closed===1);
  assert.equal(complete.length,1);assert.equal(complete[0].elapsed,60000);
  await go(other,recordsPath);assert.match(await all(other),/静坐 60 秒 · 念佛 0 声 · 活跃在线 0 秒 · 自动静坐 60 秒/);
  console.log(JSON.stringify({naturalOneMinuteMilliseconds:complete[0].elapsed,scope:'local credential-bound E02, native guided timer and SQLite',preparationSecondsExcluded:10,confirmedSittingSegmentsMilliseconds:measured.map(r=>r.elapsed),pauseGapMilliseconds:measured[1].start-measured[0].start-first,tabSwitchRetainedSingleInterval:true,earlyEndClosed:true,confirmedSeconds:seconds,onlineSeconds:0,manualOverlapAddedSeconds:0,withdrawalDuringActiveRun:true,manualSecondsRetained:1,otherOwner:403,staleConsentAfterReenable:403},null,2));
}finally{await browser?.close();db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
