import assert from 'node:assert/strict';
import test from 'node:test';
import {totals} from './account-practice-records.mjs';
test('overlap and repetitions count once within each period, while confirmed recitations use their own unit',()=>{
  const minute=60000,monday=Date.UTC(2026,10,30);
  const interval=(a,b)=>({kind:'sit',start:monday+a*minute,finish:monday+b*minute});
  const voice=(at,amount)=>({kind:'chant',start:monday+at*minute,amount});
  const rows=[interval(-12,2),voice(-1,10),interval(0,3),interval(0,3),interval(3,5),voice(5,20),interval(8,9)];
  assert.deepEqual(totals(rows,monday,monday+5*minute),{seconds:300,voices:0});
  assert.deepEqual(totals(rows,monday,monday+10*minute),{seconds:360,voices:20});
  assert.deepEqual(totals(rows,0,monday+10*minute),{seconds:1080,voices:30});
});
