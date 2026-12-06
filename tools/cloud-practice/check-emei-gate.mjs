// Exercise the recovered Earth app in a local WebGL browser and inspect only its own source links.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {siteSources} from '../../apps/web/src/earth/site-evidence.mjs';

const output=process.argv[2];assert.ok(output,'Expected evidence directory');await mkdir(output,{recursive:true});
const origin='https://dharmagate.us',directory='/monastery/earth',app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const visits=[];
try{
  for(const [lang,point,width] of [['en','huazang',900],['zh','baoguo',390]]){
    const context=await browser.newContext({viewport:{width,height:740},reducedMotion:'reduce'});
    const resources=new Map();
    await context.route('**/*',async route=>{
      const r=route.request();assert.equal(new URL(r.url()).origin,origin);
      const h=await r.allHeaders();h['accept-encoding']='identity';
      const reply=await app.fetch(new Request(r.url(),{headers:h}));
      if(['document','script','stylesheet'].includes(r.resourceType()))assert.equal(reply.status,200,r.url());
      resources.set(new URL(r.url()).pathname,reply.status);
      await route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
    });
    const p=await context.newPage();p.setDefaultTimeout(30000);
    await p.goto(origin+directory+'?lang='+lang);
    if(point==='huazang'){
      await p.locator('#DG-01 [data-directory-prototype]').click();await p.locator('[data-walk-summit-gate]').click();
    }else{
      await p.locator('#DG-01 [data-site-primary]').click();await p.locator('[data-area-entry="baoguo"]').click();
    }
    const gate=p.locator('[data-emei-gate]'),side=p.locator('#emei-gate-side'),canvas=p.locator('#campus-canvas');
    const notice=await gate.innerText();assert.match(notice,lang==='en'?/await survey/:/尚待测绘/);
    await gate.getByRole('link').click();
    const map=await p.locator('[data-site-reference-point]').innerText();
    assert.match(map,/29.57050° N, 103.44044° E/);
    const height=await p.locator('[data-walk-field=height] + dd').innerText();
    assert.match(height,/530/);assert.match(height,lang==='en'?/study station/:/采样站/);
    const refs={};
    for(const id of ['baoguo-map','emei-wang-transects','UNESCO-WHC-779-maps']){
      const info=siteSources['DG-01'].find(s=>s.id===id);
      assert.equal(await p.locator('#source-'+id+' a').first().getAttribute('href'),info.href);refs[id]=info.href;
    }
    await p.locator('#campus-start').click();await canvas.waitFor();
    await p.locator('#walk-skip').click();await p.locator('#campus-quality').selectOption('low');await canvas.focus();
    const pose=()=>canvas.evaluate(c=>({x:+c.dataset.x,z:+c.dataset.z,ground:+c.dataset.ground,
      side:document.getElementById('emei-gate-side').dataset.side}));
    async function drive(key,condition){
      await p.keyboard.down(key);
      try{await p.waitForFunction(condition,null,{timeout:120000});}finally{await p.keyboard.up(key);}
      return pose();
    }
    const start=await pose();assert.equal(start.side,'approach');
    const beforeGate=await drive('w',()=>Number(document.querySelector('#campus-canvas').dataset.z)<-4);
    await canvas.screenshot({path:join(output,point+'-outside.png')});
    const inside=await drive('w',()=>Number(document.querySelector('#campus-canvas').dataset.z)<-9);
    assert.equal(inside.side,'court');assert.ok(Math.abs(inside.x)<1.3);
    await canvas.screenshot({path:join(output,point+'-inside.png')});
    const exited=await drive('s',()=>Number(document.querySelector('#campus-canvas').dataset.z)>-6);
    assert.equal(exited.side,'approach');assert.ok(await side.isVisible());
    await p.locator('#campus-close').click();assert.equal(await canvas.isVisible(),false);
    await p.locator('nav a[href*="/monastery/earth?"][href$="#DG-01"]').first().click();
    assert.equal(new URL(p.url()).pathname,directory);assert.equal(new URL(p.url()).hash,'#DG-01');
    visits.push({lang,point,width,start,beforeGate,inside,exited,return:new URL(p.url()).pathname+new URL(p.url()).hash,
      map,height,references:refs,resources:[...resources].sort()});
    await context.close();
  }
  await writeFile(join(output,'emei-gate.json'),JSON.stringify({scope:'local original procedural walk; coordinates and elevation apply only to the named reference points',visits},null,2)+'\n');
}finally{await browser.close();}
