import assert from 'node:assert/strict';
import test from 'node:test';
import {createPracticeApplication} from '../src/practice/application.mjs';
import {createPublicPortalApplication} from '../src/portal-routes.mjs';
import {createChantSession,createChantStore} from '../src/chant/model.mjs';
import {ownedModuleImports} from '../../../tools/cloud-practice/dependencies.mjs';

const origin='https://practice.invalid';
const app=createPracticeApplication();
const request=(path,method='GET')=>new Request(new URL(path,origin),{method});

test('public practice hub leads to the local chant page with a complete browser module graph',async()=>{
 const hub=await createPublicPortalApplication().fetch(request('/zh/practice'));
 assert.match(await hub.text(),/href="\/practice\/chant"/);
 for(const path of ['/practice/chant','/practice/chant/?view=records','/practice/chant?view=community']){
  const response=await app.fetch(request(path));
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-security-policy'),/connect-src 'none'/);
  const html=await response.text();
  assert.match(html,/data-chant-local-only/);
  assert.match(html,/id="chant-add"/);
  assert.match(html,/amitabha-069f49c58610\.jpg/);
  assert.match(html,/id="chant-history/);
  assert.doesNotMatch(html,/id="chant-group-upload"|id="chant-register-form"/);
 }
 const queue=['/practice/chant/client.js'],visited=new Set();
 for(const path of queue){
  if(visited.has(path))continue;
  visited.add(path);
  const response=await app.fetch(request(path));
  assert.equal(response.status,200,path);
  assert.match(response.headers.get('content-type'),/javascript/);
  for(const specifier of ownedModuleImports(await response.text())){
   queue.push(new URL(specifier,new URL(path,origin)).pathname);
  }
 }
 assert.ok(visited.has('/practice/timer-model.js'));
 assert.ok(visited.has('/practice/coordinator.js'));
 const head=await app.fetch(request('/practice/chant','HEAD'));
 assert.equal(await head.text(),'');
 assert.equal((await app.fetch(request('/practice/chant','POST'))).status,405);
 assert.equal(await app.fetch(request('/api/chant/me')),null);
});

test('local chant restores the same count paused and records a finished session at most once',async()=>{
 const kv=new Map(),options={storage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v)},locks:{request:(name,opts,fn)=>fn()}};
 const original=createChantSession({now:()=>1000}),store=createChantStore(options);
 original.start({id:'example',timerEnabled:false});
 original.increment();
 await store.setDraft(original.draft());
 const restored=createChantSession({now:()=>2000}),reopened=createChantStore(options);
 restored.restore(reopened.read().state.draft);
 assert.equal(restored.snapshot().state,'paused');
 assert.equal(restored.snapshot().voices,10);
 restored.resume();
 restored.increment();
 const record=restored.finish();
 await reopened.save(record);
 await reopened.save(record);
 const final=createChantStore(options).read().state;
 assert.equal(final.draft,null);
 assert.deepEqual(final.records,[record]);
 assert.equal(final.records[0].rawGroups,2);
});

test('bundled chant illustration supports conditional and head reads on the normal route',async()=>{
 const app=createPracticeApplication(),url='https://example.invalid/practice/chant/amitabha-069f49c58610.jpg';
 const read=(init={})=>app.fetch(new Request(url,init));
 const first=await read(),bytes=new Uint8Array(await first.arrayBuffer());
 assert.equal(first.status,200);
 assert.equal(first.headers.get('content-type'),'image/jpeg');
 assert.equal(Number(first.headers.get('content-length')),bytes.length);
 assert.deepEqual([...bytes.subarray(0,3)],[255,216,255]);
 const head=await read({method:'HEAD'});assert.equal(head.body,null);
 assert.equal(head.headers.get('etag'),first.headers.get('etag'));
 const unchanged=await read({headers:{'if-none-match':first.headers.get('etag')}});
 assert.equal(unchanged.status,304);assert.equal(unchanged.body,null);
 assert.equal((await read({method:'POST'})).status,405);
});
