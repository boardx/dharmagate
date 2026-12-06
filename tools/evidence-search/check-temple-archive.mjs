import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {localCanonFixture} from './local-canon-fixture.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';

export async function checkTempleArchive(xml,out,{site,slug,coordinate,mapURL,stops:expected}){
if(!xml||!out)throw Error('Supply the pinned T08n0251.xml and an output directory.');
const fixture=await localCanonFixture(xml),reader=localCanonLibrary(fixture),origin='https://dharmagate.us';
const app=createMonasteryEntry({async fetch(r){return await reader.fetch(r)||new Response(null,{status:404});}},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});const runs=[];
try{
 for(const [lang,width] of [['zh',390],['en',1100]]){
  const ctx=await browser.newContext({viewport:{width,height:820},hasTouch:width<400});
  await ctx.route('**/*',async route=>{
    const r=route.request();assert.equal(new URL(r.url()).origin,origin);
    const response=await app.fetch(new Request(r.url(),{headers:await r.allHeaders()}),{},{});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  const page=await ctx.newPage();
  await page.goto(origin+'/monastery/earth?lang='+lang+'&view=text&content=guide&q='+site);
  await page.locator('#'+site+' [data-site-primary]').click();
  assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
  assert.equal(await page.locator('#campus-start').count(),0);
  assert.equal(await page.locator('#source-'+slug+'-osm a').getAttribute('href'),mapURL);
  assert.ok((await page.locator('main').innerText()).includes(coordinate));
  const stops=[];
  for(const [key,locator,sourceHost] of expected){
    await page.locator('[data-'+slug+'-stop="'+key+'"]').click();
    const before=page.url(),section=page.locator('#'+slug+'-'+key);
    const anchor=await section.locator('a[href^="#source-"]').getAttribute('href');
    const published=await page.locator(anchor+' a').getAttribute('href');assert.equal(new URL(published).hostname,sourceHost);
    const pending=ctx.waitForEvent('page');await section.locator('a[target="_blank"]').click();const book=await pending;
    const line=fixture.doc.lines.find(l=>l.locator===locator);
    await book.waitForFunction(id=>document.activeElement?.id===id,line.id);
    assert.ok((await book.locator('[id="'+line.id+'"]').innerText()).includes(line.text));
    await book.close();await page.bringToFront();assert.equal(page.url(),before);
    stops.push({key,locator:line.id,source:published,return:before});
  }
  await page.locator('#'+slug+'-'+expected.at(-1)[0]).scrollIntoViewIfNeeded();await page.screenshot({path:join(out,lang+'-'+expected.at(-1)[0]+'.png')});
  await page.locator('#'+slug+'-'+expected.at(-1)[0]+' a[href="#site-title"]').click();assert.equal(new URL(page.url()).hash,'#site-title');
  await page.locator('a[href^="/monastery/earth?"][href$="#'+site+'"]').first().click();
  const url=new URL(page.url());assert.equal(url.pathname,'/monastery/earth');assert.equal(url.searchParams.get('q'),site);assert.equal(url.hash,'#'+site);
  runs.push({lang,width,stops,exit:page.url()});await ctx.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({scope:'local archive and noncommercial canon fixture',source:fixture.edition.sourceSha256,runs},null,2)+'\n');
}finally{await browser.close();}
}
