import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startGlobePreview} from './globe-preview.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';
import {regions,contentTypes,walkStatuses,ranks} from '../../apps/web/src/earth/directory-filters.mjs';

const [build,output]=process.argv.slice(2);
assert.ok(build&&output,'Specify the local Cesium build and output directory');
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await startGlobePreview({build});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const page=await browser.newPage();
const unknown=sites.filter(s=>!s.position).map(s=>s.id).sort();
const cases=[],visits=[];
try{
  await mkdir(output,{recursive:true});
  for(const lang of ['zh','en']){
    for(const region of ['',...regions.keys()])for(const content of ['',...contentTypes.keys()]){
      for(const walk of ['',...walkStatuses.keys()])for(const rank of ['',...ranks.keys()]){
        const params=new URLSearchParams({lang});
        for(const [k,v] of Object.entries({region,content,walk,rank}))if(v)params.set(k,v);
        await page.goto(server.origin+'/preview/globe?'+params);
        await page.locator('.earth-map-filters').waitFor();
        const view=await page.evaluate(async query=>{
          const html=await(await fetch('/monastery/earth?'+query)).text();
          const doc=new DOMParser().parseFromString(html,'text/html');
          const ids=(root,selector,attr)=>[...root.querySelectorAll(selector)].map(e=>e.getAttribute(attr)).sort();
          const pins=[];
          for(const marker of document.querySelectorAll('#flat-map-svg [data-origin-site]')){
            if(marker.hasAttribute('aria-expanded')){
              marker.dispatchEvent(new Event('click'));
              pins.push(...ids(document,'#earth-cluster-sites button[data-site]','data-site'));
              marker.dispatchEvent(new Event('click'));
            }else pins.push(marker.dataset.originSite);
          }
          return {directory:ids(doc,'#directory-results li[id]','id'),mapList:ids(document,'#sites button[data-site]','data-site'),
            pins:pins.sort(),unlocated:ids(document,'#unlocated-site-choice option','value'),
            count:document.getElementById('count').textContent,entry:!document.getElementById('map-unlocated-entry').hidden};
        },params.toString());
        assert.deepEqual(view.mapList,view.directory);
        assert.deepEqual([...view.pins,...view.unlocated].sort(),view.directory);
        assert.deepEqual(view.unlocated,view.directory.filter(id=>unknown.includes(id)));
        assert.equal(view.entry,view.unlocated.length>0);
        assert.ok(view.count.startsWith(view.directory.length+' / '+sites.length));
        assert.ok(view.count.includes(lang==='en'?view.pins.length+' mapped, '+view.unlocated.length+' unlocated':'可定位 '+view.pins.length+' 处，待定位 '+view.unlocated.length+' 处'));
        cases.push({lang,region,content,walk,rank,...view});
      }
    }
    for(const id of unknown){
      await page.goto(server.origin+'/preview/globe?lang='+lang+'&q='+id);
      await page.locator('.earth-map-filters').waitFor();
      const jump=page.locator('#map-unlocated-entry'),picker=page.locator('#unlocated-site-choice');
      await jump.focus();await page.keyboard.press('Enter');
      assert.equal(await picker.evaluate(e=>document.activeElement===e),true);
      await picker.selectOption(id);
      await page.locator('#unlocated-sites button').click();
      await page.locator('[data-site-archive="'+id+'"]').click();
      assert.equal(new URL(page.url()).pathname,'/monastery/earth/sites/'+id);
      await page.locator('[data-map-return]').click();
      await page.locator('.earth-map-filters').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('q'),id);
      assert.equal(await picker.inputValue(),id);
      assert.equal(await picker.evaluate(e=>document.activeElement===e),true);
      visits.push({lang,id,focus:await picker.getAttribute('id')});
    }
  }
  await writeFile(join(output,'filter-sets.json'),JSON.stringify({unknown,visits,cases},null,2)+'\n');
  console.log(JSON.stringify({sites:sites.length,unknown,cases:cases.length,archiveReturns:visits.length}));
}finally{await browser.close();await server.close();}
