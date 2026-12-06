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
    await page.goto('https://example.test/monastery/earth?q=DG-29&content=guide&lang='+lang);
    await page.locator('#DG-29 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-29');
    const guide=page.locator('[aria-labelledby=jetavana-guide]');
    await guide.locator('nav a[href="#jetavana-tank"]').click();
    assert.equal(new URL(page.url()).hash,'#jetavana-tank');
    await guide.locator('section a[href="#jetavana-shrines"]').click();
    assert.equal(new URL(page.url()).hash,'#jetavana-shrines');
    const outline=await page.locator('[data-jetavana-enclosure]').boundingBox();
    assert.ok(Math.abs(outline.width/outline.height-34.5/26.7)<0.01);
    assert.match(await page.locator('#jetavana-plan-caption').innerText(),/34.50.+26.70/);
    const map=page.locator('#source-jetavana-map a');
    assert.equal(await map.getAttribute('href'),'https://mapcarta.com/W215248873');
    assert.match(await page.locator('main').innerText(),/27.50855, 82.03904/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['jetavana-asi','jetavana-archaeology'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-jetavana-read]').click();
    await page.locator('#jetavana-reading').waitFor();
    assert.match(await page.locator('blockquote').innerText(),/舍衛國祇樹給孤獨園/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'jetas-grove');
    assert.equal(switched.hash,'#jetavana-reading');
    await page.locator('[data-jetavana-return]').click();
    assert.equal(new URL(page.url()).hash,'#jetavana-shrines');
    await page.locator('nav a[href*="#DG-29"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-29');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-29');
    cases.push({lang,width,javaScriptEnabled,enclosurePixels:[outline.width,outline.height],position:[27.50855,82.03904],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
