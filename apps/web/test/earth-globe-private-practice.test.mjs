import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
const url='https://development.invalid/preview/globe/globe-practice-client.js';
test('globe private practice fills only a missing module and retains host session and protected responses',async()=>{
 for(const [status,headers,replace] of [[404,{},true],[200,{},false],[403,{},false],[404,{'set-cookie':'local=1'},false]]){
  const base={fetch:()=>new Response('host module',{status,headers})};
  const app=createMonasteryEntry(base,{enabled:true});
  const response=await app.fetch(new Request(url),{});
  const body=await response.text();
  if(replace){
   assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^text\/javascript/);
   const mod=await import('data:text/javascript;base64,'+Buffer.from(body.replace('/practice/timer-model.js',new URL('../src/practice/timer.mjs',import.meta.url).href)).toString('base64'));
   assert.equal(typeof mod.mountGlobePractice,'function');
   assert.equal(await (await app.fetch(new Request(url,{method:'HEAD'}),{})).text(),'');
  }else{assert.equal(response.status,status);assert.equal(body,'host module')}
 }
});
