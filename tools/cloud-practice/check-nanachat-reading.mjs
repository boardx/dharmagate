import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const cases=[];
try {
  for(const [lang,width,javaScriptEnabled] of [['zh',390,false],['en',900,true]]) {
    const context=await browser.newContext({viewport:{width,height:760},javaScriptEnabled});
    await context.route('**/*',async route=>{
      const req=route.request();
      assert.equal(new URL(req.url()).origin,'https://example.test');
      const result=await app.fetch(new Request(req.url(),{headers:{'accept-encoding':'identity'}}));
      await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
    });
    const page=await context.newPage();
    await page.goto('https://example.test/monastery/earth?q=DG-39&content=guide&lang='+lang);
    await page.locator('#DG-39 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-39');
    const guide=page.locator('[aria-labelledby=nanachat-guide]');
    for(const stop of ['nanachat-morning','nanachat-practice']) {
      await guide.locator('nav a[href="#'+stop+'"]').click();
      assert.equal(new URL(page.url()).hash,'#'+stop);
    }
    assert.equal(await page.locator('#source-nanachat-monastery a').getAttribute('href'),'https://www.watpahnanachat.org/');
    const map=page.locator('#source-nanachat-map a');
    assert.equal(await map.getAttribute('href'),'https://mapcarta.com/28985922');
    assert.match(await page.locator('main').innerText(),/15.16518, 104.77612/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['nanachat-monastery','nanachat-visit'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-nanachat-read]').click();
    await page.locator('#nanachat-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/caṅkamādhigato samādhi/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'walking-meditation');
    assert.equal(switched.hash,'#nanachat-reading');
    await page.locator('[data-nanachat-return]').click();
    assert.equal(new URL(page.url()).hash,'#nanachat-practice');
    await page.locator('nav a[href*="#DG-39"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-39');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-39');
    cases.push({lang,width,javaScriptEnabled,position:[15.16518,104.77612],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
