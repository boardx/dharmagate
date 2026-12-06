import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Stokes Valley preserves verified address sources, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-79'));
  assert.equal(record.horizontal.status,'missing');
  assert.equal(record.horizontal.latitude,null);
  assert.equal(record.horizontal.longitude,null);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=oceania&q=DG-79&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-79"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-79"/);
    const path='/sites/DG-79?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/id="source-stokes-cab"/);
    assert.match(archive,/id="source-stokes-teara"/);
    assert.match(archive,/id="source-stokes-navigation"/);
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-stokes-forest-sangha"/);
    const reading=await(await get(path+'&reading=giving')).text();
    assert.match(reading,/<blockquote lang="pi">Saccaṁ/);
    assert.match(reading,/data-stokes-return href="[^"]*region=oceania#stokes-guide"/);
    assert.equal((await get(path+'&reading=giving','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=giving&reading=giving')).text(),/data-stokes-return/);
  }
});
