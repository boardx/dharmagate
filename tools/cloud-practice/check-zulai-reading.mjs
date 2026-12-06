// Exercise the directory, three source-linked observations and the exact passage return.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-zulai-reading.mjs T14n0450.xml OUTPUT');
const raw=await readFile(source),digest=createHash('sha256').update(raw).digest('hex');
assert.equal(digest,'e0a3b12e463d735c3bc12351df4589538d58d4744ff87648e0adc34c0ec4bacb');
const xml=raw.toString('utf8');
const sentence=xml.split('xml:id="pT14p0405a1501">「')[1].split('</p>')[0].replace(/<[^>]+>|\s/g,'');
assert.ok(sentence.endsWith('莫令眾生有所乏少。'));
const pin=sites.find(site=>site.id==='DG-75').position;
assert.equal(pin.latitude,-23.5856617);
assert.equal(pin.longitude,-46.8824662);
assert.equal(pin.sourceId,'zulai-map');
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
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-75&content=guide&region=south-america');
    const row=page.locator('#DG-75');assert.equal(await row.count(),1);
    await activate(row.locator('[data-directory-text]'));
    await page.locator('#zulai-visit').waitFor();
    assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
    assert.equal(await page.locator('#campus-start').count(),0);
    const stops=['arrival','hall','museum'];
    for(const stop of stops){
      await activate(page.locator('#zulai-visit ol a[href="#zulai-'+stop+'"]'));
      await page.waitForURL(url=>url.hash==='#zulai-'+stop);
      const cite=page.locator('#zulai-'+stop+' + p a');
      await activate(cite);
      await page.waitForURL(url=>url.hash.startsWith('#source-'));
      assert.equal(await page.locator(new URL(page.url()).hash).count(),1);
    }
    await page.locator('#zulai-visit').screenshot({path:join(out,lang+'-guide.png')});
    await activate(page.locator('[data-zulai-read]'));
    await page.locator('#zulai-reading').waitFor();
    assert.equal(await page.locator('blockquote[lang=zh-Hant]').innerText(),sentence);
    await page.screenshot({path:join(out,lang+'-reading.png')});
    await activate(page.locator('[data-directory-language]'));
    await page.waitForURL(url=>url.searchParams.get('lang')===(lang==='en'?'zh':'en'));
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'medicine-buddha-vow');
    assert.equal(switched.hash,'#zulai-reading');
    await activate(page.locator('[data-zulai-return]'));
    await page.locator('#zulai-hall').waitFor();
    assert.equal(new URL(page.url()).hash,'#zulai-hall');
    await activate(page.locator('nav a[href*="#DG-75"]'));
    await page.waitForURL(url=>url.hash==='#DG-75');
    const returned=new URL(page.url());
    assert.equal(returned.hash,'#DG-75');
    for(const [key,value] of [['q','DG-75'],['content','guide'],['region','south-america']])assert.equal(returned.searchParams.get(key),value);
    cases.push({lang,touch,javaScriptEnabled:!touch,stops,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await ctx.close();
  }
}finally{await browser.close();}
await writeFile(join(out,'result.json'),JSON.stringify({cases,pin,reference:'T14n0450 0405a15–0405a17',digest,scope:'Temple directions destination in Cotia. Three text observations.'},null,2)+'\n');
console.log('Zu Lai point, three visit sources, pinned CBETA line, bilingual keyboard and no-script touch returns verified.');
