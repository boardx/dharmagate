import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {writeFile} from 'node:fs/promises';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';
import {siteCartography} from '../../apps/web/src/earth/cartographic-routes.mjs';

const cases=[],all=sites.flatMap(s=>siteCartography(s.id).registeredRoutes);
assert.equal(new Set(all.map(r=>r.id)).size,all.length);
for(const {id} of sites)assert.equal(siteCartography(id).inventoryDenominator,null);
assert.deepEqual(siteCartography('__proto__').registeredRoutes,[]);
const host=spawn(process.execPath,['tools/cloud-practice/preview.mjs'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
const first=await once(createInterface({input:host.stdout}),'line');
const origin=new URL(JSON.parse(first[0]).preview).origin;
const {chromium}=createRequire(import.meta.url)('playwright');
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  for (const [lang,touch] of [['zh',true],['en',false]]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,javaScriptEnabled:false,viewport:{width:touch?390:1000,height:800}});
    const activate=async loc=>{
      const target=await loc.evaluate(el=>el.tagName==='A'?el.href:null);
      if(target)await Promise.all([page.waitForURL(target),touch?loc.tap():loc.press('Enter')]);
      else if(touch)await loc.tap();
      else await loc.press('Enter');
    };
    for(const id of ['DG-22','DG-28','DG-56','DG-03']){
      await page.goto(origin+'/monastery/earth?lang='+lang+'&view=text&q='+id);
      const archive=page.locator('#'+id+' a').filter({hasText:lang==='zh'?'地点档案':'Site archive'}).first();
      if(await archive.count())await activate(archive);
      else await activate(page.locator('#'+id+' [data-site-primary]'));
      // A walk can be the card's primary action; use its regular archive navigation.
      if(!await page.locator('#route-sources').count())await activate(page.locator('a[href*="/sites/'+id+'?"]').filter({hasText:lang==='zh'?'档案':'archive'}).first());
      const panel=page.locator('#route-sources');
      await activate(panel.locator('summary'));
      const records=siteCartography(id).registeredRoutes;
      assert.equal(await panel.locator('[data-route-record]').count(),records.length);
      for(const r of records){
        const row=panel.locator('[data-route-record="'+r.id+'"]');
        assert.equal(await row.locator('a').first().getAttribute('href'),r.source);
        if(r.track)assert.equal(await row.locator('a').last().getAttribute('href'),r.track);
      }
      assert.equal(await panel.locator('a[href$=".gpx"]').count(),id==='DG-22'?3:0);
      await activate(panel.locator('a[href="#site-title"]'));
      assert.equal(new URL(page.url()).hash,'#site-title');
      assert.equal(new URL(page.url()).searchParams.get('q'),id);
      cases.push({id,lang,touch,javaScript:false,rows:records.map(r=>r.id),returned:await page.locator('#site-title').getAttribute('data-site-id')});
    }
    await page.close();
  }
  const result={browser:browser.version(),sites:sites.length,registeredRouteReferences:all.length,cases};
  if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}finally{await browser?.close();host.kill();}
