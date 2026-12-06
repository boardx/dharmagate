// Exercise the directory, three source-linked observations and the exact passage return.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-borobudur-reading.mjs T10n0279.xml OUTPUT');
const raw=await readFile(source),digest=createHash('sha256').update(raw).digest('hex');
assert.equal(digest,'9d3de2c63a3eca5665352d12fb3a291e99a898cf470e1c0c71491731aa998d07');
const line=raw.toString('utf8').match(/<lb n="0334a21" ed="T"\/>([^<]+)/)[1];
const sentence=line.slice(0,line.lastIndexOf('？')+1);
assert.ok(sentence.length>10);
const pin=sites.find(site=>site.id==='DG-49').position;
assert.equal(pin.latitude,-(7+36/60+28.001/3600));
assert.equal(pin.longitude,110+12/60+13.9/3600);
assert.equal(pin.sourceId,'UNESCO-WHC-592-maps');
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
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-49&content=guide&region=asia');
    const row=page.locator('#DG-49');assert.equal(await row.count(),1);
    await activate(row.locator('[data-directory-text]'));
    await page.locator('#boro-guide').waitFor();
    assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
    assert.equal(await page.locator('#campus-start').count(),0);
    await activate(page.locator('#boro-guide summary'));
    assert.ok(await page.locator('#boro-guide details').evaluate(d=>d.open));
    const stops=['compound','gallery','platform'];
    for(const stop of stops){
      await activate(page.locator('#boro-guide ol a[href="#boro-'+stop+'"]'));
      await page.waitForURL(url=>url.hash==='#boro-'+stop);
      const cite=page.locator('#boro-'+stop+' + p a');
      await activate(cite);
      await page.waitForURL(url=>url.hash.startsWith('#source-'));
      assert.equal(await page.locator(new URL(page.url()).hash).count(),1);
    }
    await page.locator('#boro-guide').screenshot({path:join(out,lang+'-guide.png')});
    await activate(page.locator('[data-boro-read]'));
    await page.locator('#boro-reading').waitFor();
    assert.equal(await page.locator('blockquote[lang=zh-Hant]').innerText(),sentence);
    await page.screenshot({path:join(out,lang+'-reading.png')});
    await activate(page.locator('[data-directory-language]'));
    await page.waitForURL(url=>url.searchParams.get('lang')===(lang==='en'?'zh':'en'));
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'sudhana-question');
    assert.equal(switched.hash,'#boro-reading');
    await activate(page.locator('[data-boro-return]'));
    await page.locator('#boro-gallery').waitFor();
    assert.equal(new URL(page.url()).hash,'#boro-gallery');
    await activate(page.locator('nav a[href*="#DG-49"]'));
    await page.waitForURL(url=>url.hash==='#DG-49');
    const returned=new URL(page.url());
    assert.equal(returned.hash,'#DG-49');
    for(const [key,value] of [['q','DG-49'],['content','guide'],['region','asia']])assert.equal(returned.searchParams.get(key),value);
    cases.push({lang,touch,javaScriptEnabled:!touch,stops,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await ctx.close();
  }
}finally{await browser.close();}
await writeFile(join(out,'result.json'),JSON.stringify({cases,pin,reference:'T10n0279 0334a21',digest,scope:'592-001 Borobudur main temple. Original terrace diagram and three observations.'},null,2)+'\n');
console.log('Main monument coordinate, original terrace diagram, three observations, pinned CBETA line, bilingual keyboard and no-script touch returns verified.');
