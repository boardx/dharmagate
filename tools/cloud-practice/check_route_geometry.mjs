// Exercise the same terrain and circular-body collision checks used in the browser.
import assert from 'node:assert/strict';
import {campusBlocks,campusStops,walkTerrain} from '../../apps/web/src/earth/nalanda-campus-model.mjs';
import {firstVisitLayout} from '../../apps/web/src/earth/first-visit.mjs';
import {routeEvidence} from '../../apps/web/src/earth/route-evidence.mjs';
import {gardenPath} from '../../apps/web/src/earth/bodh-gaya-garden.mjs';
import {canyonPath} from '../../apps/web/src/earth/deer-park-canyon.mjs';
import {forestTrail} from '../../apps/web/src/earth/tushita-forest.mjs';
import {siteSources} from '../../apps/web/src/earth/site-evidence.mjs';

const routes={'DG-25':gardenPath,'DG-30':forestTrail,'DG-71':canyonPath,
  'DG-28':[[0,12],[0,7],[0,2.1],[6,2.1],[6,-.85],[11.2,-.85],[6,-.85],[6,2.1],[0,2.1],[0,-8]]};
const sites=['DG-01','DG-23','DG-24','DG-25','DG-28','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71'];
for(const site of sites){
  const {blocks,stops}=site==='DG-28'?{blocks:campusBlocks,stops:campusStops}:firstVisitLayout(site,site==='DG-01'?'foothill':undefined);
  const terrain=walkTerrain(blocks);
  const path=routes[site]||[[0,12],...stops.map(stop=>[0,stop.z])];
  const evidence=routeEvidence(site);
  const source=siteSources[site].find(row=>row.id===evidence.sourceId);
  assert.ok(source?.href.startsWith('https://'),site);
  const seen=new Set(),heights=[],sideContacts={};
  let distance=0;
  for(let i=1;i<path.length;i++){
    let [x,z]=path[i-1];
    const [endX,endZ]=path[i];
    const length=Math.hypot(endX-x,endZ-z);
    const n=Math.max(1,Math.ceil(length/.20)),dx=(endX-x)/n,dz=(endZ-z)/n;
    distance+=length;
    for(let j=0;j<n;j++){
      const reason=terrain.obstruction(x,z,x+dx,z+dz);
      assert.equal(reason,'',site+' route '+i+' '+JSON.stringify([x,z]));
      x+=dx;z+=dz;
      heights.push(terrain.ground(x,z));
      for(const stop of stops){
        const [w,e,north,s]=stop.bounds;
        if(x>=w&&x<=e&&z>=north&&z<=s)seen.add(stop.id);
      }
      if((i===1 || i===Math.ceil(path.length/2) || i===path.length-1) && j===n-1 && length>0){
        for(const dir of [-1,1]){
          let priorX=x,priorZ=z;
          for(let offset=.5;offset<=80;offset+=.5){
            const toX=x+offset*dir*dz*n/length,toZ=z-offset*dir*dx*n/length;
            const result=terrain.obstruction(priorX,priorZ,toX,toZ);
            if(result){sideContacts[result]??={from:[priorX,priorZ],toward:[toX,toZ]};break;}
            priorX=toX;priorZ=toZ;
          }
        }
      }
    }
  }
  if(site==='DG-25'){
    const [x,z]=path.at(-1);
    const encounter=terrain.obstruction(x,z,x,-55);
    assert.equal(encounter,'wall','The low garden rail should block walking beyond the observation point');
    sideContacts.wall={from:[x,z],toward:[x,-55],feature:'garden rail'};
  }
  assert.deepEqual([...seen].sort(),stops.map(s=>s.id).sort(),site);
  assert.ok(Object.keys(sideContacts).length,site+' no side collision recorded');
  console.log(JSON.stringify({site,model:evidence.localGeometry,source:source.href,orientation:evidence.orientation,stops:[...seen],
    geometryScope:evidence.boundary,modelMetres:+distance.toFixed(2),elevationRange:[Math.min(...heights),Math.max(...heights)],segments:path.length-1,samples:heights.length,sideContacts}));
}
