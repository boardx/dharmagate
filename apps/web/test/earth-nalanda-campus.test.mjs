import test from 'node:test';
import assert from 'node:assert/strict';
import {campusPath,campusBlocks,campusStops,campusObstruction} from '../src/earth/nalanda-campus-model.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('campus collision rejects wall crossings along the full step and admits the two open thresholds', () => {
  const check = (...coordinates) => campusObstruction(...coordinates,campusBlocks);
  assert.equal(check(0,0,5,0),'wall');  // western courtyard wall
  assert.equal(check(0,2,4,2),'');       // west gate
  assert.equal(check(4,2,4,-1),'');      // courtyard into gallery, between the columns
  assert.equal(check(4,-1,12,-1),'');    // along gallery, across cell doorway
  assert.equal(check(8,-2.5,12,-2.5),'wall');
  assert.equal(check(12,-1,14,-1),'wall'); // far cell wall
  assert.equal(check(0,-11,0,-12.1),'boundary');
});

test('the M5 east-wall opening has a supported crossing beside the M1 outline', () => {
  const cross = (from, to, z) => campusObstruction(from,z,to,z,campusBlocks);
  for (const z of [7,7.02,7.05]) {
    assert.equal(cross(17.78,16,z),'');
    assert.equal(cross(16,17.78,z),'');
  }
  const [west,east,north,south]=campusStops.find(s=>s.id==='m5-east').bounds;
  assert.equal(cross((west+east)/2,(west+east)/2,(north+south)/2),'');
  assert.notEqual(cross(17.78,16,7.69),'');
});

test('the campus is the first DG-28 activity, with bilingual route, external plan and distinct visitor link', async () => {
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const get=(path,init)=>app.fetch(new Request('https://local.invalid'+path,init));
  for (const lang of ['en','zh']) {
    const query='?lang='+lang+'&view=text&region=asia';
    const html=await (await get('/monastery/earth/sites/DG-28'+query)).text();
    assert.ok(html.indexOf(campusPath) < html.indexOf('id="site-introduction"'));
    const page=await (await get(campusPath+query)).text();
    assert.ok(page.includes('/monastery/earth/sites/DG-28?lang='+lang+'&amp;view=text&amp;region=asia'));
    for (const id of ['temple-3','m9-court','gallery','cell','temple-14']) assert.ok(page.includes('id="stop-'+id+'"'));
    assert.ok(page.includes('IMG_1629-768x511.jpg'));
    assert.ok(page.includes('https://tourism.bihar.gov.in/'));
    assert.ok(!page.includes('<img'));
  }
  assert.equal((await get(campusPath+'/walk.js')).headers.get('content-type'),'text/javascript; charset=utf-8');
  assert.equal((await get(campusPath,{method:'HEAD'})).body,null);
  for (const status of [200,401,403,500]) {
    const kept=new Response('existing',{status});
    const owned=createMonasteryEntry({fetch:()=>kept},{enabled:true});
    assert.equal(await owned.fetch(new Request('https://local.invalid'+campusPath)),kept);
  }
});

test('grounding follows the treads, sill and sloped mesh and enforces headroom',async()=>{
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const {firstVisitLayout}=await import('../src/earth/first-visit.mjs');
  const campus=walkTerrain(campusBlocks);
  assert.deepEqual([.51,.14,-1].map(z=>campus.ground(4,z)),[.06,.115,.17]);
  assert.equal(campus.ground(10,-1),.25);
  assert.equal(campus.ground(11,-1),.16);
  assert.equal(campus.obstruction(9.4,-1,10.6,-1),'');
  const lowLintel=campusBlocks.map(part=>part.x===10 && part.base===2.05?{...part,base:1.65}:part);
  assert.equal(walkTerrain(lowLintel).obstruction(9.4,-1,10.6,-1),'wall');
  const {blocks}=firstVisitLayout('DG-01','mid-slope'),slope=walkTerrain(blocks);
  assert.deepEqual([6,2,-2,-11].map(z=>slope.ground(0,z)),[0,.48,.96,.96]);
  assert.equal(slope.obstruction(0,7,0,-11.2),'');
  assert.equal(slope.obstruction(0,-11.2,0,7),'');
  assert.equal(slope.obstruction(3,-6,0,-6),'ledge');
  assert.equal(slope.obstruction(0,-6,3,-6),'ledge');
});

