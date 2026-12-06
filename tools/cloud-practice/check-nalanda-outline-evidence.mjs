import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {campusPlanBuildings} from '../../apps/web/src/earth/nalanda-plan-registration.mjs';
import {campusPath} from '../../apps/web/src/earth/nalanda-campus-model.mjs';
import {m1bDimensions} from '../../apps/web/src/earth/nalanda-m1b-dimensions.mjs';

const monasteries=campusPlanBuildings.filter(([id])=>id.startsWith('M'));
assert.equal(monasteries.length,11);
const entry=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const languages=[];
for(const lang of ['zh','en']){
  const get=async path=>{
    const response=await entry.fetch(new Request('https://development.invalid'+path+'?lang='+lang));
    assert.equal(response.status,200);return response.text();
  };
  const campus=await get(campusPath);
  assert.ok(campus.includes('data-footprint-status="unverified"'));
  assert.ok(campus.includes('data-m1b-walk href="'+campusPath+'/m1b?lang='+lang+'"'));
  const page=await get(campusPath+'/m1b');
  for(const row of m1bDimensions){
    assert.ok(page.includes('data-measured-part="'+row.part+'"'));
    assert.ok(page.includes(row.shortFeet+' × '+row.longFeet));
    assert.ok(page.includes((row.longFeet/row.shortFeet).toFixed(3)));
    assert.ok(page.includes('href="'+row.source+'"'));
  }
  assert.ok(!(await get(campusPath+'/m10')).includes('id="m1b-proportions"'));
  languages.push(lang);
}
console.log(JSON.stringify({normalEntryLanguages:languages,buildingCount:monasteries.length,
  planLabelPixels:Object.fromEntries(monasteries),measuredGeographicRings:0,
  m1b:m1bDimensions.map(row=>({part:row.part,shortFeet:row.shortFeet,longFeet:row.longFeet,
    shortMetres:Number((row.shortFeet*.3048).toFixed(4)),longMetres:Number((row.longFeet*.3048).toFixed(4)),longShortRatio:row.longFeet/row.shortFeet,
    source:row.source})),registration:{datum:null,corners:null,offsetBetweenEnvelopes:null}},null,2));
