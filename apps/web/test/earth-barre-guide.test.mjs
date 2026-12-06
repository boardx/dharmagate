import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Barre IMS preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-73'));
  assert.equal(record.horizontal.source.href,'https://www.dharma.org/wp-content/uploads/IMS_directions_RC-FR_2021.pdf');
  assert.equal(record.horizontal.latitude,42+27.07/60);
  assert.equal(record.horizontal.longitude,-(72+7.47/60));
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=north-america&q=DG-73&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-73"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-73"/);
    const path='/sites/DG-73?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-ims-retreat"/);
    const reading=await(await get(path+'&reading=goodwill')).text();
    assert.match(reading,/<blockquote lang="pi">Mettañca/);
    assert.match(reading,/data-barre-return href="[^"]*region=north-america#barre-guide"/);
    assert.equal((await get(path+'&reading=goodwill','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=goodwill&reading=goodwill')).text(),/data-barre-return/);
  }
});
