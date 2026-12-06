import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const origin='http://dharmagate.local';
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const records=[];
try {
  for(const [lang,script,touch] of [['en',false,false],['zh',false,true],['en',true,true]]){
    const ctx=await browser.newContext({javaScriptEnabled:script,hasTouch:touch,isMobile:touch,viewport:{width:touch?320:1000,height:760}});
    if(script)await ctx.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind.includes('webgl')?null:get.call(this,kind,...args)};
    });
    await ctx.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const res=await app.fetch(new Request(req.url(),{headers:{'accept-encoding':'identity'}}));
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    const p=await ctx.newPage(),act=element=>touch?element.tap():element.press('Enter');
    await p.goto(origin+'/monastery/earth?lang='+lang);
    await act(p.locator('#DG-01 [data-directory-prototype]'));
    await p.waitForURL('**/sites/DG-01?**');
    await act(p.locator('[data-walk-summit-gate]'));
    await p.waitForURL(url=>url.searchParams.get('point')==='huazang');
    if(script){
      await act(p.locator('#campus-start'));
      await p.locator('#campus-status:visible').waitFor();
      assert.ok(!await p.locator('#campus-canvas').isVisible());
    }
    const nav=p.locator('#summit-text-walk');
    assert.ok(await nav.isVisible(),'Missing text route on '+p.url());
    await act(nav.locator('summary'));
    const path=['gate','court','hall','court','tea','court','gate'];
    let source=nav.locator('nav').first();
    for(const id of path){
      const fragment='#summit-text-'+id;
      await act(source.locator('a[href="'+fragment+'"]'));
      assert.equal(new URL(p.url()).hash,fragment);
      source=p.locator(fragment);
      assert.equal(await p.locator(':focus').getAttribute('id'),fragment.slice(1));
    }
    await act(source.locator('a[href="#emei-region"]'));
    assert.equal(new URL(p.url()).hash,'#emei-region');
    assert.ok(await p.locator('#emei-region').isVisible());
    records.push({lang,script,touch,path,exit:new URL(p.url()).hash});
    await ctx.close();
  }
  console.log(JSON.stringify({chromium:browser.version(),records},null,2));
}finally{await browser.close()}
