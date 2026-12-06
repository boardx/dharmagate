import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Tam Wua preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-41'));
  assert.equal(record.horizontal.source.href,'https://www.google.com/maps/dir/?api=1&destination=19.5292117,98.0816168');
  assert.equal(record.horizontal.latitude,19.5292117);
  assert.equal(record.horizontal.longitude,98.0816168);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-41&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-41"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-41"/);
    const path='/sites/DG-41?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-tam-wua-history"/);
    const reading=await(await get(path+'&reading=comprehension')).text();
    assert.match(reading,/<blockquote lang="pi">abhikkante/);
    assert.match(reading,/data-tam-wua-return href="[^"]*region=asia#tam-wua-guide"/);
    assert.equal((await get(path+'&reading=comprehension','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=comprehension&reading=comprehension')).text(),/data-tam-wua-return/);
  }
});
