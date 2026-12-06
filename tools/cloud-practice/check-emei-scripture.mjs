import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localCanonFixture} from '../evidence-search/local-canon-fixture.mjs';
import {localNativeReader} from '../evidence-search/local-native-reader.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {emeiReadingReturn} from '../../apps/web/src/emei-route-reading.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-emei-scripture.mjs T08n0251.xml OUTPUT');
const f=await localCanonFixture(source),native=localNativeReader(f),origin='https://dharmagate.us';
const app=createMonasteryEntry({async fetch(req){return await native.fetch(req)||new Response(null,{status:404});}},{enabled:true});
const directory='/monastery/earth',detail=directory+'/sites/DG-01',rows=[],guides=[];
for(const target of ['https://invalid.example','//invalid.example/','/canon/zh',detail+'/route-notes?area=elsewhere#route-observation'])
 assert.equal(emeiReadingReturn(new URL(origin+'/canon/zh?unit='+f.id+'&emeiStop='+encodeURIComponent(target))),'');
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});
try{
 for(const [lang,width] of [['zh',390],['en',1152]]){
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<400});
  let changeVersion=false;
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());assert.equal(url.origin,origin);
   let response=await app.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders()}),{});
   if(changeVersion&&url.pathname==='/canon/zh/api/unit/'+f.id){const data=await response.json();data.rawSha256='0'.repeat(64);response=Response.json(data);}
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  for(const [point,area] of [['baoguo','foothill'],['wannian','mid-slope'],['huazang','summit']]){
   await page.goto(origin+directory+'?lang='+lang+'&view=text&q=DG-01');
   await page.locator('#DG-01 [data-site-primary]').click();
   assert.equal(new URL(page.url()).hash,'#visit-areas');
   await page.locator('a[href*="/guide/'+point+'"]').first().click();
   assert.equal(new URL(page.url()).pathname,detail+'/guide/'+point);
   const sources=await page.locator('a[href^="https://"]').evaluateAll(links=>links.map(a=>a.href));assert.ok(sources.length);
   await page.locator('a[href^="'+detail+'?"] ,a[href="'+detail+'"]').first().click();
   assert.equal(new URL(page.url()).pathname,detail);guides.push({lang,point,sources});
   await page.locator('[data-area-entry="'+point+'"]').click();
   await page.locator('#route-text-link').click();
   const steps=page.locator('ol a[href*="area='+area+'"]');
   for(const index of [0,1]){
    await steps.nth(index).click();const start=page.url();
    assert.equal(new URL(start).searchParams.get('stop'),String(index+1));
    await page.locator('[data-emei-scripture]').click();
    await page.waitForFunction(()=>document.activeElement?.id==='T08n0251:0848c08');
    const original=f.doc.lines.find(l=>l.locator==='0848c08').text;
    assert.ok((await page.locator('[id="T08n0251:0848c08"]').innerText()).includes(original));
    if(area==='mid-slope'&&index===1){await page.reload();await page.waitForFunction(()=>document.activeElement?.id==='T08n0251:0848c08');}
    await page.locator('#emei-reading-return').click();assert.equal(page.url(),start);
    rows.push({lang,width,area,point,stop:index+1,sourceLine:'T08n0251:0848c08',return:start});
   }
   if(point==='huazang')await page.screenshot({path:join(out,lang+'-route.png')});
   if(point==='huazang'&&lang==='zh'){
    changeVersion=true;await page.locator('[data-emei-scripture]').click();
    await page.waitForFunction(()=>document.getElementById('status')?.textContent.includes('cited edition is unavailable'));
    assert.equal(await page.locator('#reading .source-line').count(),0);
    await page.locator('#emei-reading-return').click();changeVersion=false;
   }
   await page.locator('[data-return-stop]').click();assert.equal(new URL(page.url()).pathname,detail);
  }
  await page.close();
 }
 const result={scope:'offline same-origin development composition, Chromium',site:'DG-01',sourceCommit:f.edition.sourceCommit,sourceSha256:f.edition.sourceSha256,changedEditionDenied:true,rows,guides};
 await writeFile(join(out,'site-route.json'),JSON.stringify(result,null,2)+'\n');console.log('Validated',rows.length,'scripture returns and',guides.length,'guide visits');
}finally{await browser.close();}
