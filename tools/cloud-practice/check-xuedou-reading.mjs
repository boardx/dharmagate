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
    await page.goto('https://example.test/monastery/earth?q=DG-16&content=guide&lang='+lang);
    await page.locator('#DG-16 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-16');
    const guide=page.locator('[aria-labelledby=xuedou-guide]');
    assert.equal(await guide.locator('li').count(),2);
    const map=page.locator('#source-xuedou-map a');
    assert.equal(await map.getAttribute('href'),'https://mapcarta.com/W973905665');
    assert.match(await page.locator('main').innerText(),/29.68738, 121.21745/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['xuedou-temple','xuedou-hillside'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-xuedou-read]').click();
    await page.locator('#xuedou-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/稱彌勒名/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'maitreya-image');
    assert.equal(switched.hash,'#xuedou-reading');
    await page.locator('[data-xuedou-return]').click();
    assert.equal(new URL(page.url()).hash,'#xuedou-guide');
    await page.locator('nav a[href*="#DG-16"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-16');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-16');
    cases.push({lang,width,javaScriptEnabled,position:[29.68738,121.21745],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
