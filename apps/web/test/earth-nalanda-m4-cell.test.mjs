import test from 'node:test';
import assert from 'node:assert/strict';
import {m4Blocks} from '../src/earth/nalanda-m4.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M4 north cell opens only through the gallery doorway and is sheltered inside',()=>{
  const terrain=walkTerrain(m4Blocks);
  assert.equal(terrain.spaceAt(-5.1,1),'gallery');
  assert.equal(terrain.spaceAt(-8.25,1),'cell');
  for(const z of [.55,1,1.35]){
    assert.equal(terrain.obstruction(-5.1,z,-8.25,z),'');
    assert.equal(terrain.obstruction(-8.25,z,-5.1,z),'');
  }
  for(const z of [-.6,2.6])assert.equal(terrain.obstruction(-5.1,z,-8.25,z),'wall');
  assert.equal(terrain.obstruction(-8.25,1,-9.6,1),'wall');
  assert.equal(terrain.obstruction(-8.25,1,-8.25,3.5),'wall');
});
