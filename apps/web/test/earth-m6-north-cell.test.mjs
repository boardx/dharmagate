import test from 'node:test';
import assert from 'node:assert/strict';
import {m6Blocks,m6Path,renderM6} from '../src/earth/nalanda-m6.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('M6 north gallery serves one interpreted doorway clear of the existing posts and shrines',()=>{
  const t=walkTerrain(m6Blocks),path=[[0,12],[0,3],[-5.9,3],[-6.95,3],[-7.98,3],[-6.95,3],[-5.9,3],[0,3],[0,12]];
  assert.deepEqual(path.map(p=>t.spaceAt(...p)),['open','open','gallery','threshold','cell','threshold','gallery','open','open']);
  for(let i=1;i<path.length;i++)assert.equal(t.obstruction(...path[i-1],...path[i]),'');
  for(const z of [2.51,3.49])assert.equal(t.obstruction(-5.9,z,-7.98,z),'wall');
  for(const z of [2.7,3.3])assert.equal(t.obstruction(-5.9,z,-7.98,z),'');
  for(const lang of ['zh','en']){
    const html=renderM6(new URL('https://local'+m6Path+'?lang='+lang+'&note=north-cell'));
    assert.ok(html.includes('#stop-north-cell')&&html.includes('21765.pdf'));
  }
});

test('M6 brings visitors around the eight-sided northwest well from the west gate to the north verandah',()=>{
  const terrain=walkTerrain(m6Blocks);
  const rim=m6Blocks.filter(b=>b.part==='m6-well-rim');
  assert.equal(rim.length,8);
  for(let i=0;i<8;i++){
    const dx=Math.cos(i*Math.PI/4),dz=Math.sin(i*Math.PI/4);
    assert.equal(terrain.obstruction(-3.15+dx*1.15,4.25+dz*1.15,-3.15,4.25),'wall');
  }
  const path=[[0,10],[0,6.5],[0,4.25],[-1.9,4.25],[-1.9,3],[-5.9,3],[-7.98,3]];
  for(let i=1;i<path.length;i++){
    assert.equal(terrain.obstruction(...path[i-1],...path[i]),'');
    assert.equal(terrain.obstruction(...path[i],...path[i-1]),'');
  }
  for(const z of [-6.5,6.5])assert.equal(terrain.spaceAt(0,z),'gallery');
  assert.equal(terrain.spaceAt(-1.9,4.25),'open');
});
