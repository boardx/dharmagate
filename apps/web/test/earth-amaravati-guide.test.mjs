import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Amaravati preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-63'));
  assert.equal(record.horizontal.source.href,'https://mapcarta.com/W92085180');
  assert.equal(record.horizontal.latitude,51.79221);
  assert.equal(record.horizontal.longitude,-0.52152);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=europe&q=DG-63&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-63"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-63"/);
    const path='/sites/DG-63?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-amaravati-visit"/);
    const reading=await(await get(path+'&reading=metta')).text();
    assert.match(reading,/<blockquote lang="pi">Sukhino va/);
    assert.match(reading,/data-amaravati-return href="[^"]*region=europe#amaravati-guide"/);
    assert.equal((await get(path+'&reading=metta','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=metta&reading=metta')).text(),/data-amaravati-return/);
  }
});
