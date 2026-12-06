import assert from 'node:assert/strict';
import test from 'node:test';
import {floorAt,pathsFor,templates} from '../src/earth/builder-layout.mjs';

test('the west route rises between deck edges and stays level over both raised decks',()=>{
  const model=templates.get('foguang-terraces');
  const paths=pathsFor(model);
  const floor=x=>floorAt(model,paths,x,0);
  assert.equal(floor(-19),0);
  assert.ok(Math.abs(floor(-15.75)-.6)<1e-9);
  for(const x of [-12.5,-12.4,-8,-3.5])assert.equal(floor(x),1.2);
  assert.ok(Math.abs(floor(1.2)-2)<1e-9);
  for(const x of [5.9,6,7,9.29,16.5])assert.equal(floor(x),2.8);
  assert.equal(floorAt(model,paths,1.2,4),0);
});
