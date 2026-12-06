import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Nanhua preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-10'));
  assert.equal(record.horizontal.source.href,'https://mapcarta.com/W300638029');
  assert.equal(record.horizontal.latitude,24.64903);
  assert.equal(record.horizontal.longitude,113.63207);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-10&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-10"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-10"/);
    const path='/sites/DG-10?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-shaoguan-nanhua"/);
    const reading=await(await get(path+'&reading=platform')).text();
    assert.match(reading,/<blockquote lang="lzh">菩提自性/);
    assert.match(reading,/data-nanhua-return href="[^"]*region=asia#nanhua-guide"/);
    assert.equal((await get(path+'&reading=platform','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=platform&reading=platform')).text(),/data-nanhua-return/);
  }
});
