import assert from 'node:assert/strict';
import test from 'node:test';
import {m11Blocks} from '../src/earth/nalanda-m11.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M11 cell opens to the southern half of the east gallery on both legs',()=>{
  const terrain=walkTerrain(m11Blocks);
  const route=[[6.1,-4.55,'gallery'],[3.52,-4.55,'open'],[3.52,-6.65,'gallery'],
    [3.52,-7.32,'threshold'],[3.52,-8.1,'cell']];
  for(const [x,z,kind] of route)assert.equal(terrain.spaceAt(x,z),kind);
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i];
    assert.equal(terrain.obstruction(ax,az,bx,bz),'');
    assert.equal(terrain.obstruction(bx,bz,ax,az),'');
  }
  for(const x of [2.58,4.45])assert.equal(terrain.obstruction(x,-6.8,x,-7.9),'wall');
  assert.equal(terrain.obstruction(3.52,-8.1,3.52,-9),'wall');
  assert.equal(terrain.obstruction(3.52,-8.1,5,-8.1),'wall');
  assert.equal(terrain.spaceAt(-6.0,3),'open');
});

test('M11 interpreted northern cell opens to the court without replacing the low perimeter',()=>{
  const terrain=walkTerrain(m11Blocks);
  const route=[[0,10.4,'open'],[0,8.1,'gateway'],[0,0,'open'],[-5.15,0,'gallery'],
    [-5.68,0,'threshold'],[-6.45,0,'cell']];
  for(const [x,z,kind] of route)assert.equal(terrain.spaceAt(x,z),kind);
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i];
    assert.equal(terrain.obstruction(ax,az,bx,bz),'');
    assert.equal(terrain.obstruction(bx,bz,ax,az),'');
  }
  for(const z of [-.88,.88])assert.equal(terrain.obstruction(-5.3,z,-6.2,z),'wall');
  assert.equal(terrain.obstruction(-6.45,0,-7.3,0),'wall');
  assert.equal(terrain.obstruction(-6.45,0,-6.45,1.6),'wall');
  assert.equal(terrain.spaceAt(-6,3),'open');
  const perimeter=m11Blocks.find(b=>b.x < -7 && b.depth > 17);
  assert.equal(perimeter.height,.22);
});

test('M11 supports all four corners of each recorded-side pillar base without extending the platform to the north row',()=>{
  const terrain=walkTerrain(m11Blocks);
  const bases=m11Blocks.filter(b=>b.width===.48 && b.depth===.48);
  assert.equal(bases.length,12);
  for(const base of bases){
    for(const sx of [-1,1])for(const sz of [-1,1]){
      assert.equal(terrain.ground(base.x+sx*base.width/2,base.z+sz*base.depth/2),base.base);
    }
    const shaft=m11Blocks.find(b=>b.x===base.x && b.z===base.z && b.width===.26);
    assert.equal(base.base+base.height,shaft.base);
    assert.equal(shaft.base+shaft.height,2.4);
  }
  const route=[[0,7.48],[6.1,7.48],[6.1,-6.32],[3.52,-6.32]];
  for(let i=1;i<route.length;i++){
    assert.equal(terrain.obstruction(...route[i-1],...route[i]),'');
    assert.equal(terrain.obstruction(...route[i],...route[i-1]),'');
    for(let j=0;j<=32;j++){
      const [x,z]=route[i-1],[tx,tz]=route[i];
      assert.equal(terrain.ground(x+(tx-x)*j/32,z+(tz-z)*j/32),bases[0].base);
    }
  }
  assert.ok(terrain.ground(-5,0)<bases[0].base);
});
