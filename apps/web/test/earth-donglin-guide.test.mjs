import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Donglin preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-07'));
  assert.equal(record.horizontal.source.href,'https://mapcarta.com/N683785686');
  assert.equal(record.horizontal.latitude,29.60112);
  assert.equal(record.horizontal.longitude,115.94407);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-07&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-07"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-07"/);
    const path='/sites/DG-07?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-jiangxi-donglin"/);
    const reading=await(await get(path+'&reading=amitabha')).text();
    assert.match(reading,/<blockquote lang="lzh">從是西方/);
    assert.match(reading,/data-donglin-return href="[^"]*region=asia#donglin-guide"/);
    assert.equal((await get(path+'&reading=amitabha','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=amitabha&reading=amitabha')).text(),/data-donglin-return/);
  }
});
