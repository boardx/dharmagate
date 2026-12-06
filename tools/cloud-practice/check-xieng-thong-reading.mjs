// Exercise the directory, three source-linked observations and the exact passage return.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-xieng-thong-reading.mjs sn56.11_root-pli-ms.json OUTPUT');
const raw=await readFile(source),digest=createHash('sha256').update(raw).digest('hex');
assert.equal(digest,'c733b9ad6007f88b95bedd8904599f76d9b7fa999be2d56b9cd87c5acb4550d7');
const pali=['sn56.11:3.2','sn56.11:3.3'].map(key=>JSON.parse(raw)[key].trim());
const pin=sites.find(site=>site.id==='DG-45').position;
assert.equal(pin.latitude,19+53/60+20.004/3600);
assert.equal(pin.longitude,102+7/60+59.988/3600);
assert.equal(pin.sourceId,'UNESCO-WHC-479');
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});
const cases=[],origin='https://local.invalid';
try{
  for(const [lang,touch] of [['en',false],['zh',true]]){
    const ctx=await browser.newContext({viewport:{width:touch?390:970,height:820},hasTouch:touch,javaScriptEnabled:!touch});
    await ctx.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const r=await app.fetch(new Request(req.url(),{headers:{'accept-encoding':'identity'}}));
      await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});
    });
    const page=await ctx.newPage(),activate=async loc=>{if(touch)await loc.tap();else{await loc.focus();await loc.press('Enter');}};
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-45&content=guide&region=asia');
    const row=page.locator('#DG-45');assert.equal(await row.count(),1);
    await activate(row.locator('[data-directory-text]'));
    await page.locator('#xieng-guide').waitFor();
    assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
    assert.equal(await page.locator('#campus-start').count(),0);
    const stops=['peninsula','sim','chapel'];
    for(const stop of stops){
      await activate(page.locator('#xieng-guide ol a[href="#xieng-'+stop+'"]'));
      await page.waitForURL(url=>url.hash==='#xieng-'+stop);
      const cite=page.locator('#xieng-'+stop+' + p a');
      await activate(cite);
      await page.waitForURL(url=>url.hash.startsWith('#source-'));
      assert.equal(await page.locator(new URL(page.url()).hash).count(),1);
    }
    await page.locator('#xieng-guide').screenshot({path:join(out,lang+'-guide.png')});
    await activate(page.locator('[data-xieng-read]'));
    await page.locator('#xieng-reading').waitFor();
    assert.deepEqual(await page.locator('blockquote[lang=pi] p').allTextContents(),pali);
    await page.screenshot({path:join(out,lang+'-reading.png')});
    await activate(page.locator('[data-directory-language]'));
    await page.waitForURL(url=>url.searchParams.get('lang')===(lang==='en'?'zh':'en'));
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'eightfold-path');
    assert.equal(switched.hash,'#xieng-reading');
    await activate(page.locator('[data-xieng-return]'));
    await page.locator('#xieng-sim').waitFor();
    assert.equal(new URL(page.url()).hash,'#xieng-sim');
    await activate(page.locator('nav a[href*="#DG-45"]'));
    await page.waitForURL(url=>url.hash==='#DG-45');
    const returned=new URL(page.url());
    assert.equal(returned.hash,'#DG-45');
    for(const [key,value] of [['q','DG-45'],['content','guide'],['region','asia']])assert.equal(returned.searchParams.get(key),value);
    cases.push({lang,touch,javaScriptEnabled:!touch,stops,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await ctx.close();
  }
}finally{await browser.close();}
await writeFile(join(out,'result.json'),JSON.stringify({cases,pin,reference:'SN 56.11:3.2–3.3',digest,scope:'UNESCO old town reference point. Three local text observations.'},null,2)+'\n');
console.log('Town reference point, three temple observations, fixed Pali, bilingual keyboard and no-script touch returns verified.');
