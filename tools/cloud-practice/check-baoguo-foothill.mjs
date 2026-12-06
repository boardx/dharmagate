import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {startGlobePreview} from './globe-preview.mjs';
import {baoguoLightPoint as point} from '../../apps/web/src/earth/baoguo-guide.mjs';

const [build,output]=process.argv.slice(2);
assert.ok(build&&output,'Provide the local Cesium build and evidence directory');
await mkdir(output,{recursive:true});
const host=await startGlobePreview({build});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  for(const [lang,width,mobile] of [['zh',390,true],['en',1000,false]]){
    const ctx=await browser.newContext({viewport:{width,height:780},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
    await ctx.route(url=>url.origin!==host.origin,r=>r.abort());
    const page=await ctx.newPage();
    page.setDefaultTimeout(60000);
    const act=async node=>{if(mobile)await node.tap();else await node.click();};
    await page.goto(host.origin+'/preview/globe?lang='+lang+'&view=text');
    await act(page.locator('#enable'));
    await page.waitForFunction(()=>window.Cesium&&document.querySelector('#globe:not([hidden]) canvas')?.getContext('webgl2'));
    // Observe the real camera after Cesium flies to the selected child.
    await page.evaluate(()=>{
      const fly=Cesium.Camera.prototype.flyTo;
      Cesium.Camera.prototype.flyTo=function(options){window.baoguoTestCamera=this;return fly.call(this,options);};
    });
    await act(page.locator('#sites [data-site=DG-01]'));
    await act(page.locator('[data-guide-point=baoguo]'));
    const selected=page.locator('#selection');
    assert.equal(await selected.locator('[data-temple-coordinate-source]').getAttribute('href'),point.source);
    const camera=await page.waitForFunction(({latitude,longitude})=>{
      const p=window.baoguoTestCamera?.positionCartographic;if(!p)return;
      const x=Cesium.Math.toDegrees(p.longitude),y=Cesium.Math.toDegrees(p.latitude);
      if(Math.abs(x-longitude)<1e-5&&Math.abs(y-latitude)<1e-5&&Math.abs(p.height-5000)<1)return {longitude:x,latitude:y,height:p.height};
    },point.anchor).then(h=>h.jsonValue());
    const selectedUrl=page.url();
    if(mobile){
      await act(selected.locator('a[href*="/guide/baoguo?"]'));
      await act(page.locator('[data-baoguo-walk]'));
    }else{
      const skip=selected.locator('a[href*="point=baoguo"][href$="#first-walk"]');
      await act(skip);
    }
    await page.locator('[data-emei-area="foothill"]').first().waitFor();
    await act(page.locator('#campus-start'));
    const canvas=page.locator('#campus-canvas[data-entrance="foothill"]');
    await canvas.waitFor({state:'visible'});
    const state=await canvas.evaluate(c=>({width:c.width,height:c.height,x:c.dataset.x,z:c.dataset.z}));
    assert.ok(state.width&&state.height);
    await canvas.screenshot({path:join(output,lang+'-foothill.png')});
    await act(page.locator('#campus-close'));await canvas.waitFor({state:'hidden'});
    await act(page.locator('[data-map-return]'));
    await page.locator('[data-guide-point=baoguo][aria-pressed=true]').waitFor();
    const back=new URL(page.url());assert.equal(back.searchParams.get('site'),'DG-01');assert.equal(back.searchParams.get('lang'),lang);
    await writeFile(join(output,lang+'.json'),JSON.stringify({lang,width,touch:mobile,skippedGuide:!mobile,selectedUrl,camera,state,returned:back.pathname+back.search},null,2));
    await ctx.close();
  }
}finally{await browser.close();await host.close();}
