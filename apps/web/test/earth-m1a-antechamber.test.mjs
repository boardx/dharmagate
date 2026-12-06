import test from 'node:test';
import assert from 'node:assert/strict';
import {m1aBlocks} from '../src/earth/nalanda-m1a.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M1A north entrance connects a supported covered antechamber to the verandah and court',()=>{
  const t=walkTerrain(m1aBlocks);
  assert.deepEqual([9,7,5.3,2].map(z=>t.spaceAt(0,z)),['open','gateway','gallery','open']);
  for(let i=0;i<=70;i++)assert.equal(t.ground(0,9-i/10),.12);
  assert.equal(t.obstruction(0,9,0,2),'');
  assert.equal(t.obstruction(0,2,0,9),'');
  // Wing walls have a 2.56-unit clear opening for the 0.28-unit visitor.
  for(const sign of [-1,1]){
    for(const [a,b] of [[9,6.3],[6.3,9]]){
      assert.equal(t.obstruction(sign*.99,a,sign*.99,b),'');
      assert.equal(t.obstruction(sign*1.01,a,sign*1.01,b),'wall');
    }
  }
  const cover=m1aBlocks.find(b=>b.space==='gateway');
  const posts=m1aBlocks.filter(b=>b.base===1.5 && b.width===.20);
  assert.equal(posts.length,4);
  for(const p of posts){
    const wing=m1aBlocks.find(b=>b.x===p.x && b.height===p.base && Math.abs(b.z-p.z)<=b.depth/2);
    assert.ok(wing);
    assert.equal(p.base+p.height,cover.base);
    assert.ok(Math.abs(p.x-cover.x)+p.width/2<=cover.width/2+1e-8);
    assert.ok(Math.abs(p.z-cover.z)+p.depth/2<=cover.depth/2+1e-8);
  }
});
