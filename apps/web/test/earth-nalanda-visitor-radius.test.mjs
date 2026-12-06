import test from 'node:test';
import assert from 'node:assert/strict';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';
import {m1bBlocks} from '../src/earth/nalanda-m1b.mjs';
import {m10Blocks} from '../src/earth/nalanda-m10.mjs';
import {m11Blocks} from '../src/earth/nalanda-m11.mjs';

for(const [id,blocks,metresPerUnit,halfGate,gateZ] of [
  ['M1B',m1bBlocks,.9144,1,26/3/2+1.8],
  ['M10',m10Blocks,3.6576,1.3,209.75/12/2],
  ['M11',m11Blocks,3.6576,1.4,212/12/2]
]){
  test(id+' admits 281 mm clearance and stops at 279 mm on both sides in either direction',()=>{
    assert.ok(Math.abs(blocks[0].visitorRadius*metresPerUnit-.28)<1e-12);
    const terrain=walkTerrain(blocks);
    for(const side of [-1,1]){
      for(const direction of [-1,1]){
        for(const [clearance,expected] of [[.281,''],[.279,'wall']]){
          const x=side*(halfGate-clearance/metresPerUnit);
          assert.equal(terrain.obstruction(x,gateZ+direction,x,gateZ-direction),expected);
        }
      }
    }
  });
}
