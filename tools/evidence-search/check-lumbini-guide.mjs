import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {lumbiniLine} from '../../apps/web/src/earth/lumbini-reading.mjs';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node check-lumbini-guide.mjs snp3.11_root-pli-ms.json OUTPUT');
const bytes=await readFile(input),hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,'01f575d8554a6c8ae9e60bacf85d98e230c58565ca77610e1401605c135a1cb3');
assert.equal(lumbiniLine,JSON.parse(bytes)['snp3.11:5.3'].trim());
const origin='https://dharmagate.us',app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const visits=[];await mkdir(output,{recursive:true});
try{
 for(const [lang,width] of [['zh',390],['en',1000]]){
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<400});
  await page.route('**/*',async route=>{
   const req=route.request();assert.equal(new URL(req.url()).origin,origin);
   const res=await app.fetch(new Request(req.url(),{headers:await req.allHeaders()}),{},{});
   await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(origin+'/monastery/earth?lang='+lang+'&view=text&q=DG-32&content=guide');
  await page.locator('#DG-32 [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  for(const id of ['UNESCO-WHC-666','UNESCO-WHC-666-maps','lumbini-trust-map','lumbini-trust-plan'])assert.equal(await page.locator('#source-'+id+' a').count(),1);
  for(const place of ['sacred','monastic']){
   await page.locator('a[href="#lumbini-'+place+'"]').first().click();
   const before=page.url();
   await page.locator('[data-lumbini-read="'+place+'"]').click();
   assert.equal(await page.locator('blockquote[lang="pi"]').innerText(),lumbiniLine);
   assert.match(await page.locator('a[href*="github.com/suttacentral"]').getAttribute('href'),/c336b29972190d39ebbf758c6044b260b6b7d2dc/);
   assert.equal(new URL(page.url()).hash,'#lumbini-reading');
   const other=lang==='zh'?'en':'zh';
   const selector=l=>'a[href*="lang='+l+'"][href*="reading=nalaka"]';
   await page.locator(selector(other)).first().click();
   assert.equal(new URL(page.url()).searchParams.get('lang'),other);
   assert.equal(await page.locator('blockquote').innerText(),lumbiniLine);
   await page.locator(selector(lang)).first().click();
   if(place==='monastic')await page.screenshot({path:join(output,lang+'-verse.png')});
   await page.locator('[data-lumbini-return]').click();assert.equal(page.url(),before);
   visits.push({lang,width,place,returned:before,segment:'snp3.11:5.3',languageSwitch:true});
  }
  await page.locator('#lumbini-guide a[href="#site-title"]').click();
  await page.locator('a[href^="/monastery/earth?"][href$="#DG-32"]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('content'),'guide');assert.equal(new URL(page.url()).hash,'#DG-32');await page.close();
 }
 for(const query of ['reading=unknown','reading=nalaka-lumbini&reading=nalaka-monastic']){
  const res=await app.fetch(new Request(origin+'/monastery/earth/sites/DG-32?'+query),{},{});assert.doesNotMatch(await res.text(),/<blockquote lang="pi">/);
 }
 await writeFile(join(output,'browser.json'),JSON.stringify({site:'DG-32',edition:'SuttaCentral Bilara published',hash,visits,unknownAndDuplicateRejected:true},null,2)+'\n');
}finally{await browser.close();}
