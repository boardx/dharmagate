import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {heartOpening} from '../../apps/web/src/earth/haeinsa-reading.mjs';

const [input,out]=process.argv.slice(2);if(!input||!out)throw Error('Usage: node check-haeinsa.mjs T08n0251.xml OUTPUT');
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
  await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-58&view=text&content=guide');
  await page.locator('#DG-58 [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  await page.locator('#haeinsa-guide nav a[href="#haeinsa-grounds"]').click();
  assert.match(await page.locator('#haeinsa-grounds').innerText(),/737/);
  assert.equal(await page.locator('#source-haeinsa-map a').getAttribute('href'),'https://whc.unesco.org/en/list/0737/maps/');
  assert.match(await page.locator('main').innerText(),/35\.80167, 128\.09871/);
  for(const id of ['haeinsa-property','haeinsa-map'])assert.equal(new URL(await page.locator('#source-'+id+' a').getAttribute('href')).hostname,'whc.unesco.org');
  assert.equal(new URL(await page.locator('#source-haeinsa-catalogue a').getAttribute('href')).hostname,'kabc.dongguk.edu');
  assert.equal(new URL(await page.locator('#source-haeinsa-lines a').getAttribute('href')).searchParams.get('dataId'),'ABC_IT_K0020_T_001');
  assert.match(await page.locator('#haeinsa-canon-stop').innerText(),/05-1035/);
  await page.locator('#haeinsa-grounds a[href="#haeinsa-canon-stop"]').click();const stop=page.url();
  await page.locator('[data-haeinsa-read]').click();assert.equal(await page.locator('blockquote[lang="lzh"]').innerText(),heartOpening);
  const other=lang==='zh'?'en':'zh',toggle=l=>'a[data-directory-language][href*="lang='+l+'"][href*="reading=haeinsa-heart"]';
  await page.locator(toggle(other)).click();assert.equal(await page.locator('blockquote[lang="lzh"]').innerText(),heartOpening);
  await page.locator(toggle(lang)).click();await page.screenshot({path:join(out,lang+'-verse.png')});
  await page.locator('[data-haeinsa-return]').click();assert.equal(page.url(),stop);
  await page.locator('#haeinsa-guide a[href="#site-title"]').click();
  await page.locator('a[href^="/monastery/earth?"][href$="#DG-58"]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('content'),'guide');assert.equal(new URL(page.url()).hash,'#DG-58');
  runs.push({lang,width,return:stop,exit:page.url(),line:'T08n0251:0848c06–07',languageRoundTrip:true});await page.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({hash,runs},null,2)+'\n');
}finally{await browser.close();}