test('circular jamb clearance, steep faces and the whole footprint agree at a grazing ledge',async()=>{
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const {firstVisitLayout}=await import('../src/earth/first-visit.mjs');
  const {slideWalk}=await import('../src/earth/walk-motion.mjs');
  const emei=walkTerrain(firstVisitLayout('DG-01','mid-slope').blocks);
  const campus=walkTerrain(campusBlocks);
  assert.equal(emei.obstruction(1.32,-7.62,1.32,-7.62),'');
  // The campus visitor's 0.28 radius clips this jamb corner. A 0.24 radius would pass.
  assert.equal(campus.obstruction(1.78,1.28,1.78,1.28),'wall');
  assert.equal(campus.obstruction(1.75,1.32,1.75,1.32),'');
  for(const [wallX,centreZ,nearEdge,clear] of [[2.2,2.125,1.37,1.39],[10,-.9,-1.7,-1.57]]){
    for(const direction of [1,-1]){
      const start=wallX-direction*.6,end=wallX+direction*.6;
      assert.equal(campus.obstruction(start,nearEdge,end,nearEdge),'wall');
      for(const z of [centreZ,clear])assert.equal(campus.obstruction(start,z,end,z),'');
    }
  }
  for(const model of [emei,campus]){
    assert.equal(model.obstruction(-3.4,12,-3.4,10.2),'slope');
    assert.equal(model.ground(0,13.5),-Infinity);
    assert.equal(model.obstruction(0,13,0,13.5),'boundary');
  }
  let p={x:1.94,z:-5};
  for(let i=0;i<65;i++)p=slideWalk(p.x,p.z,.003,-.016,emei.obstruction);
  assert.ok(p.x<=2.2-.24 && p.z < -6.03);
  assert.equal(emei.obstruction(p.x,p.z,p.x-.2,p.z),'');
  assert.equal(emei.obstruction(2.135,-6.04,2.03,-6.04),'');
});

