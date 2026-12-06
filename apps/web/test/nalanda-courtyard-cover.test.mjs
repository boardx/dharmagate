import test from 'node:test';
import assert from 'node:assert/strict';
import {walkTerrain,campusBlocks,campusStops} from '../src/earth/nalanda-campus-model.mjs';

test('M9 cover follows the eave and sill instead of changing at the observation bounds',()=>{
  const terrain=walkTerrain(campusBlocks);
  const route=[
    [1.6,2.04,'open'],[2.2,2.04,'gateway'],[6.2,2.04,'open'],
    [6.2,.3,'gallery'],[6.2,-.95,'gallery'],[10,-.95,'threshold'],[11.5,-.95,'cell']
  ];
  const court=campusStops.find(stop=>stop.id==='m9-court');
  assert.ok(court.bounds[2]<=.30 && court.bounds[3]>=.30);
  for(const points of [route,[...route].reverse()]){
    let previous=points[0];
    for(const [x,z,space] of points){
      assert.equal(terrain.spaceAt(x,z),space);
      assert.equal(terrain.obstruction(previous[0],previous[1],x,z),'');
      previous=[x,z];
    }
  }
  assert.equal(terrain.spaceAt(6.2,.37),'open');
});
