import test from 'node:test';
import assert from 'node:assert/strict';
import {m8Blocks} from '../src/earth/nalanda-m8.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M8 doorway separates open court, covered galleries and enclosed north cell',()=>{
  const t=walkTerrain(m8Blocks);
  for(const [x,z,space] of [[0,1,'open'],[-6.3,1,'gallery'],[-7.15,1,'threshold'],
    [-7.8,1,'cell'],[-9.5,1,'cell'],[6.1,1,'gallery'],[0,10,'gateway'],[0,6,'gateway']]){
    assert.equal(t.spaceAt(x,z),space);
  }
  assert.equal(t.obstruction(-6.3,1,-9.5,1),'');
  assert.equal(t.obstruction(-9.5,1,-6.3,1),'');
  assert.equal(t.obstruction(-6.3,2.7,-9.5,2.7),'wall');
});
test('north cell roof rests on its back wall, both side walls and entrance lintel',()=>{
  const roof=m8Blocks.find(p=>p.space==='cell');
  const back=m8Blocks.find(p=>p.x===-10.65);
  const sides=m8Blocks.filter(p=>p.width===3.7&&p.depth===.32);
  assert.equal(sides.length,2);
  for(const support of [back,...sides,m8Blocks.find(p=>p.space==='threshold')]){
    assert.equal(support.base+support.height,roof.base);
    assert.ok(Math.abs(support.x-roof.x)<(roof.width+support.width)/2);
    assert.ok(Math.abs(support.z-roof.z)<(roof.depth+support.depth)/2);
  }
});
