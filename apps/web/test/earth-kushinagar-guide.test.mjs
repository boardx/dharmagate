import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Kushinagar preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-27'));
  assert.equal(record.horizontal.source.href,'https://www.nma.gov.in/showfile.php?lang=1&level=2&lid=1741&ls_id=1428&nma_type=0');
  assert.equal(record.horizontal.latitude,26.739155556);
  assert.equal(record.horizontal.longitude,83.890525);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-27&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-27"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-27"/);
    const path='/sites/DG-27?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-kushinagar-district"/);
    const reading=await(await get(path+'&reading=final-instruction')).text();
    assert.match(reading,/<blockquote lang="pi">vayadhammā/);
    assert.match(reading,/data-kushinagar-return href="[^"]*region=asia#kushinagar-guide"/);
    assert.equal((await get(path+'&reading=final-instruction','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=final-instruction&reading=final-instruction')).text(),/data-kushinagar-return/);
  }
});
