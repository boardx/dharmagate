import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startGlobePreview} from './globe-preview.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const [build,output]=process.argv.slice(2);assert.ok(build&&output,'Expected Cesium build and evidence directories');
await mkdir(output,{recursive:true});
const preview=await startGlobePreview({build}),{origin}=preview;
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let activePage;
const report={scope:'loopback browser and software WebGL; local SDK; no production traffic',sdkSHA256:createHash('sha256').update(await readFile(join(build,'Cesium.js'))).digest('hex'),timingsMs:{}};
try{
  const ctx=await browser.newContext({reducedMotion:'reduce',viewport:{width:950,height:780}}),p=await ctx.newPage();
  activePage=p;p.setDefaultTimeout(60000);await ctx.route(u=>u.origin!==origin,r=>r.abort());const faults=[];p.on('pageerror',e=>{faults.push(e.message);console.error(e.message);});
  // Observe the actual Cesium camera; do not replace the Viewer or camera implementation.
  await ctx.route('**/local-cesium/Cesium.js',async r=>{
    const original=await r.fetch();assert.equal(original.status(),200);
    await r.fulfill({response:original,body:(await original.text())+';window.Cesium={...Cesium,Viewer:class extends Cesium.Viewer{constructor(...args){super(...args);window.observedViewer=this;}}};'});
  });
  const start=performance.now();await p.goto(origin+'/preview/globe?lang=en&site=DG-28&view=text');
  await p.waitForFunction(()=>document.querySelectorAll('#sites [data-site]').length===81);
  report.timingsMs.selectableDirectory=Math.round(performance.now()-start);
  const sdkEntries=()=>p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/local-cesium/')).map(r=>r.name));
  assert.equal((await sdkEntries()).length,0);assert.equal(await p.locator('[data-map-credit] a').count(),2);
  const t=performance.now();await p.locator('#enable').click();
  await p.waitForFunction(()=>window.observedViewer?.scene.canvas.width>0&&document.getElementById('globe').hidden===false,null,{timeout:60000});
  report.timingsMs.firstGlobe=Math.round(performance.now()-t);
  const site=sites.find(s=>s.id==='DG-01'),fly=performance.now();await p.locator('#sites [data-site=DG-01]').press('Enter');
  await p.waitForFunction(expected=>{
    const c=observedViewer.camera.positionCartographic;
    return Math.abs(Cesium.Math.toDegrees(c.longitude)-expected.longitude)<.00001&&Math.abs(Cesium.Math.toDegrees(c.latitude)-expected.latitude)<.00001;
  },site.position,{timeout:30000});
  report.timingsMs.selectAndFly=Math.round(performance.now()-fly);
  report.camera=await p.evaluate(()=>{
    const c=observedViewer.camera.positionCartographic,canvas=observedViewer.scene.canvas,gl=canvas.getContext('webgl2');
    return {longitude:Cesium.Math.toDegrees(c.longitude),latitude:Cesium.Math.toDegrees(c.latitude),height:c.height,version:Cesium.VERSION,
      renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)};
  });
  await p.locator('#globe').screenshot({path:join(output,'globe.png')});report.sdkRequests=(await sdkEntries()).length;
  await p.locator('#selection [data-site-primary="DG-01"]').click();
  await p.locator('[data-area-entry=huazang]').click();const entry=performance.now();
  await p.locator('#campus-start').click();await p.locator('#campus-canvas').waitFor();
  report.timingsMs.enterWalk=Math.round(performance.now()-entry);
  await p.locator('#walk-skip').click();await p.locator('#campus-quality').selectOption('low');await p.locator('#campus-canvas').focus();
  async function drive(key,predicate){
    await p.keyboard.down(key);
    try{await p.waitForFunction(predicate,null,{timeout:120000});}finally{await p.keyboard.up(key);}
    return p.locator('#campus-canvas').evaluate(c=>({x:+c.dataset.x,z:+c.dataset.z}));
  }
  report.gateInside=await drive('w',()=>Number(document.getElementById('campus-canvas').dataset.z)<-9);
  await p.locator('#campus-canvas').screenshot({path:join(output,'gate.png')});
  report.gateOutside=await drive('s',()=>Number(document.getElementById('campus-canvas').dataset.z)>-6);
  await p.locator('#campus-close').click();await p.locator('[data-map-return]').click();
  await p.waitForFunction(()=>location.search.includes('site=DG-01')&&document.querySelector('#sites [data-site="DG-01"][aria-current="location"]'));
  await p.locator('#flat').click();
  assert.equal(await p.locator('#sites [data-site]').count(),81);await p.locator('[data-map-credit]').scrollIntoViewIfNeeded();
  await p.locator('[data-map-credit]').screenshot({path:join(output,'attribution.png')});report.credits=await p.locator('[data-map-credit] a').evaluateAll(links=>links.map(a=>({name:a.textContent,url:a.href})));
  assert.deepEqual(faults,[]);await ctx.close();
  const fallback=await browser.newContext({viewport:{width:390,height:760}});const mobile=await fallback.newPage();activePage=mobile;
  await fallback.route(u=>u.origin!==origin,r=>r.abort());
  await fallback.route('**/local-cesium/Cesium.js',r=>r.fulfill({status:503,body:''}));
  await mobile.goto(origin+'/preview/globe?lang=zh&view=text');await mobile.locator('#enable').click();
  await mobile.waitForFunction(()=>document.querySelector('#status').textContent.includes('可重试'));
  await mobile.locator('#enable').click();
  await mobile.waitForFunction(()=>document.querySelector('#status').textContent.includes('二维地图')&&!document.querySelector('#flat-map').hidden);
  await mobile.locator('#search').fill('DG-81');await mobile.locator('#sites [data-site=DG-81]').click();
  await mobile.locator('#search').fill('');await mobile.waitForFunction(()=>document.querySelectorAll('#sites [data-site]').length===81);
  report.fallback={rows:81,selected:'DG-81',status:await mobile.locator('#status').innerText(),viewport:'390 CSS pixels'};
  await mobile.locator('#flat-map').screenshot({path:join(output,'fallback.png')});await fallback.close();
  await writeFile(join(output,'development.json'),JSON.stringify(report,null,2)+'\n');
}catch(error){if(activePage&&!activePage.isClosed())console.error(await activePage.evaluate(()=>({url:location.pathname,status:document.getElementById('status')?.textContent,rows:document.querySelectorAll('#sites [data-site]').length})));throw error;}
finally{await browser.close();await preview.close();}
