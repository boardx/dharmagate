import assert from 'node:assert/strict';
import test from 'node:test';
import {visitMetricsCore} from '../src/earth/visit-metrics.mjs';

test('UTC closed cohorts, consent, duplicate events, stale tabs and withdrawal',async()=>{
  const core=visitMetricsCore(),day=86400000;
  let now=day*20000,sequence=0;
  function browser(){
    const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
    return core.ledger({now:()=>now,storage,locks:{request:(_k,fn)=>Promise.resolve(fn())},makeId:()=>'anon-'+ ++sequence});
  }
  const a=browser(),b=browser(),c=browser(),off=browser();
  assert.equal(await off.update('enter',null),null);
  const first=await a.update('enable'),other=await b.update('enable');
  await a.update('participate',first.id);
  assert.equal(a.read().participated,false);
  await a.update('enter',first.id);await a.update('participate',first.id);
  const duplicate=await a.update('enter',first.id);
  assert.deepEqual(duplicate,await a.update('participate',first.id));
  await b.update('enter',other.id);
  now+=7*day;await a.update('visit',first.id);const recent=await c.update('enable');
  const observed=()=>[a.read(),b.read(),c.read(),off.read(),a.read()];
  assert.deepEqual(core.totals(observed(),now),{gate:[2,3],participation:[1,2],daySeven:[0,0]});
  now+=day;await b.update('visit',other.id);
  assert.deepEqual(core.totals(observed(),now),{gate:[2,3],participation:[1,2],daySeven:[1,2]});
  await a.update('withdraw',first.id);await a.update('enter',first.id);
  assert.deepEqual(core.totals(observed(),now),{gate:[1,2],participation:[0,1],daySeven:[0,1]});
  const again=await a.update('enable');assert.notEqual(again.id,first.id);
  await a.update('withdraw',first.id);assert.deepEqual(a.read(),again);assert.ok(recent);
});
