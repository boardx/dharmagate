import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';
import {recordsPath,totals} from './account-practice-records.mjs';

const dir=await mkdtemp(join(tmpdir(),'consented-online-')),keys=join(dir,'keys');
let host,db;
const browsers=[];
try {
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  const database=join(dir,'development.sqlite');
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database);
  const {chromium}=createRequire(import.meta.url)('playwright');
  const goto=(page,path)=>page.goto(host.origin+path);
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click();
  const marker='script[data-practice-online]';
  async function account(id,timezoneId){
    const browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
    browsers.push(browser);
    const context=await browser.newContext({timezoneId});const page=await context.newPage();
    await goto(page,'/en/login');
    await page.getByLabel('Account credential').fill((await readFile(join(keys,id+'.key'),'utf8')).trim());
    await click(page,'Sign in');return page;
  }
  const [a,b,other]=await Promise.all([account('local-demo','Pacific/Kiritimati'),account('local-demo','Pacific/Honolulu'),account('local-second','UTC')]);
  const rows=()=>db.prepare('SELECT start,elapsed,closed FROM dev_online_span ORDER BY start').all();
  async function until(test,limit=12000){
    const start=Date.now();while(!test()){assert.ok(Date.now()-start<limit,'timed out waiting for span state');await delay(100);}
  }
  await goto(a,recordsPath);await click(a,'开启账户统计');
  await goto(a,'/practice/chant');assert.equal(await a.locator(marker).count(),0);
  await goto(a,recordsPath);await click(a,'同意统计活跃在线时段');
  const fields=[],referrers=[];
  for(const page of [a,b])page.on('request',r=>{
    if(r.url()!==host.origin+'/practice/account-activity')return;
    fields.push([...new URLSearchParams(r.postData()).keys()].sort().join(','));
    referrers.push(r.headers().referer);
  });
  await Promise.all([goto(a,'/practice/chant'),goto(b,'/practice/timer'),goto(other,'/practice/timer')]);
  assert.equal(await other.locator(marker).count(),0);
  const grant=await a.locator(marker).getAttribute('data-practice-online');
  assert.ok(grant&&await b.locator(marker).count());
  assert.deepEqual(rows(),[]);
  await Promise.all([a.keyboard.press('Shift'),b.keyboard.press('Shift')]);
  await until(()=>rows().length===2&&rows().every(r=>r.elapsed>=4000));
  await goto(a,recordsPath);
  await until(()=>rows().filter(r=>r.closed).length>=1);
  await until(()=>rows().every(r=>r.closed),36000);
  const spans=rows(),raw=spans.reduce((n,r)=>n+r.elapsed,0);
  const active=totals(spans.map(r=>({...r,finish:r.start+r.elapsed})),0,Date.now()).seconds;
  assert.ok(active>=29&&active<=31&&Math.floor(raw/1000)>active);
  assert.ok(fields.length&&fields.every(x=>x==='finish,grant,id,ms'));
  assert.ok(referrers.every(x=>x===host.origin+'/'));
  const stale=page=>page.request.post(host.origin+'/practice/account-activity',{form:{id:crypto.randomUUID(),grant,ms:'0',finish:'0'},headers:{origin:host.origin,'sec-fetch-site':'same-origin'}});
  await goto(other,recordsPath);await click(other,'开启账户统计');await click(other,'同意统计活跃在线时段');
  assert.equal((await stale(other)).status(),403);
  const snapshot=page=>page.locator('[data-period]').allTextContents();
  const at=spans[0].start,stamp=t=>new Date(t).toISOString().slice(0,19);
  await a.locator('#sit [name=start]').fill(stamp(at));await a.locator('#sit [name=finish]').fill(stamp(at+5000));await click(a,'确认本段未暂停静坐');
  await goto(b,recordsPath);assert.deepEqual(await snapshot(a),await snapshot(b));
  assert.match((await snapshot(a))[2],new RegExp('静坐 5 秒 · 念佛 0 声 · 活跃在线 '+active+' 秒'));
  await click(a,'关闭在线统计并清除在线时段');
  assert.equal(rows().length,0);assert.match((await snapshot(a))[2],/静坐 5 秒 · 念佛 0 声 · 活跃在线 0 秒/);
  await click(a,'同意统计活跃在线时段');assert.equal((await stale(a)).status(),403);
  const sibling=await a.context().newPage();
  await goto(sibling,'/practice/timer');await sibling.keyboard.press('Shift');await until(()=>rows().length===1);
  await a.bringToFront();
  await click(a,'关闭统计并删除本账户活动记录');assert.equal(rows().length,0);
  await goto(b,'/practice/timer');assert.equal(await b.locator(marker).count(),0);
  const monday=Date.parse('2026-11-30T00:00:00Z');
  const cross=[{start:monday-2000,finish:monday+2500},{start:monday-1000,finish:monday+5000}];
  assert.equal(totals(cross,monday-86400000,monday).seconds,2);assert.equal(totals(cross,monday,monday+86400000).seconds,5);
  console.log(JSON.stringify({scope:'local E02 credential sessions, separate Chromium processes',frontmostContexts:2,sameSessionSiblingTabRevoked:true,sessions:spans.length,sumMilliseconds:raw,uniqueOnlineSeconds:active,independentSittingSeconds:5,stoppedByNavigationAndIdle:true,idleCutoffSeconds:30,defaultOff:true,sourcePageAndContentsExcluded:true,wireFields:fields[0].split(','),originOnlyReferer:true,secondOwnerRejected:403,oldEpochRejected:403,withdrawalClearsOnline:true,overallDisableClearsBoth:true,timezoneContexts:['Pacific/Kiritimati','Pacific/Honolulu'],sameUtcSummaries:true,utcMondayCrossingSplitSeconds:[2,5]},null,2));
} finally{await Promise.all(browsers.map(x=>x.close()));db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
