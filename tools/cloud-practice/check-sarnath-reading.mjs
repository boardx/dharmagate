// Verify the actual directory, interpreted diagram, fixed text and return links.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-sarnath-reading.mjs sn56.11_root-pli-ms.json OUTPUT');
const raw=await readFile(source),digest=createHash('sha256').update(raw).digest('hex');
assert.equal(digest,'c733b9ad6007f88b95bedd8904599f76d9b7fa999be2d56b9cd87c5acb4550d7');
const pali=JSON.parse(raw)['sn56.11:1.1'].trim();
const pin=sites.find(site=>site.id==='DG-26').position;
assert.equal(pin.latitude,25+22/60+51/3600);
assert.equal(pin.longitude,83+1/60+28/3600);
assert.equal(pin.sourceId,'UNESCO-WHC-927-maps');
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
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-26&content=guide&region=asia');
    const row=page.locator('#DG-26');assert.equal(await row.count(),1);
    await activate(row.locator('[data-directory-text]'));
    await page.locator('#sarnath-guide').waitFor();
    assert.equal(await page.locator('[data-visit-type]').getAttribute('data-visit-type'),'text');
    assert.equal(await page.locator('#campus-start').count(),0);
    await activate(page.locator('#sarnath-plan summary'));
    assert.ok(await page.locator('#sarnath-plan').evaluate(d=>d.open));
    const diagram=page.locator('#sarnath-plan svg');
    const pins=await diagram.locator('circle').evaluateAll(list=>list.map(c=>[Number(c.getAttribute('cx')),Number(c.getAttribute('cy'))]));
    assert.ok(pins[1][0]>pins[0][0]&&pins[1][1]<pins[0][1]);
    await page.locator('#sarnath-plan').screenshot({path:join(out,lang+'-plan.png')});
    for(const [id,area] of [['927-001','2.02'],['927-002','6.03']]){
      await activate(page.locator('#sarnath-plan ol a[href="#sarnath-'+id+'"]'));
      await page.waitForURL(url=>url.hash==='#sarnath-'+id);
      assert.equal(new URL(page.url()).hash,'#sarnath-'+id);
      assert.ok((await page.locator('#sarnath-'+id+' + p').innerText()).includes(area+' ha'));
    }
    await activate(page.locator('[data-sarnath-read]'));
    await page.locator('#sarnath-reading').waitFor();
    assert.equal(await page.locator('blockquote[lang=pi]').innerText(),pali);
    await page.screenshot({path:join(out,lang+'-reading.png')});
    await activate(page.locator('[data-directory-language]'));
    await page.waitForURL(url=>url.searchParams.get('lang')===(lang==='en'?'zh':'en'));
    const switched=new URL(page.url());
    assert.equal(switched.searchParams.get('reading'),'turning-the-wheel');
    assert.equal(switched.hash,'#sarnath-reading');
    await activate(page.locator('[data-sarnath-return]'));
    await page.locator('#sarnath-927-002').waitFor();
    assert.equal(new URL(page.url()).hash,'#sarnath-927-002');
    await activate(page.locator('nav a[href*="#DG-26"]'));
    await page.waitForURL(url=>url.hash==='#DG-26');
    const returned=new URL(page.url());
    assert.equal(returned.hash,'#DG-26');
    for(const [key,value] of [['q','DG-26'],['content','guide'],['region','asia']])assert.equal(returned.searchParams.get(key),value);
    cases.push({lang,touch,javaScriptEnabled:!touch,pins,reading:switched.pathname+switched.search+switched.hash,returned:returned.pathname+returned.search+returned.hash});
    await ctx.close();
  }
}finally{await browser.close();}
await writeFile(join(out,'result.json'),JSON.stringify({cases,pin,reference:'SN 56.11:1.1',digest,scope:'two published reference points; local diagram and reading only'},null,2)+'\n');
console.log('Two component points, bilingual directory, original Pali, language switch, keyboard and no-script touch returns verified.');
