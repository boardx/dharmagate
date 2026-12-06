// Use the normal local Earth worker, Chromium WebGL and keyboard input; no external assets.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {putuoPath} from '../../apps/web/src/earth/putuo-preview.mjs';

const out=process.argv[2];assert.ok(out,'Expected an output directory');await mkdir(out,{recursive:true});
const origin='https://dharmagate.us',app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true,putuoPreview:true});
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const cases=[];
try{
  for(const [lang,width,graphics] of [['en',900,true],['zh',390,false]]){
    const c=await browser.newContext({viewport:{width,height:740},reducedMotion:'reduce'});
    if(!graphics)await c.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:old.call(this,type,...args);};});
    await c.route('**/*',async route=>{
      const r=route.request();assert.equal(new URL(r.url()).origin,origin);
      const h=await r.allHeaders();h['accept-encoding']='identity';
      const response=await app.fetch(new Request(r.url(),{headers:h}));
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    const p=await c.newPage(),archive='/monastery/earth/sites/DG-02';
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/monastery/earth?lang='+lang);
    await p.locator('#DG-02 [data-site-primary]').click();
    await p.locator('#puji-guide').waitFor();assert.match(await p.locator('#puji-guide').innerText(),/海印池|Haiyin Pond/);
    await p.locator('[data-puji-reading]').click();assert.equal(new URL(p.url()).hash,'#puji-reading');
    await p.locator('#puji-reading a[href="#puji-guide"]').click();assert.equal(new URL(p.url()).hash,'#puji-guide');
    await p.locator('[data-putuo-preview]').click();
    assert.equal(new URL(p.url()).pathname,putuoPath);
    const canvas=p.locator('#campus-canvas'),start=p.locator('#campus-start');
    await start.click();let travel=null;
    if(graphics){
      await canvas.waitFor({state:'visible'});await p.locator('#walk-skip').click();
      await p.waitForFunction(()=>document.querySelector('canvas').dataset.z==='12.00');
      await canvas.screenshot({path:join(out,'gate-approach.png')});
      await canvas.focus();await p.keyboard.down('w');
      try{await p.waitForFunction(()=>Number(document.querySelector('canvas').dataset.z)<-3.2,null,{timeout:90000});}
      finally{await p.keyboard.up('w');}
      travel=await canvas.evaluate(e=>({x:Number(e.dataset.x),z:Number(e.dataset.z),visited:[...document.querySelectorAll('#campus-stops [data-visited=true]')].map(s=>s.id)}));
      assert.ok(travel.visited.includes('stop-approach'));assert.ok(travel.visited.includes('stop-court'));
      await canvas.screenshot({path:join(out,'inner-court.png')});
      const pose=()=>canvas.evaluate(e=>[e.dataset.x,e.dataset.z,e.dataset.yaw,e.dataset.pitch,e.dataset.stop]);
      await p.locator('[data-puji-reading]').click();
      const back=p.locator('[data-walk-continue]');await back.waitFor();const paused=await pose();
      assert.match(await p.locator('#puji-reading').innerText(),/Mātā yathā/);
      await back.click();assert.deepEqual(await pose(),paused);assert(await canvas.evaluate(e=>e===document.activeElement));
      travel.readingReturnPose=paused;
      await p.locator('#campus-close').click();assert.equal(await canvas.isVisible(),false);
    }else{
      assert.equal(await canvas.isVisible(),false);
      await p.locator('#campus-stops a').nth(1).click();await p.getByRole('heading',{name:'门内庭院'}).waitFor();
      await p.locator('#observation-title').screenshot({path:join(out,'text-court.png')});
    }
    await p.locator('[data-exit-preview]').click();assert.equal(new URL(p.url()).pathname,archive);
    assert.deepEqual(errors,[]);cases.push({lang,width,graphics,travel,returned:archive});await c.close();
  }
  const text=await browser.newContext({javaScriptEnabled:false});
  try{
    const simple=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
    await text.route('**/*',async route=>{
      const result=await simple.fetch(new Request(route.request().url()));
      await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
    });
    const page=await text.newPage();
    await page.goto(origin+'/monastery/earth?lang=zh');
    await page.locator('#DG-02 [data-site-primary]').click();
    await page.locator('[data-puji-reading]').click();assert.equal(new URL(page.url()).hash,'#puji-reading');
    await page.locator('#puji-reading a[href="#puji-guide"]').click();
    assert.equal(new URL(page.url()).hash,'#puji-guide');assert.equal(await page.locator('[data-putuo-preview]').count(),0);
    await page.locator('a[href*="/monastery/earth?"][href*="#DG-02"]').first().click();
    assert.equal(new URL(page.url()).pathname,'/monastery/earth');
    cases.push({lang:'zh',javascript:false,graphics:false,defaultArchive:true,read:'Khuddakapāṭha 9.7',returned:'directory#DG-02'});
  }finally{await text.close();}
  await writeFile(join(out,'putuo.json'),JSON.stringify({scope:'opt-in local development sample; authored unmeasured geometry',cases},null,2)+'\n');
}finally{await browser.close();}
