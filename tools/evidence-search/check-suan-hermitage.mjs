import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {suanPassage} from '../../apps/web/src/earth/suan-mokkh-reading.mjs';

const [input,out]=process.argv.slice(2);if(!input||!out)throw Error('Usage: node check-suan-hermitage.mjs mn118_root-pli-ms.json OUTPUT');
const bytes=await readFile(input),hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,'65eeb3cb1e395fa4aa103928c2262e2f50bad8d76b197534746e161ef988c15c');
assert.equal(JSON.parse(bytes)['mn118:15.2'].trim(),suanPassage);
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
  await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-40&view=text&content=guide');
  await page.locator('#DG-40 [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  await page.locator('#suan-guide nav a[href="#suan-arrival"]').click();
  assert.match(await page.locator('#suan-arrival').innerText(),/1\.5/);
  assert.equal(await page.locator('#source-suan-hermitage-map a').getAttribute('href'),'https://mapcarta.com/N5494800821');
  assert.match(await page.locator('main').innerText(),/9\.35394, 99\.18500/);
  for(const id of ['suan-travel','suan-study','suan-registration'])assert.equal(new URL(await page.locator('#source-'+id+' a').getAttribute('href')).hostname,'www.suanmokkh-idh.org');
  await page.locator('#suan-arrival a[href="#suan-study"]').click();const stop=page.url();
  await page.locator('[data-suan-read]').click();assert.equal(await page.locator('blockquote[lang="pi"]').innerText(),suanPassage);
  const other=lang==='zh'?'en':'zh',toggle=l=>'a[data-directory-language][href*="lang='+l+'"][href*="reading=suan-breathing"]';
  await page.locator(toggle(other)).click();assert.equal(await page.locator('blockquote[lang="pi"]').innerText(),suanPassage);
  await page.locator(toggle(lang)).click();await page.screenshot({path:join(out,lang+'-verse.png')});
  await page.locator('[data-suan-return]').click();assert.equal(page.url(),stop);
  await page.locator('#suan-guide a[href="#site-title"]').click();
  await page.locator('a[href^="/monastery/earth?"][href$="#DG-40"]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('content'),'guide');assert.equal(new URL(page.url()).hash,'#DG-40');
  runs.push({lang,width,return:stop,exit:page.url(),line:'mn118:15.2',languageRoundTrip:true});await page.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({hash,runs},null,2)+'\n');
}finally{await browser.close();}
