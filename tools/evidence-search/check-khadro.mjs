import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {khadroVerse} from '../../apps/web/src/earth/khadro-reading.mjs';

const [input,out]=process.argv.slice(2);if(!input||!out)throw Error('Usage: node check-khadro.mjs dhp179-196_root-pli-ms.json OUTPUT');
const bytes=await readFile(input),hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,'bd4b478b1b65d97165b24532ab64223ce2de3824dbbf1cddc65935757b645cc0');
assert.equal([1,2,3,4].map(i=>JSON.parse(bytes)['dhp195:'+i].trim()).join('\n'),khadroVerse);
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
  await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-76&view=text&content=guide');
  await page.locator('#DG-76 [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  await page.locator('#khadro-guide nav a[href="#khadro-arrival"]').click();
  assert.match(await page.locator('#khadro-arrival').innerText(),/1211/);
  assert.equal(await page.locator('#source-khadro-ling-wikidata a').getAttribute('href'),'https://www.wikidata.org/wiki/Q25419463#P625');
  assert.match(await page.locator('main').innerText(),/-29\.49190, -50\.74051/);
  for(const id of ['khadro-ling-centre','khadro-ling-visit'])assert.equal(new URL(await page.locator('#source-'+id+' a').getAttribute('href')).hostname,'www.templobudista.org');
  assert.equal(new URL(await page.locator('#source-khadro-monuments a').getAttribute('href')).hostname,'www.templobudista.org');
  await page.locator('#khadro-arrival a[href="#khadro-monument-stop"]').click();const stop=page.url();
  await page.locator('[data-khadro-read]').click();assert.equal(await page.locator('blockquote[lang="pi"]').innerText(),khadroVerse);
  const other=lang==='zh'?'en':'zh',toggle=l=>'a[data-directory-language][href*="lang='+l+'"][href*="reading=khadro-honour"]';
  await page.locator(toggle(other)).click();assert.equal(await page.locator('blockquote[lang="pi"]').innerText(),khadroVerse);
  await page.locator(toggle(lang)).click();await page.screenshot({path:join(out,lang+'-verse.png')});
  await page.locator('[data-khadro-return]').click();assert.equal(page.url(),stop);
  await page.locator('#khadro-guide a[href="#site-title"]').click();
  await page.locator('a[href^="/monastery/earth?"][href$="#DG-76"]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('content'),'guide');assert.equal(new URL(page.url()).hash,'#DG-76');
  runs.push({lang,width,return:stop,exit:page.url(),line:'dhp195:1–4',languageRoundTrip:true});await page.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({hash,runs},null,2)+'\n');
}finally{await browser.close();}
