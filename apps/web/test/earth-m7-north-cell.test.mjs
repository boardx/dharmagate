import test from 'node:test';
import assert from 'node:assert/strict';
import {m7Blocks,m7Path,renderM7} from '../src/earth/nalanda-m7.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('the interpreted M7 north bay can be entered and exited over one explicit threshold',()=>{
  const t=walkTerrain(m7Blocks),path=[[0,12],[0,.25],[-4.2,.25],[-4.975,.25],[-5.68,.25],[-4.975,.25],[-4.2,.25],[0,.25],[0,12]];
  assert.deepEqual(path.map(p=>t.spaceAt(...p)),['open','open','gallery','threshold','cell','threshold','gallery','open','open']);
  for(let i=1;i<path.length;i++)assert.equal(t.obstruction(...path[i-1],...path[i]),'');
  for(const z of [-.29,.79])assert.equal(t.obstruction(-4.2,z,-5.68,z),'wall');
  for(const z of [-.12,.62])assert.equal(t.obstruction(-4.2,z,-5.68,z),'');
  for(const lang of ['zh','en']){
    const html=renderM7(new URL('https://local'+m7Path+'?lang='+lang+'&note=north-cell'));
    assert.ok(html.includes('#stop-north-cell')&&html.includes('1930-34.c10.33')&&html.includes('1929-30.c25'));
  }
});
