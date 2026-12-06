import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Qixia preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-14'));
  assert.equal(record.horizontal.source.href,'https://mapcarta.com/W1243073749');
  assert.equal(record.horizontal.latitude,32.15374);
  assert.equal(record.horizontal.longitude,118.95284);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-14&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-14"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-14"/);
    const path='/sites/DG-14?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-nanjing-qixia"/);
    const reading=await(await get(path+'&reading=middle-treatise')).text();
    assert.match(reading,/<blockquote lang="lzh">衆因縁生法/);
    assert.match(reading,/data-qixia-return href="[^"]*region=asia#qixia-guide"/);
    assert.equal((await get(path+'&reading=middle-treatise','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=middle-treatise&reading=middle-treatise')).text(),/data-qixia-return/);
  }
});
