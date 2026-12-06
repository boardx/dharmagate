import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Boudhanath preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-33'));
  assert.equal(record.horizontal.source.href,'https://whc.unesco.org/en/list/121/maps/');
  assert.equal(record.horizontal.latitude,27.721111111);
  assert.equal(record.horizontal.longitude,85.364166667);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-33&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-33"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-33"/);
    const path='/sites/DG-33?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-boudha-tourism"/);
    const reading=await(await get(path+'&reading=stupa')).text();
    assert.match(reading,/<blockquote lang="pi">Cattārome/);
    assert.match(reading,/data-boudha-return href="[^"]*region=asia#boudha-guide"/);
    assert.equal((await get(path+'&reading=stupa','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=stupa&reading=stupa')).text(),/data-boudha-return/);
  }
});
