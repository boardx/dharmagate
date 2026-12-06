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
    await page.goto('https://example.test/monastery/earth?q=DG-67&content=guide&lang='+lang);
    await page.locator('#DG-67 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-67');
    const guide=page.locator('[aria-labelledby=oseling-guide]');
    for(const stop of ['oseling-wheel','oseling-stupa','oseling-medicine','oseling-tara']) {
      await guide.locator('nav a[href="#'+stop+'"]').click();
      assert.equal(new URL(page.url()).hash,'#'+stop);
    }
    assert.equal(await page.locator('#source-oseling-centre a').getAttribute('href'),'https://oseling.com/el-centro/');
    const map=page.locator('#source-oseling-map a');
    assert.equal(await map.getAttribute('href'),'https://mapcarta.com/es/N1430406596');
    assert.match(await page.locator('main').innerText(),/36.93902, -3.38562/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['oseling-centre','oseling-visit'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-oseling-read]').click();
    await page.locator('#oseling-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/自身光明/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'medicine-buddha-vow');
    assert.equal(switched.hash,'#oseling-reading');
    await page.locator('[data-oseling-return]').click();
    assert.equal(new URL(page.url()).hash,'#oseling-medicine');
    await page.locator('nav a[href*="#DG-67"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-67');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-67');
    cases.push({lang,width,javaScriptEnabled,position:[36.93902,-3.38562],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
