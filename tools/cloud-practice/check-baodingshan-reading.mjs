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
    await page.goto('https://example.test/monastery/earth?q=DG-18&content=guide&lang='+lang);
    await page.locator('#DG-18 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-18');
    const guide=page.locator('[aria-labelledby=dazu-guide]');
    await guide.locator('nav a[href="#dazu-niche-11"]').click();
    assert.equal(new URL(page.url()).hash,'#dazu-niche-11');
    await guide.locator('section a[href="#dazu-niche-15"]').click();
    assert.equal(new URL(page.url()).hash,'#dazu-niche-15');
    assert.equal(await page.locator('#source-UNESCO-WHC-912-maps').count(),1);
    const pano=page.locator('[data-dazu-panorama]');
    assert.equal(await pano.getAttribute('href'),'https://www.dzskyjy.cn/web/column/col5008981.html');
    assert.equal(await pano.getAttribute('target'),'_blank');
    await page.locator('[data-dazu-read]').click();
    await page.locator('#dazu-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/乳餔長養/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'parental-kindness');
    assert.equal(switched.hash,'#dazu-reading');
    await page.locator('[data-dazu-return]').click();
    assert.equal(new URL(page.url()).hash,'#dazu-niche-15');
    await page.locator('nav a[href*="#DG-18"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-18');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-18');
    cases.push({lang,width,javaScriptEnabled,stops:[11,15],returnStop:15,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
