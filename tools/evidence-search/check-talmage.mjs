import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {heartOpening} from '../../apps/web/src/earth/talmage-reading.mjs';

const [input,out]=process.argv.slice(2);if(!input||!out)throw Error('Usage: node check-talmage.mjs T08n0251.xml OUTPUT');
const bytes=await readFile(input),hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761');
assert.equal(bytes.toString('utf8').split('xml:id="pT08p0848c0601">')[1].split('</p>')[0].replace(/<[^>]+>|\s/g,''),heartOpening);
const origin='https://dharmagate.us',app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});const runs=[];
try{
 for(const [lang,width] of [['zh',390],['en',1060]]){
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<400});
  await page.route('**/*',async route=>{
   const req=route.request();assert.equal(new URL(req.url()).origin,origin);
   const res=await app.fetch(new Request(req.url(),{headers:await req.allHeaders()}),{},{});
   await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  const oldPath=origin+'/monastery/earth/sites/DG-69?lang='+lang;
  assert.equal((await page.goto(oldPath)).status(),200);assert.equal(await page.locator('#site-title').count(),1);
  await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-69&view=text&content=guide');
  await page.locator('#DG-69 [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  await page.locator('#talmage-guide nav a[href="#talmage-grounds"]').click();
  assert.match(await page.locator('#talmage-grounds').innerText(),/2001 Talmage Road/);
  assert.equal(await page.locator('#source-talmage-map a').getAttribute('href'),'https://mapcarta.com/W153309100');
  assert.match(await page.locator('main').innerText(),/39\.13492, -123\.15746/);
  assert.equal(await page.locator('#source-talmage-directions a').getAttribute('href'),'https://cttbusa.org/directions.html');
  assert.equal(await page.locator('#source-talmage-hall a').getAttribute('href'),'https://www.cttbusa.org/cttb/drba.asp.html');
  assert.equal(new URL(await page.locator('#source-talmage-sutra a').getAttribute('href')).hostname,'www.cttbusa.org');
  await page.locator('#talmage-grounds a[href="#talmage-hall-stop"]').click();const stop=page.url();
  await page.locator('[data-talmage-read]').click();assert.equal(await page.locator('blockquote[lang="lzh"]').innerText(),heartOpening);
  assert.equal(await page.locator('article a[href="https://www.cttbusa.org/heartsutra/heartsutra.htm"]').count(),1);
  const other=lang==='zh'?'en':'zh',toggle=l=>'a[data-directory-language][href*="lang='+l+'"][href*="reading=talmage-heart"]';
  await page.locator(toggle(other)).click();assert.equal(await page.locator('blockquote[lang="lzh"]').innerText(),heartOpening);
  await page.locator(toggle(lang)).click();await page.screenshot({path:join(out,lang+'-verse.png')});
  await page.locator('[data-talmage-return]').click();assert.equal(page.url(),stop);
  await page.locator('#talmage-guide a[href="#site-title"]').click();
  await page.locator('a[href^="/monastery/earth?"][href$="#DG-69"]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('content'),'guide');assert.equal(new URL(page.url()).hash,'#DG-69');
  runs.push({lang,width,oldPath,return:stop,exit:page.url(),line:'T08n0251:0848c06–07',languageRoundTrip:true});await page.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({hash,runs},null,2)+'\n');
}finally{await browser.close();}
