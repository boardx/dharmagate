import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {localCanonFixture} from './local-canon-fixture.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';

const [xml,output]=process.argv.slice(2);
if(!xml||!output)throw Error('Usage: node check-koyasan-reading.mjs T08n0251.xml OUTPUT');
const fixture=await localCanonFixture(xml),reader=localCanonLibrary(fixture);
const site=createMonasteryEntry({async fetch(req){return await reader.fetch(req)||new Response(null,{status:404});}},{enabled:true});
const origin='https://dharmagate.us',departures=[];
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
await mkdir(output,{recursive:true});
try{
  for(const [lang,width] of [['zh',1000],['en',390]]){
    const ctx=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce'});
    await ctx.route('**/*',async route=>{
      const request=route.request();
      if(new URL(request.url()).origin!==origin){departures.push(request.url());await route.abort();return;}
      const response=await site.fetch(new Request(request.url(),{headers:await request.allHeaders()}),{},{});
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(18000);
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-52&walk=available');
    await page.locator('#DG-52 [data-site-primary]').click();
    await page.locator('#campus-start').click();
    const canvas=page.locator('#campus-canvas');
    await canvas.waitFor({state:'visible'});await canvas.focus();
    const pose=()=>canvas.evaluate(c=>['x','z','yaw','pitch'].map(k=>Number(c.dataset[k])));
    const entry=await pose();
    await page.keyboard.down('w');
    try{
      for(const stop of ['visit-0','visit-1'])
        await page.waitForFunction(id=>document.getElementById('campus-canvas').dataset.stop===id,stop,{timeout:90000});
    }finally{await page.keyboard.up('w');}
    await page.locator('#visit-pause').click();
    const before=await pose();
    await page.locator('#visit-note').click();
    await page.locator('[data-koyasan-reading]').waitFor();
    const stopPage=page.url(),tabPromise=ctx.waitForEvent('page');
    await page.locator('[data-koyasan-reading] a[target="_blank"]').click();
    const tab=await tabPromise,line=fixture.doc.lines.find(l=>l.locator==='0848c06');
    await tab.waitForFunction(id=>document.activeElement.id===id,line.id);
    assert.ok((await tab.locator('[id="'+line.id+'"]').innerText()).includes(line.text));
    await tab.screenshot({path:join(output,lang+'-reader.png')});
    await tab.close();await page.bringToFront();
    assert.equal(page.url(),stopPage);
    await page.locator('[data-previous-walk]').click();
    await canvas.waitFor({state:'visible'});assert.deepEqual(await pose(),before);
    await page.locator('#campus-close').click();await canvas.waitFor({state:'hidden'});
    await writeFile(join(output,lang+'.json'),JSON.stringify({lang,width,site:'DG-52',entry,before,resumed:before,
      stopPage,reader:{unit:fixture.id,line:line.id,source:fixture.edition.sourceSha256},closed:true},null,2));
    await ctx.close();
  }
  assert.deepEqual(departures,[]);
}finally{await browser.close();}
