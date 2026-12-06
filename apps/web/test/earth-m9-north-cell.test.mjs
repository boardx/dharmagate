import test from 'node:test';
import assert from 'node:assert/strict';
import {campusBlocks,campusStops,walkTerrain} from '../src/earth/nalanda-campus-model.mjs';

test('a north-row room opens south onto M9 gallery and keeps the old east doorway and closed bays',()=>{
  const t=walkTerrain(campusBlocks);
  const points=[[3.95,2],[3.95,-1],[3.95,-3.15],[3.95,-4.55],[3.95,-3.15],[3.95,-1],[10,-1],[11.6,-1]];
  assert.deepEqual(points.map(p=>t.spaceAt(...p)),['open','gallery','threshold','cell','threshold','gallery','threshold','cell']);
  for(let i=1;i<points.length;i++)assert.equal(t.obstruction(...points[i-1],...points[i]),'');
  for(const x of [3.4,4.5,5.9,8.55])assert.equal(t.obstruction(x,-2,x,-4.55),'wall');
  assert.equal(campusStops.findIndex(s=>s.id==='cell'),3);
  assert.ok(campusStops.at(-1).source.url.endsWith('/21777.pdf'));
});
