import test from 'node:test';
import assert from 'node:assert/strict';
import {streamCampusDetails} from '../src/earth/nalanda-stream.mjs';
import {walkDetail} from '../src/earth/walk-chunks.mjs';

test('a late M9 response cannot revive a departed region or replace its current request',async t=>{
  const retry={},status={},panel={querySelector:selector=>selector==='button'?retry:status};
  const originalDocument=globalThis.document;
  globalThis.document={documentElement:{lang:'en'},getElementById:id=>id==='campus-stream-state'?panel:{src:'https://example.test/campus/model.mjs'}};
  t.after(()=>{if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;});
  const requests=[];
  t.mock.method(globalThis,'fetch',(_url,options)=>new Promise(resolve=>requests.push({resolve,signal:options.signal})));
  const chunk={id:'m9',near:[{id:'wall'}],bounds:[0,1,0,1],farLimit:10.5};
  let repaints=0;
  const stream=streamCampusDetails({focus(){}},()=>{repaints++;});t.after(()=>stream.reset());
  const select=z=>stream.select(chunk,walkDetail(chunk,.5,z,stream.previous('m9','far')));
  const response=color=>({ok:true,json:async()=>({id:'m9',surfaces:[[color,'brick']]})});
  const settle=()=>new Promise(resolve=>setImmediate(resolve));

  assert.equal(select(5.9),'far');
  assert.equal(select(6.4),'far');assert.equal(requests.length,1);assert.ok(!requests[0].signal.aborted);
  assert.equal(select(12),'off');assert.ok(requests[0].signal.aborted);
  select(5.9);assert.equal(requests.length,2);
  requests[0].resolve(response([1,0,0]));await settle();
  assert.equal(repaints,0);assert.equal(stream.parts('m9'),undefined);
  requests[1].resolve({ok:false});await settle();
  select(6.7);assert.equal(retry.hidden,false);assert.equal(requests.length,2);
  retry.onclick();select(6.7);retry.onclick();select(6.7);assert.equal(requests.length,3);
  requests[2].resolve(response([0,1,0]));await settle();
  assert.deepEqual(stream.parts('m9')[0].color,[0,1,0]);assert.equal(select(6.8),'near');
  assert.equal(select(12),'off');assert.equal(stream.parts('m9'),undefined);
  select(5.9);stream.reset();requests[3].resolve(response([1,0,0]));await settle();
  assert.equal(stream.parts('m9'),undefined);assert.equal(panel.hidden,true);
});
