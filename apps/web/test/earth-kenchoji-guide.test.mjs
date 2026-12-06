import test from 'node:test';
import assert from 'node:assert/strict';
import {sites} from '../src/earth/site-directory-data.mjs';
import {globeSiteRecord} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Kenchōji preserves the sourced temple point, without inferred height or 3D access',async()=>{
  const record=globeSiteRecord(sites.find(site=>site.id==='DG-55'));
  assert.equal(record.horizontal.source.href,'https://www.google.com/maps/place/%E5%BB%BA%E9%95%B7%E5%AF%BA/@35.3320288,139.55308,17z/data=!3m1!4b1!4m5!3m4!1s0x601845bbba7c302b:0xab02a71d8991e72!8m2!3d35.3320244!4d139.5552687?hl=ja&shorturl=1');
  assert.equal(record.horizontal.latitude,35.3320244);
  assert.equal(record.horizontal.longitude,139.5552687);
  assert.equal(record.elevation.metres,null);
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&q=DG-55&view=text';
    assert.match(await(await get('?'+query+'&content=guide')).text(),/id="DG-55"/);
    assert.doesNotMatch(await(await get('?'+query+'&walk=available')).text(),/id="DG-55"/);
    const path='/sites/DG-55?'+query;
    const archive=await(await get(path)).text();
    assert.match(archive,/data-visit-type="archive"/);
    assert.match(archive,/id="source-kenchoji-temple"/);
    const reading=await(await get(path+'&reading=heart')).text();
    assert.match(reading,/<blockquote lang="lzh">觀自在/);
    assert.match(reading,/data-kenchoji-return href="[^"]*region=asia#kenchoji-guide"/);
    assert.equal((await get(path+'&reading=heart','HEAD')).body,null);
    assert.doesNotMatch(await(await get(path+'&reading=heart&reading=heart')).text(),/data-kenchoji-return/);
  }
});
