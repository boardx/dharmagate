import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=async(path,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth'+path,{method}));

test('Zhongnan temple guides are searchable independently of the walk and do not invent coordinates',async()=>{
  for(const lang of ['en','zh']){
    const base='lang='+lang+'&region=asia&q=DG-03&view=text';
    assert.match(await(await get('?'+base+'&content=guide')).text(),/id="DG-03"/);
    assert.doesNotMatch(await(await get('?'+base+'&walk=available')).text(),/id="DG-03"/);
    const path='/sites/DG-03?'+base;
    const record=await(await get(path)).text();
    assert.match(record,/data-visit-type="text"/);
    assert.doesNotMatch(record,/id="first-walk"/);
    for(const key of ['xian-caotang-tower','shaanxi-caotang','xian-jingye']){
      assert.ok(record.includes('id="source-'+key+'"'));
    }
    for(const place of ['caotang','jingye']){
      const reading=await(await get(path+'&reading='+place)).text();
      assert.match(reading,/<blockquote lang="lzh">/);
      assert.ok(reading.includes('#zhongnan-'+place+'"'));
      assert.equal(await(await get(path+'&reading='+place,'HEAD')).text(),'');
    }
    assert.doesNotMatch(await(await get(path+'&reading=caotang&reading=jingye')).text(),/data-zhongnan-return/);
  }
});
