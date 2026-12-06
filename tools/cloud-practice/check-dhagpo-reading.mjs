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
    await page.goto('https://example.test/monastery/earth?q=DG-62&content=guide&lang='+lang);
    await page.locator('#DG-62 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-62');
    const guide=page.locator('[aria-labelledby=dhagpo-guide]');
    for(const stop of ['dhagpo-institute','dhagpo-garden']) {
      await guide.locator('nav a[href="#'+stop+'"]').click();
      assert.equal(new URL(page.url()).hash,'#'+stop);
    }
    assert.equal(await page.locator('#source-dhagpo-visit a').getAttribute('href'),'https://dhagpo.org/en/come-visit/');
    const map=page.locator('#source-dhagpo-contact a');
    assert.equal(await map.getAttribute('href'),'https://dhagpo.org/en/contact/');
    assert.match(await page.locator('main').innerText(),new RegExp((44.999555).toFixed(5)+', '+(1.061211).toFixed(5)));
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['dhagpo-visit','dhagpo-garden'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-dhagpo-read]').click();
    await page.locator('#dhagpo-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/名曰極樂/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'sukhavati-garden');
    assert.equal(switched.hash,'#dhagpo-reading');
    await page.locator('[data-dhagpo-return]').click();
    assert.equal(new URL(page.url()).hash,'#dhagpo-garden');
    await page.locator('nav a[href*="#DG-62"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-62');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-62');
    cases.push({lang,width,javaScriptEnabled,position:[44.999555,1.061211],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
