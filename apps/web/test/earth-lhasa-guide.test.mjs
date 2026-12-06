import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Lhasa preserves separate heritage components, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-19'));
  assert.equal(record.horizontal.source,null);
  assert.equal(record.horizontal.latitude,null);
  assert.equal(record.horizontal.longitude,null);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-19&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-19"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-19"/);
    const path='/sites/DG-19?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/707-001/);
    assert.match(archive,/707-002/);
    assert.match(archive,/29.65311/);
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-lhasa-periodic-report"/);
    const reading=await(await get(path+'&reading=kangyur-heart')).text();
    assert.match(reading,/<blockquote lang="sa-Latn">tadyathā/);
    assert.match(reading,/data-lhasa-return href="[^"]*region=asia#lhasa-guide"/);
    assert.equal((await get(path+'&reading=kangyur-heart','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=kangyur-heart&reading=kangyur-heart')).text(),/data-lhasa-return/);
  }
});
