import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startGlobePreview} from './globe-preview.mjs';
import {regions,contentTypes,walkStatuses,ranks} from '../../apps/web/src/earth/directory-filters.mjs';

const [build,output]=process.argv.slice(2);
const {chromium}=createRequire(import.meta.url)('playwright');
const host=await startGlobePreview({build});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage();
try{
  await mkdir(output,{recursive:true});
  // Expose the running local viewer for reading its public entity collection.
  await page.route('**/local-cesium/Cesium.js',async route=>{
    const original=await route.fetch();assert.equal(original.status(),200);
    await route.fulfill({response:original,body:await original.text()+';window.Cesium={...Cesium,Viewer:class extends Cesium.Viewer{constructor(...args){super(...args);window.observedViewer=this;}}};'});
  });
  await page.goto(host.origin+'/preview/globe?lang=en');
  await page.locator('.earth-map-filters').waitFor();await page.locator('#enable').click();
  await page.waitForFunction(()=>window.observedViewer&&!document.getElementById('globe').hidden,null,{timeout:60000});
  const cases=[];
  for(const region of ['',...regions.keys()])for(const content of ['',...contentTypes.keys()]){
    for(const walk of ['',...walkStatuses.keys()])for(const rank of ['',...ranks.keys()]){
      const filters={region,content,walk,rank};
      const state=await page.evaluate(async filters=>{
        const controls=document.querySelector('.earth-map-filters'),count=document.getElementById('count');
        for(const [name,value] of Object.entries(filters))controls.querySelector('[name='+name+']').value=value;
        const updated=new Promise(resolve=>{const observer=new MutationObserver(()=>{observer.disconnect();resolve();});observer.observe(count,{childList:true});});
        controls.dispatchEvent(new Event('change',{bubbles:true}));await updated;
        return {listed:[...document.querySelectorAll('#sites button')].map(e=>e.dataset.site).sort(),
          pins:observedViewer.entities.values.filter(e=>/^DG-\d{2}$/.test(e.id)&&e.show).map(e=>e.id).sort(),
          pending:[...document.querySelectorAll('#unlocated-site-choice option')].map(e=>e.value).sort()};
      },filters);
      assert.deepEqual([...state.pins,...state.pending].sort(),state.listed);cases.push({filters,...state});
    }
  }
  await page.locator('.earth-map-filters button').click();
  await page.waitForFunction(()=>document.querySelectorAll('#unlocated-site-choice option').length===7);
  await page.locator('#map-unlocated-entry').click();
  await page.locator('#unlocated-site-choice').screenshot({path:join(output,'globe-picker.png')});
  await writeFile(join(output,'cesium-filter-sets.json'),JSON.stringify(cases,null,2)+'\n');
  console.log(JSON.stringify({combinations:cases.length,version:await page.evaluate(()=>Cesium.VERSION)}));
}finally{await browser.close();await host.close();}
