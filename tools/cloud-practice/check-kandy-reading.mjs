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
    await page.goto('https://example.test/monastery/earth?q=DG-36&content=guide&lang='+lang);
    await page.locator('#DG-36 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-36');
    const guide=page.locator('[aria-labelledby=kandy-guide]');
    for(const stop of ['kandy-octagon','kandy-relic']) {
      await guide.locator('nav a[href="#'+stop+'"]').click();
      assert.equal(new URL(page.url()).hash,'#'+stop);
    }
    assert.equal(await page.locator('#source-kandy-city a').getAttribute('href'),'https://whc.unesco.org/en/list/450/');
    const map=page.locator('#source-kandy-map a');
    assert.equal(await map.getAttribute('href'),'https://mapcarta.com/W191377765');
    assert.match(await page.locator('main').innerText(),/7.29362, 80.64135/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['kandy-octagon','kandy-visitors'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-kandy-read]').click();
    await page.locator('#kandy-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/tathāgatassa thūpo/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'memorial-stupa');
    assert.equal(switched.hash,'#kandy-reading');
    await page.locator('[data-kandy-return]').click();
    assert.equal(new URL(page.url()).hash,'#kandy-relic');
    await page.locator('nav a[href*="#DG-36"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-36');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-36');
    cases.push({lang,width,javaScriptEnabled,position:[7.29362,80.64135],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
