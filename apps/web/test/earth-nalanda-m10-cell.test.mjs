import assert from 'node:assert/strict';
import test from 'node:test';
import {m10Blocks} from '../src/earth/nalanda-m10.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M10 north gallery, sill and covered example cell lead back into the court',()=>{
  const terrain=walkTerrain(m10Blocks);
  const route=[[0,10.4,'open'],[0,8.59,'gateway'],[0,1.35,'open'],
    [-4.85,1.35,'gallery'],[-5.78,1.35,'threshold'],[-6.49,1.35,'cell']];
  for(const [x,z,space] of route)assert.equal(terrain.spaceAt(x,z),space);
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i];
    assert.equal(terrain.obstruction(ax,az,bx,bz),'');
    assert.equal(terrain.obstruction(bx,bz,ax,az),'');
  }
  assert.ok(terrain.ground(-6.49,1.35)>terrain.ground(-4.85,1.35));
  for(const z of [.45,2.25])assert.equal(terrain.obstruction(-5.1,z,-6.3,z),'wall');
  assert.equal(terrain.obstruction(-6.49,1.35,-7.5,1.35),'wall');
  assert.equal(terrain.obstruction(-6.49,1.35,-6.49,3.1),'wall');
  const cover=m10Blocks.find(block=>block.space==='cell');
  assert.ok(cover.solid&&cover.base>terrain.ground(-6.49,1.35)+1.72);
});


test('the north cell back wall meets its soffit across the interior width',()=>{
  const roof=m10Blocks.find(block=>block.space==='cell');
  // Check the two ends and centre of the rear wall underneath the roof.
  const rearX=roof.x-roof.width/2;
  for(const z of [roof.z-1.2,roof.z,roof.z+1.2]){
    const masonry=m10Blocks.filter(b=>b.solid&&b!==roof&&
      Math.abs(b.x-rearX)<b.width/2&&Math.abs(b.z-z)<b.depth/2
    ).sort((a,b)=>a.base-b.base);
    let top=0;
    for(const b of masonry){
      if(b.base<=top+1e-8)top=Math.max(top,b.base+b.height);
    }
    assert.ok(top>=roof.base,'gap between rear masonry and soffit');
  }
});

test('the M10 verandah circuit has one walking level distinct from the open court drainage fall',()=>{
  const t=walkTerrain(m10Blocks);
  const ring=[[-4.65,7.1],[6.55,7.1],[6.55,-7.18],[-4.65,-7.18],[-4.65,7.1]];
  const level=t.ground(...ring[0]);
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[tx,tz]=ring[i];
    assert.equal(t.obstruction(x,z,tx,tz),'');
    assert.equal(t.obstruction(tx,tz,x,z),'');
    for(let n=0;n<=32;n++)assert.equal(t.ground(x+(tx-x)*n/32,z+(tz-z)*n/32),level);
  }
  assert.ok(t.ground(-3,-4)<t.ground(3,4));
  assert.ok(t.ground(-6.49,1.35)>level);
});
