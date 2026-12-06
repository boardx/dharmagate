import test from 'node:test';
import assert from 'node:assert/strict';
import {rankedSiteIds} from '../src/earth/site-directory-data.mjs';
import {routeStops,routeNotesHref} from '../src/earth/walk-text-route.mjs';
import {siteSources} from '../src/earth/site-evidence.mjs';
import {routeEvidence} from '../src/earth/route-evidence.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const get=path=>app.fetch(new Request('https://local.invalid'+path));
const escape=text=>text.replaceAll('&','&amp;').replaceAll("'",'&#39;');

test('text mode renders every observation in both languages and returns to its exact originating stop',async()=>{
  let count=0;
  for (const id of [...rankedSiteIds,'DG-28']) {
    const notes=routeStops(id), evidence=routeEvidence(id);
    assert.ok(siteSources[id].some(source=>source.id===evidence.sourceId),id);
    for(const stop of notes) for (const [at,lang] of ['zh','en'].entries()) {
      const target=routeNotesHref(id,stop.area,stop.index,lang,{q:'中文 & text'});
      const response=await get(target), html=await response.text();
      assert.equal(response.status,200);
      assert.ok(!html.includes('<script'));
      assert.ok(html.includes(escape(stop.name[at])), target);
      assert.ok(html.includes(escape(stop.note[at])),target);
      const back=html.match(/data-return-stop href="([^"]+)"/)[1].replaceAll('&amp;','&');
      const url=new URL(back,'https://local.invalid');
      assert.equal(url.searchParams.get('q'),'中文 & text');
      assert.equal(url.hash,'#'+stop.anchor);
      assert.equal(url.searchParams.get('lang'),lang);
      assert.ok((await (await get(back)).text()).includes('id="'+stop.anchor+'"'),back);
      if(id==='DG-01') assert.equal(url.searchParams.get('point'),({foothill:'baoguo','mid-slope':'wannian',summit:'huazang'})[stop.area]);
      count++;
    }
  }
  assert.equal(count,66);
});

test('unrecognized sites retain host 404; invalid or duplicated stop on an existing route returns to its first stop',async()=>{
  assert.equal((await get('/monastery/earth/sites/DG-02/route-notes')).status,404);
  const html=await (await get('/monastery/earth/sites/DG-28/route-notes?lang=en&area=campus&stop=2&stop=4')).text();
  assert.ok(html.includes('#stop-temple-3'));
  const path='/monastery/earth/sites/DG-52/route-notes';
  for(const status of [200,401,403,500]) {
    const prior=new Response('existing',{status});
    const host=createMonasteryEntry({fetch:()=>prior},{enabled:true});
    assert.equal(await host.fetch(new Request('https://local.invalid'+path)),prior);
  }
});

test('the three local first-visit routes keep stop-to-stop clearance, gate openings and solid landmarks',async()=>{
  const {firstVisitLayout}=await import('../src/earth/first-visit.mjs');
  const {campusObstruction}=await import('../src/earth/nalanda-campus-model.mjs');
  for (const [id,area] of [['DG-01','foothill'],['DG-01','mid-slope'],['DG-01','summit'],['DG-23','intro-walk'],['DG-61','walk']]) {
    const {blocks,stops}=firstVisitLayout(id,area);
    const sweep=(a,b,c,d)=>campusObstruction(a,b,c,d,blocks);
    assert.equal(sweep(0,12,0,stops[0].z),'');
    assert.equal(sweep(0,stops[0].z,0,stops[1].z),'');
    assert.equal(sweep(0,stops[1].z,2,stops[1].z),'wall'); // solid sign
    if(id==='DG-01'){
      assert.equal(sweep(0,-7,0,-9),'');
      assert.equal(sweep(1.7,-7,1.7,-9),'wall');
    } else if (id==='DG-23') {
      assert.equal(sweep(-2,stops[1].z,-4,stops[1].z),'wall'); // education-campus frontage
      assert.equal(sweep(-2,4,-5,4),'wall'); // terrace edge
    } else {
      assert.equal(sweep(0,7,-6,7),'wall'); // planted field edge
    }
  }
});

test('the Deer Park centreline joins every curved surface and has reachable recovery targets',async()=>{
  const {firstVisitLayout}=await import('../src/earth/first-visit.mjs');
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const {routeToSafeStop}=await import('../src/earth/walk-recovery.mjs');
  const {stops,blocks}=firstVisitLayout('DG-71','intro-walk'),path=stops[0].canyonPath,terrain=walkTerrain(blocks);
  assert.ok(Math.abs(path.at(-1)[3]-421)<.01);
  for(let i=0;i<path.length;i++){
    const [x,z,h]=path[i];
    assert.ok(Math.abs(terrain.ground(x,z)-h)<1e-7);
    if(i)assert.equal(terrain.obstruction(path[i-1][0],path[i-1][1],x,z),'');
  }
  for(const i of [8,29,43,60]){
    const [x,z]=path[i],route=routeToSafeStop(x,z,stops,terrain,path);
    assert.ok(route.site.stop===stops[0] || route.site.stop===stops[1]);
    assert.equal(terrain.obstruction(x,z,route.aim.x,route.aim.z),'');
  }
});
