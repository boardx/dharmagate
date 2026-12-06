// Offline development only. Run with the pinned publisher XML as the first argument.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createCanonSearchRuntime} from '../../apps/web/src/evidence-search/r2-runtime.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';
import {localCanonFixture} from './local-canon-fixture.mjs';

const [source,out] = process.argv.slice(2);
if (!source || !out) throw Error('Usage: node check-original-reader.mjs T08n0251.xml OUTPUT');
const f = await localCanonFixture(source), commit = f.edition.sourceCommit;
const library=localCanonLibrary(f);
const app=createCanonSearchRuntime({edition:f.edition,approvalKey:f.approvalKey,verifyLegacyCatalogue:async()=> 'explicit-offline-development-catalogue',
  currentWorker:{async fetch(request){return await library.fetch(request) || new Response(null,{status:404});}}});
const origin='https://dharmagate.us', checks=[];
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});
try {
  for(const [lang,width] of [['zh',1140],['en',390]]) {
    const page=await browser.newPage({viewport:{width,height:800},hasTouch:width<500});
    let stale=false, unknownVersion=false;
    await page.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url());
      assert.equal(u.origin,origin);
      const headers=await r.allHeaders();
      if(r.method()==='POST')headers['sec-fetch-site']??='same-origin';
      let response=await app.fetch(new Request(r.url(),{method:r.method(),headers,body:r.postData()??undefined}),{CANON_STORAGE:f.bucket});
      if(unknownVersion&&u.pathname==='/api/evidence-search/search') {
        const data=await response.json();
        data.items[0].citation.version='unknown-edition';
        response=Response.json(data);
      }
      if(stale&&u.pathname==='/canon/zh/api/source/'+f.id)response=new Response(f.raw+'\n',{headers:{'content-type':'application/xml'}});
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    await page.goto(origin+'/resources/search');
    await page.locator('a[href="/resources/search/original/'+lang+'"]').click();
    async function lookup(q) {
      await page.locator('#phrase').fill(q);
      await page.locator('#lookup button').click();
    }
    await lookup('色即是空空即是色');
    const line=f.doc.lines.find(l=>l.locator==='0848c08');
    const hit=page.locator('#hits button').first();
    await hit.click();
    await page.locator('#source-text').waitFor({state:'visible'});
    assert.equal(await page.locator('#source-text').innerText(),line.text);
    assert.match(await page.locator('#edition').innerText(),new RegExp(commit));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'source-text');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    await page.screenshot({path:join(out,lang+'-line.png')});
    const native=await page.locator('#native-reader').getAttribute('href');
    await page.locator('#return').click();
    assert.equal(await page.locator('#phrase').inputValue(),'色即是空空即是色');
    assert.equal(await hit.evaluate(n=>n===document.activeElement),true);
    await hit.click();
    await page.locator('#native-reader').click();
    await page.waitForFunction(id=>document.activeElement?.id===id,line.id);
    assert.ok((await page.locator('[id="'+line.id+'"]').innerText()).includes(line.text));
    await page.goto(origin+'/resources/search/original/'+lang);
    await lookup('鈷藍隕石');
    await page.waitForFunction(()=>/No matching|没有匹配/.test(document.getElementById('lookup-status').textContent));
    assert.equal(await page.locator('#hits li').count(),0);
    await lookup('玄奘');stale=true;
    await hit.click();
    await page.waitForFunction(()=>/could not be verified|无法核对/.test(document.getElementById('lookup-status').textContent));
    assert.equal(await page.locator('#source-text').innerText(),'');
    stale=false;unknownVersion=true;
    await lookup('玄奘');
    await hit.click();
    await page.waitForFunction(()=>/could not be verified|无法核对/.test(document.getElementById('lookup-status').textContent));
    assert.equal(await page.locator('#hits li').count(),0);
    assert.equal(await page.locator('#source-text').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'phrase');
    const missing=await app.fetch(new Request(origin+'/canon/zh/api/source/T08n0250'),{CANON_STORAGE:f.bucket});
    assert.equal(missing.status,404);
    checks.push({lang,width,native,line:line.id,exactOriginal:true,returnFocus:true,zeroResults:true,changedVersionHidden:true,unknownVersionHidden:true,unadmittedSource:missing.status});
    await page.close();
  }
  const current=f.objects.get(f.approvalKey);f.objects.delete(f.approvalKey);
  const denied=await app.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify({mode:'phrase',query:'玄奘'})}),{CANON_STORAGE:f.bucket});
  assert.equal(denied.status,503);f.objects.set(f.approvalKey,current);
  const report={scope:'local noncommercial development only',edition:f.id,sourceSHA256:f.edition.sourceSha256,commit,missingApproval:denied.status,checks};
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
} finally {await browser.close();}
