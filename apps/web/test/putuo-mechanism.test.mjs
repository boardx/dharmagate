import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {putuoPath} from '../src/earth/putuo-preview.mjs';
import {sites} from '../src/earth/site-directory-data.mjs';

const origin='https://dharmagate.us',missing={fetch:()=>new Response(null,{status:404})};
const app=(preview,host=missing)=>createMonasteryEntry(host,{enabled:true,putuoPreview:preview});
const get=(a,path,options)=>a.fetch(new Request(origin+path,options));
test('prototype is explicitly enabled and does not change existing launches or public directory status',async()=>{
  const off=app(false),on=app(true),archive=putuoPath.slice(0,putuoPath.lastIndexOf('/'));
  assert.equal((await get(off,putuoPath)).status,404);
  assert.doesNotMatch(await(await get(off,archive)).text(),/data-putuo-preview/);
  assert.match(await(await get(on,archive)).text(),/data-putuo-preview/);
  assert.equal(sites.find(s=>s.id==='DG-02').walkUrl,undefined);
  for(const id of ['DG-01','DG-03','DG-61']){
    const path='/monastery/earth/sites/'+id;
    assert.equal(await(await get(on,path)).text(),await(await get(off,path)).text());
  }
  const existing=new Response('retained',{status:401});
  assert.equal(await get(app(true,{fetch:()=>existing}),putuoPath),existing);
  assert.equal((await get(on,putuoPath,{method:'POST'})).status,404);
  assert.equal((await get(on,putuoPath,{headers:{rsc:'1'}})).status,404);
});
test('rendering module and bounded bilingual note routes are independent of external assets',async()=>{
  const a=app(true),r=await get(a,putuoPath+'/walk.js');assert.match(r.headers.get('content-type'),/javascript/);
  const text=await r.text();assert.match(text,/Gate approach/);assert.match(text,/Inner courtyard/);assert.match(text,/function mountCampus/);
  assert.match(await(await get(a,putuoPath+'?note=court&lang=en')).text(),/Pause at the end/);
  assert.doesNotMatch(await(await get(a,putuoPath+'?note=https://example.invalid')).text(),/example.invalid/);
});
