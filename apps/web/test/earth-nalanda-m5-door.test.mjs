import assert from 'node:assert/strict';
import test from 'node:test';
import {m5DoorBlocks,m5ExampleBlocks,m5ExamplePath,m5DoorPath,renderM5Door,renderM5Example} from '../src/earth/nalanda-m5-door.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';
import {m5CourtPage} from '../src/earth/nalanda-m5-court.mjs';

test('the interpreted M4 east doorway admits the M5 south verandah on one datum',()=>{
  const terrain=walkTerrain(m5DoorBlocks);
  assert.equal(m5DoorBlocks[0].visitorRadius,.28);
  for(const x of [-.61,0,.61])assert.equal(terrain.obstruction(x,6,x,4),'');
  for(const x of [-.63,.63])assert.equal(terrain.obstruction(x,6,x,4),'wall');
  const route=[[0,8.1],[0,5.1],[0,2.3],[0,-.5],[-2.55,-.5],[0,-.5],[0,5.1],[0,8.1]];
  for(const [i,point] of route.entries()){
    assert.equal(terrain.ground(...point),.12);
    if(i)assert.equal(terrain.obstruction(...route[i-1],...point),'');
  }
  assert.equal(terrain.spaceAt(0,5.1),'gateway');
  assert.equal(terrain.spaceAt(0,-.5),'gallery');
  assert.equal(terrain.spaceAt(-2.55,-.5),'open');
});
test('the existing text guide links the early doorway in the active language',()=>{
  const path='/monastery/earth/sites/DG-28/campus/m5-cells';
  const page=m5CourtPage(new URL('https://local.test'+path+'/court'),path+'/court',path,'en',(_,en)=>en);
  assert.ok(page.body.includes('data-m5-early-walk href="'+path+'/early-door?lang=en"'));
});

test('visitors can cross the open court to the north gallery; the west wall still has just its recorded entrance',()=>{
  const terrain=walkTerrain(m5DoorBlocks);
  assert.equal(terrain.obstruction(0,-.5,-7.35,-.5),'');
  assert.equal(terrain.spaceAt(-4.8,-.5),'open');
  assert.equal(terrain.spaceAt(-7.35,-.5),'gallery');
  for(const x of [-8,-6,-4])assert.equal(terrain.obstruction(x,6,x,4.4),'wall');
});

test('the northern cell hypothesis is opt-in, has a single passable doorway, and preserves the observation walk',()=>{
  const url=new URL('https://local.invalid'+m5DoorPath+'?lang=en&region=asia');
  assert.ok(renderM5Door(url).includes('href="'+m5ExamplePath+'?lang=en&amp;region=asia"'));
  const view=renderM5Example(new URL(m5ExamplePath+'?lang=en&region=asia&note=north-cell-example',url));
  assert.ok(view.includes('No excavated room number'));
  assert.ok(view.includes('href="'+m5DoorPath+'?lang=en&amp;region=asia"'));
  assert.equal(m5DoorBlocks[0].limits[0],-8.6);
  const t=walkTerrain(m5ExampleBlocks);
  for(const z of [.05,.35,.66]){
    assert.equal(t.obstruction(-7.45,z,-10.1,z),'');
    assert.equal(t.obstruction(-10.1,z,-7.45,z),'');
  }
  for(const z of [-.6,1.3])assert.equal(t.obstruction(-7.45,z,-10.1,z),'wall');
  assert.equal(t.spaceAt(-10.1,.35),'cell');
  assert.equal(t.spaceAt(-7.45,.35),'gallery');
});