test('recovery uses a clear route to an authored stop and never aims through a wall',async()=>{
  const {routeToSafeStop}=await import('../src/earth/walk-recovery.mjs');
  const {campusStops,walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const {firstVisitLayout}=await import('../src/earth/first-visit.mjs');
  const campus=walkTerrain(campusBlocks);
  const model=firstVisitLayout('DG-01','foothill'),slope=walkTerrain(model.blocks);
  for(const [x,z,stops,terrain,expected] of [
    [11,-3.62,campusStops,campus,'temple-14'],[1.72,.3,campusStops,campus,'m9-court'],
    [-2.45,-6,model.stops,slope,'visit-0'],[1.96,-6,model.stops,slope,'visit-1'],
  ]){
    const route=routeToSafeStop(x,z,stops,terrain);
    assert.equal(route.site.stop.id,expected);
    assert.equal(terrain.obstruction(x,z,route.aim.x,route.aim.z),'');
    assert.equal(terrain.obstruction(route.site.x,route.site.z,route.site.x,route.site.z),'');
  }
  assert.equal(routeToSafeStop(0,12,[],campus),undefined);
});

test('Temple 3 and M9 distinguish seven components, site-specific sources, phase and asset use in both languages',async()=>{
  const {nalandaComponents}=await import('../src/earth/nalanda-component-evidence.mjs');
  const {siteSources}=await import('../src/earth/site-evidence.mjs');
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const ids=new Set(siteSources['DG-28'].map(s=>s.id));
  const parts=['plan','platform','threshold','facade','height','roof','furniture'];
  assert.deepEqual(nalandaComponents.map(s=>s.id),['temple-3','m9','temple-14','m5-east','east-t2','east-sarai']);
  for(const lang of ['en','zh']){
    const page=await (await app.fetch(new Request('https://local.invalid'+campusPath+'?lang='+lang))).text();
    for(const group of nalandaComponents){
      assert.deepEqual(group.items.map(i=>i.part),['temple-3','m9'].includes(group.id)?parts:group.id==='m5-east'?['plan','threshold']:['plan','facade']);
      for(const row of group.items){
        const id='component-'+group.id+'-'+row.part;
        assert.equal(page.split('id="'+id+'"').length,2);
        assert.ok(page.includes(row.note[lang==='en'?1:0]));
        assert.ok(row.uses.length);
        assert.ok(row.sources.every(id=>ids.has(id)));
        assert.equal(row.uses.includes('external'),row.sources.length>0);
        assert.equal(row.status==='recorded' && row.sources.length===0,false);
        const m9Record=group.id==='m9' && ['plan','threshold','facade'].includes(row.part);
        const templeRecord=group.id==='temple-3' && ['plan','platform'].includes(row.part);
        assert.equal(row.sources.includes('unesco-nalanda-nomination'),templeRecord || m9Record || (group.id==='east-sarai' && row.part==='plan') || (group.id==='m9' && row.part==='furniture'));
        const fifthPeriod=group.id==='temple-3' && ['plan','platform','height','roof'].includes(row.part);
        assert.equal(row.dating,m9Record?'m9':fifthPeriod?'fifth':group.id==='temple-3' && row.part==='facade'?'finish':'unknown');
      }
    }
    assert.ok(!page.includes('<img'));
    for(const bad of ['sourceStop=%22bad%22','sourceStop=gallery&sourceStop=cell','sourceStop=temple-12']){
      const invalid=await (await app.fetch(new Request('https://local.invalid'+campusPath+'?'+bad))).text();
      assert.ok(!invalid.includes('data-component-return'));
    }
  }
});

test('Site 3 fifth-period terrace matches the recorded controls and its north stair supports a round trip',async()=>{
  const {campusBlocks,temple3Plan,walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const deck=campusBlocks.find(part=>part.part==='temple-3-plinth');
  const stairs=campusBlocks.filter(part=>part.part==='temple-3-north-stair');
  const towers=campusBlocks.filter(part=>part.part==='temple-3-corner');
  assert.equal(temple3Plan.phase,5);
  assert.deepEqual([deck.width,deck.depth,deck.height].map(n=>n*temple3Plan.feetPerUnit),[50,50,20]);
  assert.equal(towers.length,4);
  assert.equal(campusBlocks.filter(part=>part.part==='temple-3-drum' && part.shape==='drum').length,4);
  assert.equal(new Set(towers.map(part=>[Math.sign(part.x-deck.x),Math.sign(part.z-deck.z)].join(','))).size,4);
  assert.ok(towers.every(part=>part.base===deck.height));
  const t=walkTerrain(campusBlocks);
  const path=[[0,12],[0,6.9],[0,temple3Plan.approachZ],[deck.x,temple3Plan.approachZ],
    ...stairs.map(tread=>[tread.x,tread.z]),[deck.x,deck.z]];
  for(const [i,tread] of stairs.entries()){
    assert.ok(tread.z<deck.z-deck.depth/2);
    assert.equal(t.ground(tread.x,tread.z),tread.height);
    assert.ok(i===0||stairs[i-1].height<tread.height && stairs[i-1].z<tread.z);
  }
  for(let i=1;i<path.length;i++){
    assert.equal(t.obstruction(...path[i-1],...path[i]),'');
    assert.equal(t.obstruction(...path[i],...path[i-1]),'');
  }
  assert.equal(t.obstruction(0,7,deck.x,7),'ledge');
});

test('the labelled plan places the plinth and projects independent north and west bearings',async()=>{
  const {campusPlanTies,campusPositionFromPlan:project}=await import('../src/earth/nalanda-plan-registration.mjs');
  const {campusBlocks}=await import('../src/earth/nalanda-campus-model.mjs');
  for(const {pixel,scene} of Object.values(campusPlanTies)){
    const {x,z}=project(...pixel);
    assert.ok(Math.hypot(x-scene[0],z-scene[1])<1e-10);
  }
  const plinth=campusBlocks.find(block=>block.part==='temple-3-plinth');
  assert.deepEqual(project(...campusPlanTies.temple3.pixel),{x:plinth.x,z:plinth.z});
  // Independent approximate picks on the north arrow and the west side of M9.
  const head=project(295,405),tail=project(319,415);
  assert.ok(tail.z-head.z>Math.abs(tail.x-head.x));
  const west=project(411,217),court=project(...campusPlanTies.monastery9.pixel);
  assert.ok(court.x-west.x>Math.abs(west.z-court.z));
});

test('M9 gate bearings, gallery posts and room walls meet the roofs above a continuous passage',async()=>{
  const {campusBlocks:blocks,walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const part=id=>blocks.find(block=>block.part===id);
  const contains=(b,x,z)=>Math.abs(b.x-x)<=b.width/2 && Math.abs(b.z-z)<=b.depth/2;
  function supportedAt(roof,x,z){
    assert.ok(contains(roof,x,z));
    assert.ok(blocks.some(b=>b!==roof && b.solid && contains(b,x,z) &&
      b.base<roof.base && b.base+b.height>=roof.base-.0001));
  }
  for(const z of [.98,3.27])supportedAt(part('m9-gate-head'),2.2,z);
  for(const x of [3.2,5.5,7.8,9.4])supportedAt(part('m9-gallery-roof'),x,.05);
  supportedAt(part('m9-gallery-roof'),6,-3.08);
  for(const [x,z] of [[13.15,-1],[11.5,1.05],[11.5,-3.15],[10,.65]])supportedAt(part('m9-cell-roof'),x,z);
  const terrain=walkTerrain(blocks);
  const route=[[0,2],[4.2,2],[4.2,-1],[10,-1],[11.5,-1]];
  for(let i=1;i<route.length;i++)assert.equal(terrain.obstruction(...route[i-1],...route[i]),'');
  for(const [x,z] of route.slice(1))assert.ok(Number.isFinite(terrain.ground(x,z)));
});

test('Nalanda masonry and paving retain their course scale across faces and wood follows its member',async()=>{
  const {campusSurface:uv,campusMaterialTile}=await import('../src/earth/nalanda-materials.mjs');
  const brick=campusBlocks.find(b=>b.part==='temple-3-plinth');
  const stone=campusBlocks.find(b=>b.material==='stone');
  const beam=campusBlocks.find(b=>b.part==='m9-gallery-beam');
  const post=campusBlocks.find(b=>b.material==='wood' && b.height>b.width);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
  close(uv(brick,0,[.28,.08,0])[0],.25);
  close(uv(brick,2,[0,.08,.28])[0],.25);
  close(uv(brick,2,[0,.08,.28])[1],1/8);
  const side=[[4,0,2],[4.3,0,2.4]];
  close(uv(brick,side,side[1],.7)[0],1.2/1.12);
  close(uv(stone,4,[.72,1,.48])[0],.5);
  close(uv(stone,4,[.72,1,.48])[1],.5);
  close(uv(post,0,[0,1.8,0])[1],1);
  close(uv(beam,0,[1.8,0,0])[1],1);
  const {size,texels}=campusMaterialTile();
  assert.equal(size,128);
  assert.equal(texels.length,4*size*size);
  // The independent mortar mask has staggered upright joints half a brick apart.
  const mask=(x,y)=>texels[4*(x+size*y)+1];
  assert.ok(mask(0,8)>0 && mask(16,8)===0);
  assert.ok(mask(0,24)===0 && mask(16,24)>0);
});

test('the morning receiver retains courtyard daylight and projects shade away from the eastern sun',async()=>{
  const {campusMorningShadow}=await import('../src/earth/nalanda-materials.mjs');
  const limits=[-4,4,-4,4];
  const {size,texels}=campusMorningShadow([{x:0,z:0,base:0,height:2,width:.4,depth:.4,solid:true}],limits);
  const at=(x,z)=>texels[Math.floor((z+4)/8*size)*size+Math.floor((x+4)/8*size)];
  assert.equal(at(-1.2,-.42),0);
  assert.equal(at(1.2,.42),255);
  assert.equal(at(-1.2,.75),255);
});

test('campus importer keeps the full collision assets and assigns render levels with hysteresis',async()=>{
  const {importWalkChunks,walkDetail}=await import('../src/earth/walk-chunks.mjs');
  const {campusBlocks}=await import('../src/earth/nalanda-campus-model.mjs');
  const [grounds,temple,m9]=importWalkChunks(campusBlocks);
  assert.deepEqual([grounds.id,temple.id,m9.id],['grounds','temple-3','m9']);
  assert.deepEqual(new Set([...grounds.near,...temple.near,...m9.near]),new Set(campusBlocks));
  for(const chunk of [temple,m9]){
    assert.ok(chunk.far.length<chunk.near.length);
    const [west,,north]=chunk.bounds;
    assert.equal(walkDetail(chunk,west,north,'off'),'near');
    assert.equal(walkDetail(chunk,west-5.5,north,'near'),'near');
    assert.equal(walkDetail(chunk,west-5.5,north,'far'),'far');
    assert.equal(walkDetail(chunk,west-10,north,'near'),'far');
    assert.equal(walkDetail(chunk,west-17,north,'far'),'off');
  }
  assert.ok(temple.far.some(p=>p.part==='temple-3-plinth'));
  assert.equal(temple.far.filter(p=>p.part==='temple-3-corner').length,4);
  assert.ok(m9.far.some(p=>p.part==='m9-gallery-roof'));
  assert.ok(m9.far.some(p=>p.part==='m9-gate-head'));
});

test('the observation overlay projects live scene positions back to the original plate axes',async()=>{
  const {campusPlanTies,campusPositionFromPlan,campusPixelFromPosition}=await import('../src/earth/nalanda-plan-registration.mjs');
  for(const tie of Object.values(campusPlanTies)){
    assert.deepEqual(campusPixelFromPosition(...tie.scene),tie.pixel);
  }
  for(const stop of campusStops){
    const [west,east,north,south]=stop.bounds;
    const x=(west+east)/2+.1,z=(north+south)/2-.2;
    const restored=campusPositionFromPlan(...campusPixelFromPosition(x,z));
    assert.ok(Math.hypot(restored.x-x,restored.z-z)<1e-10);
  }
});

test('excavation register keeps 17 distinct site identities and only links actual walk stations',async()=>{
  const {campusBuildings,renderBuildingRegister}=await import('../src/earth/nalanda-buildings.mjs');
  const {siteSources}=await import('../src/earth/site-evidence.mjs');
  const ids=['M1','M1A','M1B','M4','M5','M6','M7','M8','M9','M10','M11','T2','T3','T12','T13','T14','T-SARAI'];
  assert.deepEqual(campusBuildings.map(b=>b.id),ids);
  assert.equal(campusBuildings.find(b=>b.id==='M5').pixel,null);
  assert.deepEqual(campusBuildings.filter(b=>b.stops.length).map(b=>b.id),['M5','M9','T2','T3','T14','T-SARAI']);
  assert.deepEqual(campusBuildings.filter(b=>b.state==='enter').map(b=>b.id),['M1','M1A','M1B','M4','M5','M6','M7','M8','M9','M10','M11','T3']);
  assert.deepEqual(campusBuildings.filter(b=>b.state==='exterior').map(b=>b.id),['T2','T12','T13','T14','T-SARAI']);
  assert.equal(campusBuildings.filter(b=>b.state==='pending').length,0);
  for(const lang of ['zh','en']){
    const page=renderBuildingRegister(lang,id=>siteSources['DG-28'].find(source=>source.id===id).href);
    for(const b of campusBuildings){
      assert.ok(page.includes('href="#bird-point-'+b.id+'"'));
      assert.ok(page.includes('id="bird-point-'+b.id+'" data-map-building="'+b.id+'" data-access-state="'+b.state+'"'));
      assert.equal(page.includes('data-building-entry="'+b.id+'"'),b.state==='enter'&&!['M1','M1A','M1B','M4','M5','M6','M7','M8','M10','M11'].includes(b.id));
      if(['M1','M1A','M1B','M4','M5','M6','M7','M8','M10','M11'].includes(b.id))assert.ok(page.includes('data-'+b.id.toLowerCase()+'-walk'));
      for(const attribute of ['data-building-record','data-map-building'])
        assert.equal(page.split(attribute+'="'+b.id+'"').length,2);
      assert.ok(page.includes(b.upper[lang==='en'?1:0]) && page.includes(b.access[lang==='en'?1:0]));
    }
    for(const stop of campusStops)assert.equal(page.split('data-building-stop="'+stop.id+'"').length,2);
  }
});

test('the original survey register exposes outstanding controls and rights without claiming certification',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  for(const lang of ['en','zh']){
    const page=await (await app.fetch(new Request('https://local.invalid'+campusPath+'?lang='+lang))).text();
    assert.ok(page.includes('href="#campus-survey"'));
    assert.ok(page.includes('data-survey-status="pending"'));
    for(const id of ['plan','accuracy','rights','residuals'])assert.ok(page.includes('data-survey-task="'+id+'"'));
    for(const mark of ['T3 (529, 369)','M9 (411, 193)','T14 (163, 277)','entrance_navigation'])assert.ok(page.includes(mark));
  }
});

test('campus streams only the two authored regional surface sets at their normal routes',async()=>{
  const base={fetch:()=>new Response(null,{status:404})};
  const app=createMonasteryEntry(base,{enabled:true});
  for(const id of ['m9','temple-3']){
    const url='https://local.invalid'+campusPath+'/detail/'+id+'.json';
    const response=await app.fetch(new Request(url));
    assert.match(response.headers.get('content-type'),/application\/json/);
    const data=await response.json();
    assert.equal(data.id,id);
    assert.deepEqual(data.surfaces,campusBlocks.filter(b=>b.chunk===id).map(b=>[b.color,b.material||null]));
    const head=await app.fetch(new Request(url,{method:'HEAD'}));
    assert.equal(head.status,200);assert.equal(await head.text(),'');
  }
  assert.equal((await app.fetch(new Request('https://local.invalid'+campusPath+'/detail/m5.json'))).status,404);
});

test('the two Bihar reading stops retain language and directory filters and never create a Rajgir campus',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const visit=async(id,query)=> (await app.fetch(new Request('https://local.invalid/monastery/earth/sites/'+id+'?'+query))).text();
  for(const lang of ['en','zh']){
    const params='lang='+lang+'&view=text&region=asia&q=DG-28';
    const archive=await visit('DG-28',params);
    for(const [place,discourse] of [['rajgir','dn2'],['nalanda','dn11']]){
      assert.ok(archive.includes('data-bihar-read="'+place+'"'));
      const reading=await visit('DG-28',params+'&reading='+place);
      assert.match(reading,/<blockquote lang="pi">/);
      assert.ok(reading.includes('https://suttacentral.net/'+discourse+'/pli/ms#1.2'));
      assert.match(reading,new RegExp('data-bihar-return href="[^"]*view=text[^"]*region=asia[^"]*#bihar-'+place+'"'));
    }
    const rajgir=archive.split('id="bihar-rajgir"')[1].split('</section>')[0];
    assert.ok(rajgir.includes('nalanda.nic.in/en/tourist-place/venuvan/'));
    assert.doesNotMatch(rajgir,/\/campus[?"#]/);
    assert.doesNotMatch(await visit('DG-28',params+'&reading=rajgir&reading=nalanda'),/<blockquote lang="pi">/);
    assert.doesNotMatch(await visit('DG-27',params+'&reading=rajgir'),/data-bihar-return/);
  }
});

test('M10 retains the reported outer proportions, central opening and northeast court fall',async()=>{
  const {m10Blocks}=await import('../src/earth/nalanda-m10.mjs');
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const terrain=walkTerrain(m10Blocks);
  const court=m10Blocks.find(b=>b.rise<0 && b.leftRise<0);
  assert.equal(court.width*12,173.75);
  assert.equal(court.depth*12,209.75);
  assert.ok(terrain.ground(-3,-4)<terrain.ground(3,-4));
  assert.ok(terrain.ground(-3,-4)<terrain.ground(-3,4));
  const gate=court.depth/2;
  for(const x of [-1,0,1])assert.equal(terrain.obstruction(x,gate+1,x,gate-1),'');
  for(const x of [-1.23,1.23])assert.equal(terrain.obstruction(x,gate+1,x,gate-1),'wall');
  assert.equal(terrain.obstruction(0,.8,6.1,.8),'');
  assert.equal(terrain.obstruction(6.1,.8,6.1,-7.18),'');
  assert.equal(terrain.obstruction(6.1,-7.18,0,-7.18),'');
});

test('M11 locates the west doorway and surviving southern colonnade within the reported envelope',async()=>{
  const {m11Blocks}=await import('../src/earth/nalanda-m11.mjs');
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const t=walkTerrain(m11Blocks),court=m11Blocks.find(p=>p.leftRise<0);
  assert.equal(court.width*12,176);
  assert.equal(court.depth*12,212);
  const pillars=m11Blocks.filter(p=>p.width===.26&&p.depth===.26);
  assert.ok(pillars.length>10);
  assert.ok(pillars.every(p=>p.x>0||p.z>6),'no inferred northern colonnade');
  for(const p of pillars)assert.ok(m11Blocks.some(b=>b.x===p.x&&b.z===p.z&&b.width===.48&&Math.abs(b.base+b.height-p.base)<1e-8));
  for(const x of [-1.08,0,1.08])assert.equal(t.obstruction(x,10,x,8),'');
  for(const x of [-1.33,1.33])assert.equal(t.obstruction(x,10,x,8),'wall');
  const route=[[0,12],[0,2],[6.1,2],[6.1,-3],[6.1,7.48],[0,7.48],[0,11]];
  for(let i=1;i<route.length;i++)assert.equal(t.obstruction(...route[i-1],...route[i]),'');
});

test('M7 separates the documented south parapet from the walkable west entrance and return passage',async()=>{
  const {m7Blocks,m7Path,renderM7}=await import('../src/earth/nalanda-m7.mjs');
  const {walkTerrain}=await import('../src/earth/nalanda-campus-model.mjs');
  const t=walkTerrain(m7Blocks);
  const path=[[0,12],[0,-4.8],[0,5],[5.25,5],[5.25,-1],[5.25,5],[0,5],[0,11]];
  for(let i=1;i<path.length;i++)assert.equal(t.obstruction(...path[i-1],...path[i]),'');
  assert.equal(t.obstruction(3,0,5,0),'wall');
  for(const x of [-.90,0,.90])assert.equal(t.obstruction(x,9,x,5.5),'');
  for(const x of [-1.06,1.06])assert.equal(t.obstruction(x,9,x,5.5),'wall');
  const page=renderM7(new URL('https://local'+m7Path+'?lang=en&note=south-verandah'));
  assert.ok(page.includes('four or five pavement levels')&&page.includes('southwest parapet'));
  assert.ok(page.includes('#stop-south-verandah')&&page.includes('21792.pdf'));
});
