import test from 'node:test';
import assert from 'node:assert/strict';
import {m1bBlocks} from '../src/earth/nalanda-m1b.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M1B courtyard entrance remains distinct from the inward-facing northern cell door',()=>{
  const t=walkTerrain(m1bBlocks);
  const path=[[0,9],[0,0],[0,5.03],[2.3,5.03],[2.3,6.14],[2.3,7.55]];
  for(const [i,p] of path.entries()){
    if(!i)continue;
    assert.equal(t.obstruction(...path[i-1],...p),'');
    assert.equal(t.obstruction(...p,...path[i-1]),'');
  }
  assert.equal(t.spaceAt(0,0),'open');
  assert.equal(t.spaceAt(2.3,5.03),'gallery');
  assert.equal(t.spaceAt(2.3,6.14),'threshold');
  assert.equal(t.spaceAt(2.3,7.55),'cell');
  assert.equal(t.obstruction(0,7.55,2.3,7.55),'wall');
  for(const x of [1.5,3.15])assert.equal(t.obstruction(x,5.45,x,6.85),'wall');
  assert.equal(t.obstruction(2.3,7.55,2.3,9.4),'wall');
});

test('M1B keeps the approach level and applies the scaled visitor radius at the room and colonnade',()=>{
  const t=walkTerrain(m1bBlocks);
  const floor=t.ground(0,0);
  for(const [x,z] of [[0,12],[0,9],[0,6.15],[0,6.10],[3.45,0],[2.3,5.03],[2.3,6.14],[2.3,7.55]]){
    assert.equal(t.ground(x,z),floor);
  }
  const metresPerUnit=3*.3048;
  for(const side of [-1,1]){
    for(const [metres,expected] of [[.281,''],[.279,'wall']]){
      const gap=metres/metresPerUnit;
      const doorX=2.3+side*(.65-gap);
      const postX=2.5+side*(.10+gap);
      for(const direction of [-1,1]){
        assert.equal(t.obstruction(doorX,6.14-direction*.55,doorX,6.14+direction*.55),expected);
        assert.equal(t.obstruction(postX,-direction*.8,postX,direction*.8),expected);
      }
    }
  }
});
