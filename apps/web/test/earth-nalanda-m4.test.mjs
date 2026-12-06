import test from 'node:test';
import assert from 'node:assert/strict';
import {m4Blocks} from '../src/earth/nalanda-m4.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M4 west doorway clears a 0.28-unit body on one interpreted floor datum',()=>{
  const terrain=walkTerrain(m4Blocks);
  assert.equal(m4Blocks[0].visitorRadius,.28);
  for(const x of [-.81,0,.81])assert.equal(terrain.obstruction(x,7,x,5),'');
  for(const x of [-.83,.83])assert.equal(terrain.obstruction(x,7,x,5),'wall');
  const route=[[0,8.4],[0,5],[0,0],[0,-4.8],[-2,-4.8],[0,-4.8],[0,0],[0,8.4]];
  for(const [index,point] of route.entries()){
    assert.equal(terrain.ground(...point),.12);
    if(index)assert.equal(terrain.obstruction(...route[index-1],...point),'');
  }
  assert.equal(terrain.spaceAt(0,0),'open');
  for(const z of [5,-4.8])assert.equal(terrain.spaceAt(0,z),'gallery');
});
