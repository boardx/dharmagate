// Exercise the directory, three source-linked observations and the exact passage return.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-hiei-reading.mjs T09n0262.xml OUTPUT');
const raw=await readFile(source),digest=createHash('sha256').update(raw).digest('hex');
assert.equal(digest,'c8975bef9da3bbe0faec9d47ab3f2efb8147fb530d5c17f130045a336c5df017');
const line=raw.toString('utf8').match(/<lb n="0050c19" ed="T"\/>([^<]+)/)[1];
const sentence=line.split('『')[1].split('。')[0]+'。';
assert.ok(sentence.length>=10);
const pin=sites.find(site=>site.id==='DG-56').position;
assert.equal(pin.latitude,35+4/60+14.46/3600);
assert.equal(pin.longitude,135+50/60+29.02/3600);
assert.equal(pin.sourceId,'UNESCO-WHC-688-maps');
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
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-56&content=guide&region=asia');
    const row=page.locator('#DG-56');assert.equal(await row.count(),1);
    await activate(row.locator('[data-directory-text]'));
    await page.locator('#hiei-guide').waitFor();
    assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
    assert.equal(await page.locator('#campus-start').count(),0);
    const stops=['todo','saito','yokawa'];
    for(const stop of stops){
      await activate(page.locator('#hiei-guide ol a[href="#hiei-'+stop+'"]'));
      await page.waitForURL(url=>url.hash==='#hiei-'+stop);
      const cite=page.locator('#hiei-'+stop+' + p a');
      await activate(cite);
      await page.waitForURL(url=>url.hash.startsWith('#source-'));
      assert.equal(await page.locator(new URL(page.url()).hash).count(),1);
    }
    await page.locator('#hiei-guide').screenshot({path:join(out,lang+'-guide.png')});
    await activate(page.locator('[data-hiei-read]'));
    await page.locator('#hiei-reading').waitFor();
    assert.equal(await page.locator('blockquote[lang=zh-Hant]').innerText(),sentence);
    await page.screenshot({path:join(out,lang+'-reading.png')});
    await activate(page.locator('[data-directory-language]'));
    await page.waitForURL(url=>url.searchParams.get('lang')===(lang==='en'?'zh':'en'));
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'never-despising');
    assert.equal(switched.hash,'#hiei-reading');
    await activate(page.locator('[data-hiei-return]'));
    await page.locator('#hiei-yokawa').waitFor();
    assert.equal(new URL(page.url()).hash,'#hiei-yokawa');
    await activate(page.locator('nav a[href*="#DG-56"]'));
    await page.waitForURL(url=>url.hash==='#DG-56');
    const returned=new URL(page.url());
    assert.equal(returned.hash,'#DG-56');
    for(const [key,value] of [['q','DG-56'],['content','guide'],['region','asia']])assert.equal(returned.searchParams.get(key),value);
    cases.push({lang,touch,javaScriptEnabled:!touch,stops,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await ctx.close();
  }
}finally{await browser.close();}
await writeFile(join(out,'result.json'),JSON.stringify({cases,pin,reference:'T09n0262 0050c19',digest,scope:'Enryaku-ji component 688-005. Tōdō, Saitō, Yokawa textual observations.'},null,2)+'\n');
console.log('Enryaku-ji point, three district sources, pinned CBETA line, bilingual keyboard and no-script touch returns verified.');
