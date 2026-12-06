// Local noncommercial replay of a pinned CBETA source. No remote credentials or traffic.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localCanonFixture} from './local-canon-fixture.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';
import {createCanonSearchRuntime} from '../../apps/web/src/evidence-search/r2-runtime.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';
const [xml,out]=process.argv.slice(2);
if(!xml||!out)throw Error('Expected pinned T08n0251.xml and local output directory');
const f=await localCanonFixture(xml),library=localCanonLibrary(f),env={CANON_STORAGE:f.bucket};
const origin='https://dharmagate.us';
const runtime=createCanonSearchRuntime({edition:f.edition,approvalKey:f.approvalKey,verifyLegacyCatalogue:async()=>f.edition.sourceCommit,
  currentWorker:{async fetch(r){return new URL(r.url).pathname===SITE_NAV_STYLE_PATH?
    new Response(SITE_NAV_CSS,{headers:{'content-type':'text/css'}}):await library.fetch(r)||new Response(null,{status:404});}}});
const portal=createPublicPortalApplication({evidenceSearch:{enabled:true,fetch:r=>{
  const path=new URL(r.url).pathname;
  return /^\/(resources\/search|_evidence-search\/|api\/evidence-search\/)/.test(path)?runtime.fetch(r,env):null;
}}});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});
const observed=[];
try{
  for(const touch of [true,false]){
    const ctx=await browser.newContext({viewport:{width:touch?320:1024,height:800},hasTouch:touch}),page=await ctx.newPage();
    await page.route('**/*',async route=>{
      const q=route.request();assert.equal(new URL(q.url()).origin,origin);
      const headers=await q.allHeaders();if(q.method()==='POST')headers['sec-fetch-site']??='same-origin';
      const r=new Request(q.url(),{method:q.method(),headers,body:q.postData()??undefined});
      const res=await portal.fetch(r)||await runtime.fetch(r,env);
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    await page.goto(origin+'/zh/library');
    async function activate(locator){
      if(touch){await locator.tap();return;}
      for(let i=0;i<110;i++){
        if(await locator.evaluate(n=>n===document.activeElement)){await page.keyboard.press('Enter');return;}
        await page.keyboard.press('Tab');
      }
      assert.fail('Tab sequence did not reach control');
    }
    await activate(page.locator('a[href="/resources/search"]'));
    if(touch)await page.locator('#query').tap();
    else{
      for(let i=0;i<110&&!await page.locator('#query').evaluate(n=>n===document.activeElement);i++)await page.keyboard.press('Tab');
      assert.ok(await page.locator('#query').evaluate(n=>n===document.activeElement));
    }
    await page.keyboard.type('舍利子');
    await activate(page.locator('#search-filters summary'));
    const select=page.locator('#material-type');
    if(touch)await select.selectOption('canon');else{await page.keyboard.press('Tab');assert.ok(await select.evaluate(n=>n===document.activeElement));await page.keyboard.press('ArrowDown');}
    const wait=page.waitForResponse(r=>r.url().endsWith('/api/evidence-search/search'));
    await activate(page.locator('#search-filters button'));const hits=await(await wait).json();
    assert.ok(hits.items.length&&hits.items.every(i=>i.materialType==='canon'));
    await page.locator('#results article').first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const hit=hits.items[0],first=page.locator('#results h2 a').first();await activate(first);
    await page.waitForFunction(()=>document.activeElement?.classList.contains('source-line'));
    const line=await page.evaluate(()=>({id:document.activeElement.id,text:document.activeElement.textContent.slice(1),url:location.href}));
    assert.equal(line.id,hit.citation.segmentId);
    const expected=f.doc.lines.find(l=>l.id===line.id);assert.equal(line.text,expected.text);
    const target=new URL(line.url);assert.equal(target.searchParams.get('sourceSha'),hit.citation.sourceSha256);
    await page.reload();await page.waitForFunction(()=>document.activeElement?.classList.contains('source-line'));
    await page.screenshot({path:join(out,touch?'mobile.png':'keyboard.png')});
    const another=await page.locator('.source-line a').evaluateAll((nodes,active)=>nodes.find(n=>n.parentElement.id!==active)?.href,line.id);
    assert.ok(another);assert.equal(new URL(another).searchParams.has('lineSha'),false);
    await page.goto(another);await page.waitForFunction(()=>document.activeElement?.classList.contains('source-line'));
    assert.notEqual(await page.evaluate(()=>document.activeElement.id),line.id);
    for(const [key,value] of [['sourceSha','a'.repeat(64)],['lineSha','b'.repeat(64)]]){
      const stale=new URL(target);stale.searchParams.set(key,value);await page.goto(stale.href);
      await page.waitForFunction(()=>/原件版本已變更|固定片段不符/.test(document.body.innerText));
      assert.equal(await page.locator('#reading .source-line').count(),0);
    }
    observed.push({mode:touch?'touch-320':'keyboard',unit:f.id,segment:line.id,sourceCommit:hit.citation.sourceCommit,
      segmentSha256:hit.citation.segmentSha256,reloadRestoredLine:true,changedSourceAndLineRefused:true});
    await ctx.close();
  }
  await writeFile(join(out,'reader.json'),JSON.stringify(observed,null,2)+'\n');
}finally{await browser.close();}
