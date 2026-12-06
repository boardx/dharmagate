import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {localCanonFixture} from './local-canon-fixture.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';

const [xml,output]=process.argv.slice(2);
if(!xml||!output)throw Error('Usage: node check-plum-reading.mjs T08n0251.xml OUTPUT');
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
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-61&walk=available');
    await page.locator('#DG-61 [data-site-primary]').click();
    const map=page.locator('#hamlet-map');
    assert.match(await map.innerText(),lang==='en'?/two stops at Lower Hamlet/:/下村，含田边与林边两个停点/);
    for(const hamlet of ['upper','new']){
      const url='https://plumvillage.org/practice-centre/plum-village-monastery/'+hamlet+'-hamlet';
      assert.ok(await map.locator('a[href="'+url+'"]').count()>=1);
    }
    await map.locator('[data-enter-lower]').click();assert.equal(new URL(page.url()).hash,'#lower-hamlet-walk');
    await page.locator('#campus-start').click();
    const canvas=page.locator('#campus-canvas');
    await canvas.waitFor({state:'visible'});await canvas.focus();
    const pose=()=>canvas.evaluate(c=>['x','z','yaw','pitch'].map(k=>Number(c.dataset[k])));
    const entry=await pose();
    const stops=[];
    for(const [index,locator] of ['0848c07','0848c15'].entries()){
      // Guided mode uses the regular visitor controls to reach each named stop.
      await page.locator('#visit-next').click();
      await page.waitForFunction(id=>document.getElementById('campus-canvas').dataset.stop===id,'visit-'+index);
      const before=await pose();
      const textRoute=lang==='en';
      await page.locator(textRoute?'#route-text-link':'#visit-note').click();
      const note=page.locator('[data-lower-reading]'),stopPage=page.url();
      await note.waitFor();
      assert.equal(new URL(stopPage).searchParams.get('stop'),String(index+1));
      const institutional=await note.locator('a[rel="noreferrer"]').getAttribute('href');
      assert.equal(institutional,index?'https://plumvillage.org/retreats/visiting-us':'https://plumvillage.org/practice-centre/plum-village-monastery/lower-hamlet');
      const tabPromise=ctx.waitForEvent('page');
      await note.locator('a[target="_blank"]').click();
      const tab=await tabPromise,line=fixture.doc.lines.find(l=>l.locator===locator);
      await tab.waitForFunction(id=>document.activeElement.id===id,line.id);
      assert.ok((await tab.locator('[id="'+line.id+'"]').innerText()).includes(line.text));
      await tab.screenshot({path:join(output,lang+'-'+locator+'.png')});
      await tab.close();await page.bringToFront();assert.equal(page.url(),stopPage);
      await page.locator(textRoute?'[data-return-stop]':'[data-previous-walk]').click();
      await canvas.waitFor({state:'visible'});
      const resumed=await pose();assert.deepEqual(resumed,before);
      stops.push({index:index+1,stopPage,before,resumed,line:line.id,institutional});
    }
    await page.locator('#campus-close').click();await canvas.waitFor({state:'hidden'});
    await page.locator('a[href^="/monastery/earth?"]').first().click();
    assert.equal(new URL(page.url()).pathname,'/monastery/earth');
    await writeFile(join(output,lang+'.json'),JSON.stringify({lang,width,site:'DG-61',entry,stops,
      source:fixture.edition.sourceSha256,closed:true,returnedToDirectory:true},null,2));
    await ctx.close();
  }
  assert.deepEqual(departures,[]);
}finally{await browser.close();}
