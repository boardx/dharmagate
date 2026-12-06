import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Nissarana preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-37'));
  assert.equal(record.horizontal.source.href,'https://mapcarta.com/N1571683688');
  assert.equal(record.horizontal.latitude,6.99749);
  assert.equal(record.horizontal.longitude,80.17262);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-37&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-37"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-37"/);
    const path='/sites/DG-37?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-nissarana-monastery"/);
    const reading=await(await get(path+'&reading=postures')).text();
    assert.match(reading,/<blockquote lang="pi">gacchanto/);
    assert.match(reading,/data-nissarana-return href="[^"]*region=asia#nissarana-guide"/);
    assert.equal((await get(path+'&reading=postures','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=postures&reading=postures')).text(),/data-nissarana-return/);
  }
});
