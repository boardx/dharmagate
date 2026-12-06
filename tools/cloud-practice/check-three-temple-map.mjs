// Check every directory action and the three text-guide round trips on the recovered Earth server.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startGlobePreview} from './globe-preview.mjs';

const [build,output]=process.argv.slice(2);assert.ok(build&&output,'Expected local Cesium Build/Cesium and output directories');
await mkdir(output,{recursive:true});const host=await startGlobePreview({build}),origin=host.origin;
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const results=[];
try{
  for(const [lang,width] of [['zh',390],['en',920]]){
    const next=lang==='zh'?'en':'zh';const context=await browser.newContext({viewport:{width,height:780},reducedMotion:'reduce'});
    await context.route(u=>u.origin!==origin,r=>r.abort());
    const p=await context.newPage(),errors=[];p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/preview/globe?lang='+lang+'&view=text&site=DG-01');
    await p.locator('#selection [data-show-sources]').waitFor();
    const rows=await p.evaluate(async lang=>{
      const r=await fetch('/monastery/earth?lang='+lang);if(!r.ok)throw Error('Directory did not load');
      const directory=new DOMParser().parseFromString(await r.text(),'text/html');
      return [...document.querySelectorAll('#sites [data-site]')].map(b=>{
        b.click();const id=b.dataset.site,entry=document.querySelector('#selection [data-site-primary="'+id+'"]'),listed=directory.querySelector('#'+id+' [data-site-primary]');
        if(!entry||!listed)throw Error('Missing primary entry '+id);
        const l=new URL(entry.href),r=new URL(listed.getAttribute('href'),location.origin);
        if(l.pathname!==r.pathname||l.hash!==r.hash||l.searchParams.get('lang')!==lang)throw Error('Mismatched destination '+id);
        return {id,entry:l.pathname+l.hash};
      });
    },lang);
    assert.equal(rows.length,81);assert.equal(new Set(rows.map(r=>r.id)).size,81);
    assert.equal(await p.locator('[data-guide-point]').count(),0);await p.locator('#sites [data-site=DG-01]').press('Enter');
    assert.equal(await p.locator('[data-guide-point]').count(),3);
    if(lang==='zh'){
      await context.route('**/local-cesium/Cesium.js',r=>r.fulfill({status:503,body:''}));
      await p.locator('#enable').click();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('可重试'));
      assert.equal(await p.locator('#flat-map').isVisible(),true);
    }else{
      await p.locator('#enable').click();
      await p.waitForFunction(()=>document.querySelector('#globe canvas')?.getContext('webgl2')&&!document.querySelector('#globe').hidden,null,{timeout:60000});
    }
    const cases=[];
    for(const point of ['baoguo','wannian','huazang']){
      await p.locator('[data-guide-point="'+point+'"]').press('Enter');
      const guidePath='/monastery/earth/sites/DG-01/guide/'+point;
      await p.locator('#selection a[href^="'+guidePath+'?"]').press('Enter');
      assert.equal(new URL(p.url()).pathname,guidePath);assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
      const sourceCount=await p.locator('a[href^="https://"]').count();assert.ok(sourceCount>0);
      const original=await p.locator('h1').innerText();await p.locator('nav a[href^="'+guidePath+'?lang='+next+'"]').click();
      assert.equal(new URL(p.url()).searchParams.get('lang'),next);
      await p.locator('nav a[href^="/preview/globe?"]').click();const back=new URL(p.url());
      assert.equal(back.searchParams.get('site'),'DG-01');assert.equal(back.searchParams.get('point'),point);assert.equal(back.searchParams.get('lang'),next);
      await p.locator('[data-guide-point="'+point+'"][aria-pressed=true]').waitFor();
      cases.push({point,original,guidePath,sourceCount,returned:back.pathname+back.search});
      if(point==='wannian'){
        await p.locator('#selection').screenshot({path:join(output,lang+'-returned.png')});
        await p.locator('main > nav a[href*="lang='+lang+'"]').last().click();
        assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
        assert.equal(new URL(p.url()).searchParams.get('point'),point);
        await p.locator('[data-guide-point="wannian"][aria-pressed=true]').waitFor();
      }
      await p.goto(origin+'/preview/globe?lang='+lang+'&site=DG-01&view=text');
    }
    assert.deepEqual(errors,[]);results.push({lang,width,mode:lang==='zh'?'failed SDK, working 2D':'actual WebGL on first guide selection',rows,cases});
    await context.close();
  }
  await writeFile(join(output,'three-temples.json'),JSON.stringify(results,null,2)+'\n');
}finally{await browser.close();await host.close();}
