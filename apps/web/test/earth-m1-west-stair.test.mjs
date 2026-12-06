import test from 'node:test';
import assert from 'node:assert/strict';
import {m1Blocks} from '../src/earth/nalanda-m1.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M1 follows the documented west stair proportions, with a continuous floor through the gate and galleries',()=>{
  const t=walkTerrain(m1Blocks);
  const stair=m1Blocks.filter(b=>b.part==='m1-west-stair');
  assert.equal(stair.length,3);
  assert.ok(stair.every(b=>b.width===3.2));
  const edges=stair.flatMap(b=>[b.z-b.depth/2,b.z+b.depth/2]);
  assert.ok(Math.abs(Math.max(...edges)-Math.min(...edges)-3.8)<1e-9);
  const route=[[0,10],[0,4.95],[0,3.4],[0,-1],[-5,-1]];
  for(let i=1;i<route.length;i++){
    assert.equal(t.obstruction(...route[i-1],...route[i]),'');
    assert.equal(t.obstruction(...route[i],...route[i-1]),'');
  }
  for(const [x,z] of route.slice(1))assert.equal(t.ground(x,z),.18);
  for(const side of [-1,1]){
    // With a .28-unit radius and 1.20-unit half opening, the centre must stay inside .92.
    assert.equal(t.obstruction(side*.91,5.8,side*.91,4.3),'');
    assert.equal(t.obstruction(side*.93,5.8,side*.93,4.3),'wall');
  }
});
