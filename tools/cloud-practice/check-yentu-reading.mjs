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
    await page.goto('https://example.test/monastery/earth?q=DG-48&content=guide&lang='+lang);
    await page.locator('#DG-48 a[data-site-primary]').click();
    assert.equal(await page.locator('#site-title').getAttribute('data-site-id'),'DG-48');
    const guide=page.locator('[aria-labelledby=yentu-guide]');
    for(const stop of ['yentu-lan','yentu-hoa']) {
      await guide.locator('nav a[href="#'+stop+'"]').click();
      assert.equal(new URL(page.url()).hash,'#'+stop);
    }
    assert.equal(await page.locator('#source-yentu-heritage a').getAttribute('href'),'https://whc.unesco.org/en/list/1732/');
    const map=page.locator('#source-yentu-components a');
    assert.equal(await map.getAttribute('href'),'https://whc.unesco.org/en/list/1732/maps/');
    assert.match(await page.locator('main').innerText(),/21.15312, 106.71547/);
    assert.equal(await page.locator('[data-marker-kind="point"]').count(),1);
    for(const id of ['yentu-verse','yentu-components'])assert.equal(await page.locator('#source-'+id).count(),1);
    await page.locator('[data-yentu-read]').click();
    await page.locator('#yentu-reading').waitFor();
    assert.match(await page.locator('blockquote').first().innerText(),/家中有寶/);
    assert.match(await page.locator('blockquote').last().innerText(),/應生無所住心/);
    await page.locator('[data-directory-language]').click();
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'bamboo-forest-verse');
    assert.equal(switched.hash,'#yentu-reading');
    await page.locator('[data-yentu-return]').click();
    assert.equal(new URL(page.url()).hash,'#yentu-hoa');
    await page.locator('nav a[href*="#DG-48"]').click();
    const returned=new URL(page.url());
    assert.equal(returned.pathname,'/monastery/earth');
    assert.equal(returned.hash,'#DG-48');
    assert.equal(returned.searchParams.get('content'),'guide');
    assert.equal(returned.searchParams.get('q'),'DG-48');
    cases.push({lang,width,javaScriptEnabled,position:[21.15312,106.71547],reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await context.close();
  }
} finally {await browser.close();}
await writeFile(process.argv[2],JSON.stringify({scope:'local Chromium and local application entry',cases},null,2)+'\n');
