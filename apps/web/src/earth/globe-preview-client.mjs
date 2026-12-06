(()=>{'use strict';
const config=JSON.parse(document.getElementById('data').textContent),$=id=>document.getElementById(id),sites=config.sites,samples=config.samples??[];
const visitCounters=import('/preview/globe/visit-metrics.js').then(({mountVisitMetrics})=>
  mountVisitMetrics({anchor:$('my-practice-open'),english:new URL(location.href).searchParams.get('lang')==='en'})
).catch(()=>()=>{});
const noteVisit=kind=>void visitCounters.then(record=>record(kind));
let pageAway=false,resumePractice=false,pageGeneration=0,cancelCesiumLoad=null;
let viewer=null,loading=false,generation=0,currentSample=null,stop='outside',selectedPoint=null;
let syncSelectedGuideTargets=()=>{};
let activeSiteId = '';
let visibleSiteIds = new Set(sites.map(site => site.id));
const markerForSite = new Map();
// Preserve public selections when switching language in the standalone map header.
const mapLanguages=[...document.querySelectorAll('nav a[href="?lang=en"],nav a[href="?lang=zh"]')].map(link=>({
  link,lang:new URL(link.href,location.href).searchParams.get('lang')
}));
// Only this public, fixed room can be reconstructed from a gate invitation.
const canonicalHuazangRoom='/monastery/earth/sites/DG-01/room/huazang';
const roomName='huazang-preview';
function isGateInvite(params){
  return singleParam('site',params)==='DG-01'&&singleParam('point',params)==='huazang'&&
    singleParam('scene',params)==='gate'&&singleParam('stop',params)==='inside'&&singleParam('room',params)===roomName;
}
function publicGateInvite(path,lang,textView){
  const dest=new URL(path,location.origin);
  dest.search=new URLSearchParams({site:'DG-01',point:'huazang',lang,scene:'gate',stop:'inside',room:roomName});
  if(textView)dest.searchParams.set('view','text');
  return dest;
}
function leaveInvitationForMap(url){
  // The fixed-room document canonicalizes every request back to its invitation.
  // Other waypoints belong to the map and must remain reloadable in their own right.
  url.searchParams.delete('room');
  url.searchParams.delete('event');
  $('gate-invite-arrival')?.remove();
  if(url.pathname===canonicalHuazangRoom){
    url.pathname='/preview/globe';
    location.replace(url);
  }else{
    history.replaceState(null,'',url.pathname+url.search);
  }
}
function translatedInvite(lang){
  const here=new URL(location.href),params=here.searchParams;
  if(!isGateInvite(params))return null;
  const dest=publicGateInvite(here.pathname,lang,singleParam('view',params)==='text');
  // Keep registered-event attendance on its existing route when changing
  // language. Public room invitations and observation links never copy it.
  if(params.has('event')){
    const event=singleParam('event',params);
    if(!/^event-[0-9]{10}$/.test(event))return '/world/events?lang='+lang;
    dest.searchParams.set('event',event);
  }
  return dest.href;
}
function refreshMapLanguages(){
  const current=new URL(location.href);
  for(const {link,lang} of mapLanguages){
    const query=new URLSearchParams({lang});
    for(const key of ['site','point','scene','stop','view','q','region','content','walk','rank']){
      const value=singleParam(key,current.searchParams);if(value)query.set(key,value);
    }
    const focus=singleParam('focus',current.searchParams);
    const mapState=singleParam('mapState',current.searchParams);
    if(['list','marker','unlocated'].includes(focus))query.set('focus',focus);
    if(mapState && /^[a-f0-9]{24}$/.test(mapState))query.set('mapState',mapState);
    link.href=translatedInvite(lang)||current.pathname+'?'+query;
  }
}
for(const {link} of mapLanguages)for(const event of ['focus','pointerdown','contextmenu','click'])link.addEventListener(event,refreshMapLanguages);
refreshMapLanguages();
let markerLayer, chooser, openMarker, markerLayout;
let mountSources,primaryAction,mapWalkStops,siteMarkerInfo;
let mapEntryFocus=['list','unlocated'].includes(singleParam('focus'))?singleParam('focus'):'marker';
const cameraKey=[...crypto.getRandomValues(new Uint8Array(12))].map(n=>n.toString(16).padStart(2,'0')).join('');
function decorateEntry(link) {
  const destination=new URL(link.href),here=new URL(location.href);
  destination.searchParams.set('from','map');
  destination.searchParams.set('focus',mapEntryFocus);
  destination.searchParams.set('mapState',cameraKey);
  for(const key of ['q','region','content','walk','rank']) {
    const value=singleParam(key,here.searchParams);
    if(value)destination.searchParams.set(key,value);
    else destination.searchParams.delete(key);
  }
  link.href=destination.pathname+destination.search+destination.hash;
}
function storeCamera() {
  const camera=viewer?.camera;
  if(!camera?.positionCartographic) return;
  const {longitude,latitude,height}=camera.positionCartographic;
  const values=[longitude,latitude,height,camera.heading,camera.pitch,camera.roll];
  if(!values.every(Number.isFinite))return;
  try {
    const snapshots=JSON.parse(sessionStorage.getItem('earth-map-cameras') || '{}');
    delete snapshots[cameraKey];
    snapshots[cameraKey]={site:activeSiteId,values};
    sessionStorage.setItem('earth-map-cameras',JSON.stringify(Object.fromEntries(Object.entries(snapshots).slice(-12))));
  } catch { /* The site and filters also travel in its URL. */ }
}
function restoredCamera() {
  const key=singleParam('mapState');
  if(!/^[a-f0-9]{24}$/.test(key)) return;
  try {
    const snapshot=JSON.parse(sessionStorage.getItem('earth-map-cameras') || '{}')[key];
    if(snapshot?.site!==singleParam('site') || !Array.isArray(snapshot.values) ||
       snapshot.values.length!==6 || !snapshot.values.every(Number.isFinite))return;
    const [longitude,latitude,height]=snapshot.values;
    if(Math.abs(longitude)>Math.PI || Math.abs(latitude)>Math.PI/2 || height<=0 || height>1e9)return;
    return snapshot.values;
  } catch {}
}
function showDirectStops(archive,site,en){
  const panel=$('selection');
  const old=panel.querySelector('[data-direct-stops]');
  const available=mapWalkStops?.[site.id];
  const area=site.id==='DG-01'?{baoguo:'foothill',wannian:'mid-slope',huazang:'summit'}[selectedPoint?.id]:available?.[0]?.area;
  const stops=available?.filter(stop=>stop.area===area);
  if(!stops?.length){old?.remove();return;}
  if(old?.dataset.context===archive.href)return;
  const group=document.createElement('details');
  group.dataset.directStops='';group.dataset.context=archive.href;
  const summary=document.createElement('summary');
  summary.textContent=en?'Go directly to a walking stop':'直达步行站点';group.append(summary);
  const list=document.createElement('ul');
  for(const stop of stops){
    const target=new URL(archive.href);
    if(site.id==='DG-28')target.pathname+='/campus';
    target.searchParams.set('arrival','stop');target.hash=stop.anchor;
    const link=document.createElement('a');link.href=target.href;link.textContent=stop.name[en?1:0];
    if(stop.building)link.dataset.buildingId=stop.building;
    const row=document.createElement('li');row.append(link);list.append(row);
  }
  group.append(list);
  if(site.id==='DG-28'){
    const target=new URL(archive.href);target.pathname+='/campus';target.hash='campus-buildings';
    const link=document.createElement('a');link.href=target.href;link.dataset.buildingRegister='';
    link.textContent=en?'Excavated building register':'发掘区建物登记';group.append(link);
  }
  if(old)old.replaceWith(group);else panel.append(group);
}
function addMarkerLabel(host,id,en){
  if(!siteMarkerInfo)return;
  const {kind,label}=siteMarkerInfo(id,en);
  let tag=host.querySelector('[data-marker-kind]');
  if(!tag){tag=document.createElement('span');host.append(' ',tag);}
  tag.dataset.markerKind=kind;tag.textContent=label;
}
function setPrimary(link,site,en) {
  addMarkerLabel($('selection'),site.id,en);
  if(!primaryAction)return;
  showDirectStops(link,site,en);
  const action=primaryAction(site.id,en);
  const builtin=action.anchor==='#site-title';
  let button=builtin?link:$('selection').querySelector('[data-site-primary]');
  if(!button){button=document.createElement('a');link.before(button);}
  const url=new URL(link.href);
  url.pathname=action.path;
  url.hash=action.anchor;
  button.href=url.pathname+url.search+url.hash;
  button.dataset.sitePrimary=site.id;
  button.textContent=action.label;
}
$('selection').addEventListener('click',event=>{
  const link=event.target.closest('a');
  if(link && new URL(link.href).searchParams.get('mapState')===cameraKey)storeCamera();
},true);

function addSourcesButton() {
  const link = $('selection').querySelector('a[data-site-archive]');
  if (!mountSources || !link || $('selection').querySelector('[data-show-sources]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.showSources = '';
  button.textContent = mapText('查看本站来源','Show site sources');
  $('selection').append(button);
  mountSources(button,link,enMap);
}
function singleParam(key, params = new URL(location.href).searchParams) {
  const values=params.getAll(key);
  return values.length===1 ? values[0] : null;
}
const enMap = singleParam('lang') === 'en';
const mapText = (zh, en) => enMap ? en : zh;
function closeCluster(focus = false) {
  const origin = openMarker;
  if (origin) origin.setAttribute('aria-expanded', 'false');
  openMarker = null;
  chooser.hidden = true;
  chooser.replaceChildren();
  if (focus) origin?.focus();
}
function focusSite(site, useMap) {
  const picker=$('unlocated-site-choice'),group=$('unlocated-sites');
  if(mapEntryFocus==='unlocated'&&group&&!group.hidden&&picker&&[...picker.options].some(option=>option.value===site.id)){
    group.open=true;picker.value=site.id;picker.focus();return;
  }
  const marker = useMap && !$('flat-map').hidden && markerForSite.get(site.id);
  (marker || $('sites').querySelector('button[data-site="' + site.id + '"]') || $('search')).focus();
}
function activateSite(site, useMap, picker) {
  mapSoloOrigin={site,path:location.pathname+location.search+location.hash,useMap,three:Boolean(viewer)};
  closeCluster();
  mapEntryFocus=picker?'unlocated':useMap?'marker':'list';
  select(site);
  const panel = $('selection');
  const heading = panel.querySelector('h2');
  heading.tabIndex = -1;
  heading.focus();
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = picker ? mapText('回到待定位地点','Return to unlocated sites') : useMap ? mapText('回到地图选点', 'Return to map markers') : mapText('回到地点列表', 'Return to the site list');
  back.onclick = () => picker?.isConnected && !picker.closest('[hidden]') ? picker.focus() : focusSite(site, useMap);
  panel.append(back);
}
function flatMap() {
  const svg = $('flat-map-svg'), ns = 'http://www.w3.org/2000/svg';
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/monastery/earth/map-interaction.css';
  document.head.append(style);
  const line = (x1, y1, x2, y2) => {
    const element = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({x1,y1,x2,y2})) element.setAttribute(k, v);
    svg.append(element);
  };
  for (let lon = 0; lon <= 720; lon += 60) line(lon, 0, lon, 360);
  for (let lat = 0; lat <= 360; lat += 60) line(0, lat, 720, lat);
  markerLayer = document.createElementNS(ns, 'g');
  svg.append(markerLayer);
  chooser = document.createElement('div');
  chooser.hidden = true;
  chooser.id = 'earth-cluster-sites';
  chooser.setAttribute('role', 'group');
  chooser.setAttribute('aria-label', mapText('此图钉内的地点', 'Sites at this marker'));
  svg.after(chooser);
  chooser.onkeydown = event => {
    if (event.key === 'Escape') { event.preventDefault(); closeCluster(true); }
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => drawMarkers()).observe(svg);
}
function mappable(point){
  return Number.isFinite(point?.longitude)&&Math.abs(point.longitude)<=180&&Number.isFinite(point?.latitude)&&Math.abs(point.latitude)<=90;
}
function drawMarkers() {
  const svg = $('flat-map-svg'), ns = 'http://www.w3.org/2000/svg';
  const width = svg.getBoundingClientRect().width;
  if (!width) return;
  const scale = width / 720;
  const groups = [];
  for (const site of sites) {
    if (!visibleSiteIds.has(site.id)||!mappable(site.position)) continue;
    const x = (site.position.longitude + 180) * 2, y = (90 - site.position.latitude) * 2;
    const near = groups.find(group => Math.hypot(group.x - x, group.y - y) * scale < 30);
    if (near) near.sites.push(site);
    else groups.push({x, y, sites:[site]});
  }
  const layout = JSON.stringify([Math.round(width), groups.map(group => group.sites.map(site => site.id))]);
  if (layout === markerLayout) return;
  markerLayout = layout;
  const focused = document.activeElement;
  const restore = markerLayer.contains(focused) ? focused.closest('[data-origin-site]')?.dataset.originSite :
    chooser.contains(focused) ? focused.dataset.site || openMarker?.dataset.originSite : null;
  closeCluster();
  markerForSite.clear();
  markerLayer.replaceChildren();
  for (const group of groups) {
    const members = group.sites, first = members[0], cluster = members.length > 1;
    const label = cluster ? mapText('选择 ' + members.length + ' 处邻近道场', 'Choose among ' + members.length + ' nearby sites') : first.name + ' · ' + first.id;
    const marker = document.createElementNS(ns, 'g');
    marker.dataset.originSite = first.id;
    marker.setAttribute('role','button');
    marker.setAttribute('tabindex','0');
    marker.setAttribute('aria-label',label);
    if (members.some(site => site.id === activeSiteId)) marker.setAttribute('aria-current','location');
    marker.setAttribute('transform','translate(' + group.x + ' ' + group.y + ')');
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('r', (cluster ? 13 : 12) / scale);
    if (!cluster) circle.dataset.site = first.id;
    marker.append(circle);
    for (const site of members) markerForSite.set(site.id, marker);
    if (cluster) {
      marker.setAttribute('aria-expanded','false');
      marker.setAttribute('aria-controls', chooser.id);
      const count = document.createElementNS(ns, 'text');
      count.setAttribute('text-anchor','middle');
      count.setAttribute('dominant-baseline','central');
      count.setAttribute('font-size', 13 / scale);
      count.setAttribute('fill','white');
      count.textContent = members.length;
      marker.append(count);
    }
    marker.onclick = () => {
      if (!cluster) { activateSite(first, true); return; }
      if (openMarker === marker) { closeCluster(true); return; }
      closeCluster();
      openMarker = marker;
      marker.setAttribute('aria-expanded','true');
      chooser.hidden = false;
      for (const site of members) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.site = site.id;
        if (site.id === activeSiteId) button.setAttribute('aria-current','location');
        button.textContent = site.name + ' · ' + site.id;
        button.onclick = () => activateSite(site, true);
        chooser.append(button);
      }
      const back = document.createElement('button');
      back.type = 'button';
      back.textContent = mapText('返回图钉', 'Back to marker');
      back.onclick = () => closeCluster(true);
      chooser.append(back);
      (chooser.querySelector('[aria-current="location"]') || chooser.firstElementChild).focus();
    };
    marker.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); marker.onclick();}
    };
    markerLayer.append(marker);
  }
  if (restore) (markerForSite.get(restore) || $('search')).focus();
}
function flatVisibility(show){
  syncParticles();
  $('flat-map').hidden=!show;
  $('globe').hidden=show;
  const url=new URL(location.href);
  if(show)url.searchParams.set('view','text');
  else url.searchParams.delete('view');
  if(url.href!==location.href)history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  syncSelectedGuideTargets();
}

function sourceLinks(sample){$('sample-sources').replaceChildren();for(const url of sample.sources??[]){const a=document.createElement('a');a.href=url;a.textContent='地点背景来源（不代表模型授权）';a.target='_blank';a.rel='noopener';$('sample-sources').append(a)}}
function localPosition(sample,east,up,north){const a=sample.anchor,frame=Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(a.longitude,a.latitude,0));return Cesium.Matrix4.multiplyByPoint(frame,new Cesium.Cartesian3(east,north,up),new Cesium.Cartesian3())}
let updateParticles,loadingParticles;
function isParticleGate(){return currentSample?.id==='DG-01'&&selectedPoint?.id==='huazang'}
function syncParticles(){
  const state=()=>({show:isParticleGate(),inside:stop==='inside',en:huazangEnglish(),viewer:Boolean(viewer)});
  if(updateParticles){updateParticles(state());return}
  if(!isParticleGate()||loadingParticles)return;
  loadingParticles=import('/preview/globe/particle-gate.js').then(({mountParticleGate})=>{
    updateParticles=mountParticleGate({anchor:$('sample-location'),alignCamera:gateCamera,changeSide:inside=>$(inside?'sample-enter':'sample-exit').click(),flatView:()=>{if(loading||viewer)switchToFlat(false)},showBlocks,lookAt:lookAtZone,hallActions});updateParticles(state());
    new MutationObserver(()=>{
      if(!$('sample').hidden)return;
      if(viewer)for(const entity of [...viewer.entities.values])if(String(entity.id).startsWith('sample-walk-'))viewer.entities.remove(entity);
      updateParticles({...state(),show:false});
    }).observe($('sample'),{attributes:true,attributeFilter:['hidden']});
  }).catch(()=>{}).finally(()=>{loadingParticles=null});
}
let hallOwnedPractice=false,hallBorrowedPractice=null,hallPracticeGeneration=0;
let pairReceivedAt=0;
const hallActions={
  pair:()=>{
    if(!joined||roomState?.walkMeetup!=='public-zone-v1'||roomState.walkPair?.state!=='accepted')return null;
    const pair=roomState.walkPair;
    return {...pair,remainingMs:Math.min(60000,pair.zoneExpires-roomState.serverTime)-(performance.now()-pairReceivedAt)};
  },
  publishZone:(request,zone)=>sendRoomCommand({type:'walk_zone',request,zone}),
  chat:{
    connected:()=>joined,identity:()=>myId,isHost:()=>joined&&roomState?.host===myId,supported:()=>joined&&roomState?.zoneChat==='court-tea-v1',
    send:cmd=>sendRoomCommand(cmd),listen:fn=>messageListeners.add(fn),join:()=>$('room-join').click()
  },
  roomState:()=>joined&&roomState?.quietHallGesture==='palms-v1'&&!roomState.peers?.some(p=>p.id===myId&&p.quietSelf),
  palmsConfirmed:()=>roomState?.peers?.some(p=>p.id===myId&&p.palms),
  joinedPalms:()=>joined&&roomState?.quietHallGesture==='palms-v1'?(roomState.peers??[]).filter(peer=>peer.palms===true).map(peer=>globePeerName(peer,roomState.peers)):[],
  sendPalms:active=>sendRoomCommand({type:'hall_palms',active}),
  async openSit(entry){
    const attempt=++hallPracticeGeneration;
    if(!practiceUI&&!practiceMounting)hallOwnedPractice=true;
    await mountPractice({solo:!joined});
    if(attempt!==hallPracticeGeneration||!practiceUI||!entry.isConnected)return;
    if(!hallOwnedPractice&&['idle','finished'].includes(practiceUI.snapshot()?.personalPhase))hallBorrowedPractice=practiceUI;
    const root=$('shared-practice');root.hidden=false;
    const heading=root.querySelector('h3');if(heading){heading.tabIndex=-1;heading.focus()}
  },
  endSit(){
    hallPracticeGeneration++;
    if(hallBorrowedPractice&&hallBorrowedPractice===practiceUI)hallBorrowedPractice.resetPersonal?.();
    hallBorrowedPractice=null;
    if(hallOwnedPractice){
      practiceMounting=null;practiceUI?.dispose();practiceUI=null;
      $('shared-practice').hidden=true;hallOwnedPractice=false;
    }
  }
};
function showBlocks(blocks,x,z,partner){
  if(!viewer||!isParticleGate())return;
  for(const [i,[east,north,height,halfWidth,halfDepth]] of blocks.entries()){
    const id='sample-walk-'+i;
    if(viewer.entities.getById(id))continue;
    const metres=height*.36,position=localPosition(currentSample,east*8,metres/2,north*8);
    viewer.entities.add({id,position,orientation:Cesium.Transforms.headingPitchRollQuaternion(position,new Cesium.HeadingPitchRoll(0,0,0)),
      box:{dimensions:new Cesium.Cartesian3(halfWidth*16,halfDepth*16,metres),material:Cesium.Color.fromCssColorString('#969c8d')}});
  }
  const id='sample-walk-visitor',position=localPosition(currentSample,x,1,z);
  const marker=viewer.entities.getById(id);
  if(marker)marker.position=position;
  else viewer.entities.add({id,position,point:{pixelSize:10,color:Cesium.Color.GOLD}});
  const partnerId='sample-walk-companion',old=viewer.entities.getById(partnerId);
  if(!partner){if(old)viewer.entities.remove(old)}
  else{
    const at=localPosition(currentSample,partner[0]*8+1.8,1,partner[1]*8);
    if(old)old.position=at;
    else viewer.entities.add({id:partnerId,position:at,point:{pixelSize:11,color:Cesium.Color.CYAN}});
  }
  viewer.scene.requestRender();
}
function lookAtZone(x,z){
  if(!viewer||!isParticleGate())return;
  viewer.camera.flyTo({destination:localPosition(currentSample,x,5,z-10),orientation:{heading:0,pitch:-.24,roll:0},
    duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:.7});
}
function frameRoomEntrance(){
  if(!viewer||!isParticleGate()||stop!=='inside')return;
  viewer.camera.flyTo({destination:localPosition(currentSample,0,3.8,20),
    orientation:{heading:Math.PI,pitch:-.16,roll:0},duration:0});
}
function gateCamera(){if(!viewer||!currentSample)return;viewer.camera.flyTo({destination:localPosition(currentSample,0,1.7,stop==='outside'?-12:12),orientation:{heading:stop==='outside'?0:Math.PI,pitch:0,roll:0},duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:1})}
function drawGate(sample){if(!viewer)return;for(const e of [...viewer.entities.values])if(String(e.id).startsWith('sample-'))viewer.entities.remove(e);const g=sample.gate,w=g.width??8,h=g.height??6,opening=g.openingWidth??4,openH=g.openingHeight??4,d=g.depth??2,pillar=(w-opening)/2;for(const [id,x,y,width,height]of[['left',-(opening+pillar)/2,openH/2,pillar,openH],['right',(opening+pillar)/2,openH/2,pillar,openH],['top',0,(openH+h)/2,w,h-openH]]){const position=localPosition(sample,x,y,0);viewer.entities.add({id:'sample-'+id,position,orientation:Cesium.Transforms.headingPitchRollQuaternion(position,new Cesium.HeadingPitchRoll(0,0,0)),box:{dimensions:new Cesium.Cartesian3(width,d,height),material:Cesium.Color.fromCssColorString('#a9864b')}})}}
function pointInstruction(point,en){const copy={baoguo:'Start with the Baoguo text guide and its sources, or choose Huazang at the Golden Summit for the schematic gate. You can skip the guide and return to the Earth map at any time.',wannian:'Read the Wannian guide, then choose Huazang to continue. The guide is optional and silent by default; temple information and source texts are presented separately.',huazang:'Choose the original schematic gate, then enter it. Start meditation only when you wish. Finish your practice before leaving, or return to the Earth map. Sound is off by default; no room is joined automatically.'};return en&&copy[point?.id]?copy[point.id]:point?.description??'';}
function huazangEnglish(){const u=new URL(location.href);return singleParam('lang',u.searchParams)==='en'&&singleParam('site',u.searchParams)==='DG-01'&&selectedPoint?.id==='huazang'}
function localizeHuazang(){const en=huazangEnglish();
if(isParticleGate()){
  const entry=$('sample-practice');
  entry.textContent=en?'Open optional private meditation':'打开自愿个人静坐';
  entry.setAttribute('lang',en?'en':'zh-CN');
}
const labels={'sample-enter':['进入山门','Enter the schematic gate'],'sample-exit':['回到门外','Exit the gate'],'sample-return':['返回地球地图','Return to Earth map']};for(const [id,text]of Object.entries(labels)){$(id).textContent=text[en?1:0];$(id).setAttribute('lang',en?'en':'zh-CN')}if(en){$('sample-title').textContent='Huazang Temple at the Golden Summit · Schematic gate';$('sample-title').setAttribute('lang','en');$('sample-location').textContent=stop==='outside'?'Outside the gate':'Inside the gate';$('sample-location').setAttribute('lang','en');$('sample-state').textContent=(stop==='outside'?'Outside the gate. ':'Inside the schematic gate. ')+'Observation points demonstrate entry and exit; free walking and collision are not implemented. Virtual ground zero is not a measured elevation.';$('sample-state').setAttribute('lang','en')}else{for(const id of ['sample-title','sample-location','sample-state'])$(id).setAttribute('lang','zh-CN')}}
function gateShareUrl(lang) {
  if (currentSample?.id !== 'DG-01' || selectedPoint?.id !== 'huazang' ||
      !['inside','outside'].includes(stop)) return null;
  // The preview's existing gate route reconstructs this observation from these
  // fields alone. Never copy room, account, navigation or provider parameters.
  const target = new URL('/preview/globe', location.origin);
  target.search = new URLSearchParams({site:'DG-01', point:'huazang', scene:'gate', stop, lang});
  if (!viewer) target.searchParams.set('view','text');
  return target.href;
}
function gateGuideUrl(lang) {
  const target=new URL('/monastery/earth/sites/DG-01/guide/huazang',location.origin);
  const back='/preview/globe?site=DG-01&point=huazang&lang='+lang+'&scene=gate&stop='+stop+
    (stop==='inside'&&singleParam('room')===roomName?'&room='+roomName:'');
  target.search=new URLSearchParams({lang,globeReturn:back});
  if(!viewer)target.searchParams.set('view','text');
  return target.href;
}
function gateLinks(root,lang) {
  const guide=root.querySelector('[data-gate-guide]');
  guide.href=gateGuideUrl(lang);
  const invite=root.querySelector('[data-room-invite]');
  invite.hidden=stop!=='inside';
  if(invite.hidden){invite.removeAttribute('href');return;}
  const advertised=document.querySelector('[data-room-canonical]')?.getAttribute('href');
  const canonical=location.pathname===canonicalHuazangRoom||advertised?.split('?')[0]===canonicalHuazangRoom;
  invite.href=publicGateInvite(canonical?canonicalHuazangRoom:'/preview/globe',lang,canonical||!viewer).href;
}
let gateShareRevision = 0;
async function updateGateShare() {
  const revision = ++gateShareRevision;
  const lang = huazangEnglish() ? 'en' : 'zh';
  let root = document.getElementById('gate-observation-share');
  if (!gateShareUrl(lang)) {root?.remove();return;}
  const other = lang === 'en' ? 'zh' : 'en';
  if (root && root.lang === lang) {
    root.querySelector('a').href = (stop==='inside'&&translatedInvite(other))||gateShareUrl(other);
    gateLinks(root,lang);
    const manual = root.querySelector('input');
    if (manual.value !== gateShareUrl(lang)) {
      manual.hidden = true;
      root.querySelector('[role=status]').textContent = '';
    }
    return;
  }
  const {mountObservationCopy} = await import('/monastery/earth/directory-interaction.js');
  if (revision !== gateShareRevision || !gateShareUrl(lang)) return;
  root?.remove();
  root = document.createElement('div');
  root.id = 'gate-observation-share';
  root.lang = lang;
  const language = document.createElement('a');
  language.lang = other;
  language.href = (stop==='inside'&&translatedInvite(other))||gateShareUrl(other);
  language.textContent = other === 'zh' ? '中文' : 'English';
  const guide=document.createElement('a'),invite=document.createElement('a');
  guide.dataset.gateGuide='';
  guide.textContent=lang==='en'?'Read this observation in the text guide':'在文字导览阅读此观察点';
  invite.dataset.roomInvite='';
  invite.textContent=lang==='en'?'Invitation link for the Huazang room':'华藏寺房间邀请链接';
  root.append(language,guide,invite);
  gateLinks(root,lang);
  $('sample').append(root);
  mountObservationCopy(root, () => gateShareUrl(lang), lang);
}
function sampleState(){if(!currentSample)return;syncSocialVisibility();$('sample-location').textContent=stop==='outside'?'山门外':'山门内';$('sample-state').textContent=(stop==='outside'?'当前在门外。':'已进入示意山门。')+'通过观察点切换验证进入／退出；未实现自由行走或碰撞。虚拟地面零点不代表实测海拔。';$('sample-enter').disabled=stop==='inside';$('sample-exit').disabled=stop==='outside';const u=new URL(location.href);u.searchParams.set('site',currentSample.id);u.searchParams.set('scene','gate');if(selectedPoint)u.searchParams.set('point',selectedPoint.id);else u.searchParams.delete('point');u.searchParams.set('stop',stop);if(stop==='outside')leaveInvitationForMap(u);else history.replaceState(null,'',u.pathname+u.search);const returnPath='/preview/globe?site='+encodeURIComponent(currentSample.id)+(selectedPoint?'&point='+encodeURIComponent(selectedPoint.id):'')+'&scene=gate&stop='+stop;$('sample-practice').href='/preview/globe/sit?globeReturn='+encodeURIComponent(returnPath);$('sample-practice').onclick=e=>{e.preventDefault();if(!joined&&currentSample?.id==='DG-01'&&selectedPoint?.id==='huazang')void enterSolo(e.currentTarget);else{mountPractice();$('shared-practice').scrollIntoView({block:'nearest'})}};localizeHuazang();syncParticles();if(!isParticleGate())gateCamera();syncSelectedGuideTargets();updateGateShare().catch(()=>{});}
function openSample(sample,next='outside'){const point=sample.childPoints?.find(p=>p.id===(selectedPoint?.id??sample.defaultPoint));if(point)selectedPoint=point;currentSample=point?{...sample,anchor:point.anchor,name:point.label,sources:[...(sample.sources??[]),...(point.sources??[]).map(s=>s.url).filter(Boolean)],label:sample.label+' '+point.description}:sample;stop=next==='inside'?'inside':'outside';$('sample').hidden=false;$('sample-title').textContent=currentSample.name+' · 山门样板';const english=huazangEnglish();$('sample-notice').textContent=english?pointInstruction(point,true)+' Elevation is unverified; no online terrain or real-world building model is enabled.':currentSample.label+' 高度基准未知，未启用在线地形或实景模型。';$('sample-notice').setAttribute('lang',english?'en':'zh-CN');sourceLinks(currentSample);drawGate(currentSample);sampleState()}
// Recovered directories can provide the temple guides even without georeferenced child scenes.
function lightweightTempleSelector(lang,onSelect){
  const en=lang==='en',points=[
    {id:'baoguo',label:'报国寺',english:'Baoguo Temple'},
    {id:'wannian',label:'万年寺',english:'Wannian Temple'},
    {id:'huazang',label:'金顶华藏寺',english:'Huazang Temple at the Golden Summit'}
  ];
  const registrations=Array.isArray(config.lightPoints)?config.lightPoints:[];
  for(const point of points){
    const rows=registrations.filter(row=>row?.siteId==='DG-01'&&row.id===point.id);
    if(rows.length!==1||!mappable(rows[0].anchor))continue;
    let source;try{source=new URL(rows[0].source);}catch{continue;}
    if(source.protocol!=='https:'||source.username||source.password)continue;
    point.anchor=rows[0].anchor;point.source=source.href;
  }
  const region=document.createElement('fieldset'),legend=document.createElement('legend');
  legend.textContent=en?'Mount Emei temple guides':'峨眉山三寺导览';region.append(legend);
  const guidance=document.createElement('p');
  guidance.textContent=en?'Choose a temple to read its guide. The map marker identifies Mount Emei’s directory reference point.':'选择寺院后可阅读对应导览。地图标记取峨眉山的目录参考点。';
  region.append(guidance);
  const reference=document.createElement('a');reference.dataset.templeCoordinateSource='';
  reference.textContent=en?'Temple reference point source':'寺院参考点出处';reference.rel='noreferrer';
  const showReference=()=>{
    reference.hidden=!selectedPoint?.source;
    if(selectedPoint?.source)reference.href=selectedPoint.source;
    else reference.removeAttribute('href');
  };
  selectedPoint=points.find(p=>p.id===singleParam('point'))||null;
  for(const point of points){
    const button=document.createElement('button');button.type='button';button.dataset.guidePoint=point.id;
    button.textContent=en?point.english:point.label;
    button.setAttribute('aria-pressed',String(selectedPoint?.id===point.id));
    button.onclick=()=>{
      selectedPoint=point;
      const u=new URL(location.href);u.searchParams.set('site','DG-01');u.searchParams.set('point',point.id);
      u.searchParams.delete('scene');u.searchParams.delete('stop');
      leaveInvitationForMap(u);
      for(const choice of region.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice===button));
      onSelect();showReference();
      if(viewer&&point.anchor)viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(point.anchor.longitude,point.anchor.latitude,5000),
        duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:1});
    };
    region.append(button);
  }
  showReference();region.append(reference);
  $('selection').append(region);
}
function select(site,preserve=false){if(!visibleSiteIds.has(site.id))return;if(!preserve)$('gate-invite-arrival')?.remove();activeSiteId=site.id;
for (const selected of markerLayer.querySelectorAll('[aria-current]')) selected.removeAttribute('aria-current');
markerForSite.get(site.id)?.setAttribute('aria-current','location');
for (const item of $('sites').querySelectorAll('button[data-site]')) {
  if (item.dataset.site === site.id) item.setAttribute('aria-current','location');
  else item.removeAttribute('aria-current');
}
$('selection').hidden=false;if(!preserve){endSolo(false);leaveRoom()}$('social').hidden=true;for(const circle of $('flat-map-svg').querySelectorAll('circle'))circle.classList.toggle('selected',circle.dataset.site===site.id);$('selection').replaceChildren();const title=document.createElement('h2');title.textContent=site.name;const note=document.createElement('p');note.textContent=mappable(site.position)?mapText('近似地理定位；高度尚未核实。场景开放范围与来源以现有导览为准。','Approximate location. Elevation remains unverified. See the guide for sources and access.'):mapText('地点坐标待核，可从目录打开档案。','Coordinates await verification. Open the archive from the directory.');const link=document.createElement('a');link.textContent='进入现有道场与导览 →';link.href='/monastery/earth/sites/'+encodeURIComponent(site.id);$('selection').append(title,note,link);const sample=samples.find(s=>s.id===site.id);const guideLanguage=()=>{const values=new URL(location.href).searchParams.getAll('lang');return values.length===1&&values[0]==='en'?'en':'zh'};const pointGuideHref=()=>{if(site.id!=='DG-01'||!['huazang','baoguo','wannian'].includes(selectedPoint?.id))return null;const lang=guideLanguage();if(currentSample?.id==='DG-01'&&selectedPoint.id==='huazang')return gateGuideUrl(lang);const url=new URL('/monastery/earth/sites/DG-01/guide/'+selectedPoint.id,location.href);url.searchParams.set('lang',lang);if(!viewer)url.searchParams.set('view','text');url.searchParams.set('globeReturn','/preview/globe?site=DG-01&point='+selectedPoint.id+'&lang='+lang);return url.pathname+url.search};const guideLink=document.createElement('a');guideLink.hidden=true;$('selection').append(guideLink);
const stewardLink=document.createElement('a');$('selection').append(stewardLink);
const firstWalkLink=['DG-01','DG-23','DG-61'].includes(site.id)?document.createElement('a'):null;
if(firstWalkLink)$('selection').append(firstWalkLink);
const syncGuideTargets=()=>{refreshMapLanguages();stewardLink.href='/monastery/earth/sites/'+encodeURIComponent(site.id)+'/steward?lang='+guideLanguage();if(site.id==='DG-01'&&selectedPoint)stewardLink.href+='&point='+encodeURIComponent(selectedPoint.id);if(!viewer)stewardLink.href+='&view=text';decorateEntry(stewardLink);stewardLink.dataset.stewardSite=site.id;stewardLink.textContent=mapText('申请担任此地主理人','Apply to steward this site');const archive=new URL('/monastery/earth/sites/'+encodeURIComponent(site.id),location.href);archive.searchParams.set('lang',guideLanguage());if(!viewer)archive.searchParams.set('view','text');if(site.id==='DG-01'&&selectedPoint)archive.searchParams.set('point',selectedPoint.id);archive.hash='site-title';link.href=archive.pathname+archive.search+archive.hash;link.dataset.siteArchive=site.id;decorateEntry(link);setPrimary(link,site,guideLanguage()==='en');if(firstWalkLink){firstWalkLink.href=archive.pathname+archive.search+'#first-walk';decorateEntry(firstWalkLink);firstWalkLink.textContent=mapText('进入第一人称初访','Open the first-person visit');if(primaryAction && site.id!=='DG-01')firstWalkLink.hidden=true}link.textContent=mapText('打开地点档案','Open site details');const href=pointGuideHref(),headerGuides=[...(document.querySelectorAll?.('header a')??[])].filter(anchor=>{const target=new URL(anchor.href,location.href);return target.origin===new URL(location.href).origin&&/^\/monastery\/earth\/sites\/DG-01\/guide\/(huazang|baoguo|wannian)$/.test(target.pathname)});for(const anchor of headerGuides)anchor.hidden=!href;if(!href)return;const en=guideLanguage()==='en',name=en?({huazang:'Huazang',baoguo:'Baoguo',wannian:'Wannian'}[selectedPoint.id]):selectedPoint.label;const guideLabel=en?'Read '+name+' text guide →':'阅读'+name+'文字导览 →';guideLink.hidden=selectedPoint.id===sample?.defaultPoint;guideLink.href=href;guideLink.textContent=guideLabel;guideLink.setAttribute('lang',en?'en':'zh-CN');for(const anchor of headerGuides){anchor.href=href;anchor.textContent=guideLabel;anchor.setAttribute('lang',en?'en':'zh-CN')}for(const action of $('selection').querySelectorAll('button'))if(action.dataset.gate==='true'){action.textContent=selectedPoint.id===sample.defaultPoint?(en?'Enter the original schematic gate':'进入原创山门示意样板'):(en?'Read text guide':'查看文字导览');action.setAttribute('lang',en?'en':'zh-CN')}};if(sample?.childPoints?.length){const points=sample.childPoints;const englishNames=site.id==='DG-01'?{baoguo:'Baoguo Temple', wannian:'Wannian Temple', huazang:'Huazang Temple at the Golden Summit',}:{};selectedPoint=points.find(p=>p.id===singleParam('point'))??points.find(p=>p.id===sample.defaultPoint)??points[0];if(huazangEnglish()){title.textContent='Huazang Temple at the Golden Summit';title.setAttribute('lang','en')}const region=document.createElement('section'),label=document.createElement('p');label.textContent='峨眉山三处子点 · 局部定位示意（非测绘地图），默认金顶华藏寺。';region.append(label);const ns='http://www.w3.org/2000/svg',map=document.createElementNS(ns,'svg');map.setAttribute('viewBox','0 0 300 180');map.setAttribute('aria-label','峨眉山三处子点定位图');const xs=points.map(p=>p.anchor.longitude),ys=points.map(p=>p.anchor.latitude),minX=Math.min(...xs),minY=Math.min(...ys),dx=Math.max(...xs)-minX||1,dy=Math.max(...ys)-minY||1;const choose=p=>{if(currentSample&&selectedPoint?.id===p.id)return;if(selectedPoint&&selectedPoint.id!==p.id){endSolo(false);practiceUI?.settleNavigation?.()}leaveRoom();$('social').hidden=true;selectedPoint=p;const gateButton=$('selection').querySelectorAll('button');for(const b of gateButton)if(b.dataset.gate==='true'){b.textContent=p.id==='huazang'?(huazangEnglish()?'Enter the original schematic gate':'进入原创山门示意样板'):'查看文字导览';b.setAttribute('lang',huazangEnglish()?'en':'zh-CN')}title.textContent=huazangEnglish()?'Huazang Temple at the Golden Summit':site.name;title.setAttribute('lang',huazangEnglish()?'en':'zh-CN');currentSample=null;$('sample').hidden=true;const u=new URL(location.href);u.searchParams.set('site',site.id);u.searchParams.set('point',p.id);u.searchParams.delete('scene');u.searchParams.delete('stop');leaveInvitationForMap(u);syncGuideTargets();for(const b of region.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.point===p.id));$('status').textContent=p.label+'：'+p.description+' 报国寺、万年寺目前以文字导览为主；金顶山门为原创示意。';const englishName=guideLanguage()==='en'&&englishNames[p.id];if(englishName){$('status').textContent=englishName+': '+pointInstruction(p,true);}$('status').setAttribute('lang',englishName?'en':'zh-CN');if(viewer)viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(p.anchor.longitude,p.anchor.latitude,5000),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:1})};for(const p of points){const englishName=guideLanguage()==='en'&&englishNames[p.id];const circle=document.createElementNS(ns,'circle');circle.setAttribute('cx',String(25+(p.anchor.longitude-minX)/dx*250));circle.setAttribute('cy',String(155-(p.anchor.latitude-minY)/dy*130));circle.setAttribute('r','9');circle.setAttribute('role','button');circle.setAttribute('tabindex','0');circle.setAttribute('aria-label',englishName||p.label);circle.setAttribute('lang',englishName?'en':'zh-CN');circle.onclick=()=>choose(p);circle.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(p)}};map.append(circle);const button=document.createElement('button');button.textContent=englishName?englishName+(p.id===sample.defaultPoint?' · Default':' · Text guide'):p.label+(p.id===sample.defaultPoint?' · 默认':' · 文字导览');button.setAttribute('lang',englishName?'en':'zh-CN');button.dataset.point=p.id;button.setAttribute('aria-pressed',String(p.id===selectedPoint.id));button.onclick=()=>choose(p);region.append(button)}region.prepend(map);$('selection').append(region)}else if(site.id==='DG-01'){lightweightTempleSelector(guideLanguage(),syncGuideTargets)}else selectedPoint=null;if(sample){const button=document.createElement('button');button.dataset.gate='true';button.textContent=huazangEnglish()?'Enter the original schematic gate':'进入原创山门示意样板';button.setAttribute('lang',huazangEnglish()?'en':'zh-CN');button.onclick=()=>{if(sample.childPoints&&selectedPoint?.id!==sample.defaultPoint){$('status').textContent=guideLanguage()==='en'?pointInstruction(selectedPoint,true):selectedPoint.label+'：'+pointInstruction(selectedPoint,false)+' 当前提供文字导览，金顶华藏寺提供原创示意山门样板。';$('status').setAttribute('lang',guideLanguage()==='en'?'en':'zh-CN');const destination=pointGuideHref();if(destination)location.href=destination;return}openSample(sample);
if(isParticleGate()){const heading=$('sample-title');heading.tabIndex=-1;heading.focus()}
};$('selection').append(button)}if(!preserve){currentSample=null;$('sample').hidden=true;const next=new URLSearchParams({site:site.id});if(selectedPoint)next.set('point',selectedPoint.id);
for(const key of ['lang','view','q','region','content','walk','rank']){const value=singleParam(key);if(value)next.set(key,value);}
const destination=new URL(location.href);
if(destination.pathname===canonicalHuazangRoom)next.set('focus',mapEntryFocus);
destination.search=next;leaveInvitationForMap(destination)}syncSelectedGuideTargets=syncGuideTargets;syncGuideTargets();addSourcesButton();if(viewer&&!currentSample&&mappable(site.position)){const p=site.position;viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(p.longitude,p.latitude,180000),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:1.2})}}
// Sites without a geographic reference remain selectable beside the map.
function updateUnlocated(rows,en){
  let group=$('unlocated-sites');
  if(!group){
    group=document.createElement('details');group.id='unlocated-sites';
    const summary=document.createElement('summary'),label=document.createElement('label');
    const select=document.createElement('select'),open=document.createElement('button');
    select.id='unlocated-site-choice';label.htmlFor=select.id;
    label.textContent=mapText('待定位地点','Unlocated site');
    open.type='button';open.textContent=mapText('查看地点','View site');
    open.onclick=()=>{const site=sites.find(s=>s.id===select.value);if(site)activateSite(site,false,select);};
    const jump=document.createElement('button');
    jump.type='button';jump.id='map-unlocated-entry';jump.setAttribute('aria-controls',group.id);
    jump.onclick=()=>{group.open=true;select.focus();};
    $('flat').after(jump);
    group.append(summary,label,' ',select,' ',open);$('count').after(group);
  }
  const select=group.querySelector('select'),previous=select.value;
  const jump=$('map-unlocated-entry');
  if(!rows.length){
    if(document.activeElement===jump)$('search').focus();
    jump.hidden=true;
    select.replaceChildren();
    if(group.contains(document.activeElement))$('search').focus();
    group.hidden=true;group.open=false;return;
  }
  jump.hidden=false;jump.textContent=en?'Map sites without a single reference point ('+rows.length+')':'地图中无单一参考点的地点（'+rows.length+'）';
  group.hidden=false;
  group.querySelector('summary').textContent=en?'Choose among '+rows.length+' unlocated sites':'选择待定位地点（'+rows.length+'）';
  select.replaceChildren(...rows.map(s=>new Option(s.id+' · '+s.name,s.id)));
  if(rows.some(s=>s.id===previous))select.value=previous;
}
function render(allowed) {
  const q = $('search').value.trim().toLowerCase();
  const rows = sites.filter(site => allowed instanceof Set ? allowed.has(site.id) :
    (site.id + site.name).toLowerCase().includes(q));
  visibleSiteIds = new Set(rows.map(site => site.id));
  drawMarkers();
  if (viewer) for (const site of sites) {
    const pin = viewer.entities.getById(site.id);
    if (pin) pin.show = visibleSiteIds.has(site.id);
  }
  const hiddenSelection = activeSiteId && !visibleSiteIds.has(activeSiteId);
  $('selection').hidden = !activeSiteId || Boolean(hiddenSelection);
  if (hiddenSelection && currentSample) {
    endSolo(false);leaveRoom();
    $('social').hidden = true;
    currentSample = null;
    $('sample').hidden = true;
  }
  const en = singleParam('lang') === 'en';
  const unlocated=rows.filter(site=>!mappable(site.position));
  updateUnlocated(unlocated,en);
  const mapped=rows.length-unlocated.length;
  const count = $('count');
  count.setAttribute('role', 'status');
  count.setAttribute('aria-live', 'polite');
  count.setAttribute('aria-atomic', 'true');
  count.textContent = rows.length + ' / ' + sites.length + (en ? ' sites' : ' 处') +
    (en?' · '+mapped+' mapped, '+unlocated.length+' unlocated.':' · 可定位 '+mapped+' 处，待定位 '+unlocated.length+' 处。') +
    (hiddenSelection ? (en ? ' · Selected site is outside the filters.' : ' · 已选地点被当前筛选隐藏。') : '');
  const list = $('sites');
  list.replaceChildren();
  for (const site of rows) {
    const li = document.createElement('li'), button = document.createElement('button');
    button.textContent = site.name + ' · ' + site.id;
    button.dataset.site = site.id;
    if (site.id === activeSiteId) button.setAttribute('aria-current', 'location');
    button.onclick = () => activateSite(site, false);
    li.append(button);
    addMarkerLabel(li,site.id,en);
    list.append(li);
  }
}
$('search').oninput=render;$('my-practice-open').onclick=async()=>{await mountDashboard();$('my-practice-dashboard').scrollIntoView({block:'start'})};$('sample-enter').onclick=()=>{const focus=isParticleGate()&&document.activeElement===$('sample-enter');if(currentSample&&stop==='outside')noteVisit('enter');stop='inside';sampleState();if(focus)$('sample-exit').focus()};$('sample-exit').onclick=()=>{const focus=isParticleGate()&&document.activeElement===$('sample-exit');stop='outside';sampleState();if(focus)$('sample-enter').focus()};$('sample-return').onclick=()=>{leaveRoom();$('social').hidden=true;const site=sites.find(s=>s.id===currentSample?.id);currentSample=null;$('sample').hidden=true;if(site){const marker=mapSoloOrigin?.site.id===site.id?mapSoloOrigin.useMap:!viewer;select(site);focusSite(site,marker)}};
let mapFailures=0,pendingCamera=restoredCamera();
function watchMapGraphics(activeViewer){
  activeViewer.canvas?.addEventListener?.('webglcontextlost',event=>{
    if(viewer!==activeViewer)return;
    event.preventDefault();
    const returnFocus=$('globe').contains(document.activeElement);
    viewer=null;pendingCamera=null;generation++;
    activeViewer.useDefaultRenderLoop=false;
    try{activeViewer.destroy();}finally{
      flatVisibility(true);
      if(joined)sendRoomCommand({type:'mode',mode:'2d'});
      drawAvatars();
      $('enable').textContent=mapText('重试三维地图','Retry 3D map');
      $('status').textContent=mapText('三维图形已中断，已切换至二维。可继续使用当前地点，或手动重试三维地图。',
        '3D graphics were interrupted. Continue at this site in 2D or retry the 3D map.');
      if(returnFocus)$('enable').focus();
    }
  },{once:true});
}
function switchToFlat(focusSelection){
  generation++;mapFailures=0;pendingCamera=null;cancelCesiumLoad?.();
  if(viewer){viewer.destroy();viewer=null}
  flatVisibility(true);
  if(joined)sendRoomCommand({type:'mode',mode:'2d'});
  $('status').textContent=mapText('二维目录已启用，可搜索和选择地点。','The 2D map is ready. Search or select a site.');
  if(focusSelection){
    const site=sites.find(item=>item.id===activeSiteId);
    if(site)focusSite(site,true);else $('search').focus();
  }
}
$('flat').onclick=()=>switchToFlat(true);
$('enable').onclick=async()=>{if(loading||viewer)return;const intent=++generation;loading=true;$('enable').setAttribute('aria-disabled','true');
$('status').setAttribute('role','status');
$('status').textContent=mapText('正在加载三维椭球地图。二维地点仍可使用。','Loading the 3D ellipsoid map. The 2D sites remain available.');
try{
  if(!window.WebGLRenderingContext)throw Error('NO_WEBGL');
  if(!window.Cesium && (!config.cesiumScript?.trim() || !config.cesiumBase?.trim()))throw Error('NO_ENGINE_CONFIG');
  if(config.cesiumBase){
    window.CESIUM_BASE_URL=new URL(config.cesiumBase.replace(/\/?$/,'/'),document.baseURI).href;
    if(!document.getElementById('cesium-widgets-css')){
      const link=document.createElement('link');
      link.id='cesium-widgets-css';link.rel='stylesheet';
      link.href=new URL('Widgets/widgets.css',window.CESIUM_BASE_URL).href;
      document.head.append(link);
    }
  }
  if(!window.Cesium)await new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const end=error=>{clearTimeout(timer);cancelCesiumLoad=null;script.onload=null;script.onerror=null;
    if(error){script.remove();reject(error);}else resolve();};
  const timer=setTimeout(()=>end(Error('LOAD_TIMEOUT')),15000);
  cancelCesiumLoad=()=>end(Error('CANCELLED'));
  script.src=config.cesiumScript;script.onload=()=>end();script.onerror=()=>end(Error('LOAD_FAILED'));document.head.append(script);
});if(intent!==generation)return;viewer=new Cesium.Viewer('globe',{requestRenderMode:true,maximumRenderTimeChange:Infinity,useDefaultRenderLoop:!document.hidden&&!pageAway,baseLayer:false,terrainProvider:new Cesium.EllipsoidTerrainProvider(),animation:false,timeline:false,baseLayerPicker:false,geocoder:false,homeButton:false,navigationHelpButton:false,sceneModePicker:false,fullscreenButton:false});watchMapGraphics(viewer);for(const site of sites){const p=site.position;if(!mappable(p))continue;viewer.entities.add({id:site.id,name:site.name,show:visibleSiteIds.has(site.id),position:Cesium.Cartesian3.fromDegrees(p.longitude,p.latitude),point:{pixelSize:7,color:Cesium.Color.GOLD}})}viewer.screenSpaceEventHandler.setInputAction(e=>{const picked=viewer.scene.pick(e.position),site=sites.find(s=>s.id===picked?.id?.id);if(site){mapEntryFocus='marker';select(site)}},Cesium.ScreenSpaceEventType.LEFT_CLICK);flatVisibility(false);viewer.resize?.();if(joined)sendRoomCommand({type:'mode',mode:'3d'});drawAvatars();$('enable').textContent=mapText('启用三维地图','Enable 3D map');$('status').textContent=mapText('三维椭球示意；未配置影像或实测地形。点击地点或使用目录。','3D ellipsoid map. Imagery and measured terrain are unavailable. Select a site or use the directory.');if(currentSample){drawGate(currentSample);syncParticles();if(joined)frameRoomEntrance();else if(!isParticleGate())gateCamera()}else{const initial=sites.find(s=>s.id===singleParam('site'));
if(initial && activeSiteId===initial.id) {
  const anchor=selectedPoint?.anchor || initial.position;
  if(mappable(anchor))viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(anchor.longitude,anchor.latitude,selectedPoint?.anchor?5000:180000),duration:0});
} else if(initial)select(initial);
}
if(pendingCamera && viewer.camera.setView) {
  const [lon,lat,height,heading,pitch,roll]=pendingCamera;
  viewer.camera.cancelFlight?.();
  viewer.camera.setView({destination:Cesium.Cartesian3.fromRadians(lon,lat,height),orientation:{heading,pitch,roll}});
}
pendingCamera=null;mapFailures=0;}catch(error){if(intent===generation){if(viewer){viewer.destroy();viewer=null}flatVisibility(true);if(joined)sendRoomCommand({type:'mode',mode:'2d'});let notice;
if(error.message==='NO_WEBGL')notice=mapText('浏览器无法使用 WebGL，可继续搜索二维目录。','WebGL is unavailable. You can still search the 2D directory.');
else if(error.message==='NO_ENGINE_CONFIG')notice=mapText('尚未配置三维资源，可继续搜索二维目录。','3D resources are not configured. You can still search the 2D directory.');
else if(error.message==='LOAD_TIMEOUT')notice=mapText('三维资源加载超时，可重试或继续搜索二维目录。','3D resources timed out. Retry or continue searching in 2D.');
else notice=++mapFailures===1 ? mapText('三维地图加载失败，可重试。','The 3D map failed to load. Retry is available.') : mapText('三维地图仍不可用，可继续使用当前地点的二维地图或文字档案。','The 3D map is still unavailable. Continue at this site in 2D or open its text archive.');
$('status').textContent=notice;
$('enable').textContent=mapText('重试三维地图','Retry 3D map')}}finally{loading=false;$('enable').removeAttribute('aria-disabled')}};

const heldRoomMoveKeys=new Set();
let roomSocket=null,myId=null,joined=false,roomState=null,practiceUI=null,voiceUI=null,singlePosition={x:0,z:8},singleWave=false,dashboardUI=null,practiceMounting=null,voiceMounting=null;
const messageListeners=new Set(),wavePresentations=new Map(),seenWaveEvents=new Map();
function syncSocialVisibility(){const valid=currentSample?.id==='DG-01'&&selectedPoint?.id==='huazang'&&stop==='inside';$('social').hidden=!valid;if(!valid){$('gate-invite-arrival')?.remove();endSolo(false);leaveRoom();return;}
  let context=$('room-location');
  if(!context){
    context=document.createElement('p');
    context.id='room-location';
    $('social').prepend(context);
  }
  context.textContent=mapText('峨眉山 · 金顶华藏寺 · 山门内 · 房间 ','Mount Emei · Golden Summit · Huazang gate interior · Room ')+roomName;
  $('room-join').lang=$('room-leave').lang=enMap?'en':'zh-CN';
}
function sendRoomCommand(command){if(!joined||roomSocket?.readyState!==WebSocket.OPEN)return false;roomSocket.send(JSON.stringify(command));return true}
async function mountDashboard(){const page=pageGeneration;$('my-practice-dashboard').hidden=false;if(dashboardUI)return;try{const module=await import('/preview/globe/globe-dashboard-client.js');if(page!==pageGeneration||pageAway||dashboardUI)return;dashboardUI=module.mountGlobeDashboard({root:$('my-practice-dashboard'),accountId:'local-guest',onContinue:()=>{if($('social').hidden){const site=sites.find(s=>s.id==='DG-01'),sample=samples.find(s=>s.id==='DG-01');select(site);selectedPoint=sample.childPoints.find(p=>p.id===sample.defaultPoint);openSample(sample,'inside')}mountPractice();$('shared-practice').scrollIntoView({block:'nearest'})}})}catch{if(page!==pageGeneration||pageAway||dashboardUI)return;$('my-practice-dashboard').textContent='本机修行统计暂不可用；未启用数据记录。'}}
async function mountPractice({solo=false}={}){
  if(pageAway||practiceUI)return;
  if(practiceMounting?.page===pageGeneration&&practiceMounting.socket===roomSocket)return practiceMounting.done;
  const request={page:pageGeneration,socket:roomSocket};practiceMounting=request;
  const current=()=>practiceMounting===request&&!pageAway&&request.page===pageGeneration&&request.socket===roomSocket;
  async function load(){
    try{
      if(!solo)await mountDashboard();
      if(!current())return;
      const module=await import('/preview/globe/globe-practice-client.js');
      if(!current())return;
      practiceUI=module.mountGlobePractice({root:$('shared-practice'),sendRoomCommand,onParticipation:()=>noteVisit('participate'),onState:()=>{},onActivity:activity=>dashboardUI?.recordActivity(activity),onPhase:syncPracticeMute,storageKey:'dg-globe-private-note-v1'});
      practiceUI.setRoomContext({joined,isLeader:roomState?.sharedTimer!=='huazang-timer-v1'&&roomState?.host===myId});
      if(roomState)practiceUI.applyRoomState(roomState.timer??{phase:'idle',durationMs:60000,startedAt:null,pausedRemaining:60000});
    }catch{
      if(current())$('shared-practice').textContent='个人静坐面板暂不可用，仍可浏览地图。';
    }finally{if(practiceMounting===request)practiceMounting=null;}
  }
  request.done=load();
  return request.done;
}
function syncPracticeMute(phase=practiceUI?.snapshot()?.state??roomState?.timer?.phase){
  const seat=roomState?.peers?.find(peer=>peer.id===myId)?.seat;
  const quiet=['ready','paused'].includes(seat);voiceUI?.setQuietListening?.(quiet);
  const muted=quiet||['running','paused'].includes(phase);
  if(voiceUI&&voiceUI.snapshot?.()?.practice!==muted)voiceUI.setPracticeMuted(muted);
}
let roomVoiceRelay=null;
async function mountVoice(){
  if(pageAway||!joined||voiceUI||voiceMounting?.page===pageGeneration&&voiceMounting.socket===roomSocket)return;
  const request={page:pageGeneration,socket:roomSocket};voiceMounting=request;
  const current=()=>voiceMounting===request&&!pageAway&&request.page===pageGeneration&&request.socket===roomSocket;
  try{const module=await import('/preview/globe/globe-voice-client.js');if(!current())return;
    voiceUI=module.mountRoomVoice({container:$('room-voice'),sendSignal:sendRoomCommand,voiceRelay:roomVoiceRelay});if(joined&&roomState?.peers?.some(p=>p.id===myId))voiceUI.setRoom({roomId:roomName,selfId:myId,peers:roomState.peers});syncPracticeMute()}catch{if(current())$('room-voice').textContent='语音面板暂不可用；房间仍保持静音。'}finally{if(voiceMounting===request)voiceMounting=null}}
function clearAvatars(){if(viewer)for(const entity of [...viewer.entities.values])if(String(entity.id).startsWith('avatar-'))viewer.entities.remove(entity)}
function globePeerName(peer,peers){
  const name=peer.name||mapText('访客','Visitor');
  const ids=peers.filter(other=>other.name===peer.name).map(other=>other.id).sort();
  return ids.length>1?name+' #'+(ids.indexOf(peer.id)+1):name;
}
// Eligibility is private to the welcomed connection. The room snapshot only names
// the current seat holder and cannot grant a visitor the right to claim that seat.
let roomHostEligible=false,roomRelativeSteps=false;
function syncHostControls(){
  const claim=$('room-host'),moderate=$('room-host-mute');
  claim.hidden=!joined||!roomHostEligible;
  claim.disabled=claim.hidden||!roomState||Boolean(roomState.host);
  moderate.hidden=!joined||!myId||roomState?.host!==myId;
  moderate.disabled=moderate.hidden;
}
const visibilityNote=document.createElement('p');
visibilityNote.id='room-join-visibility';
visibilityNote.textContent=mapText('选择加入后，同房成员可看到你的显示名、位置和动作。私人笔记仅在当前标签页可见。你可随时离开房间。',
  'When you choose to join, room members can see your display name, position and gestures. Your private note stays in this tab. You can leave at any time.');
const joinControl=$('room-join'),nameControl=$('room-name');
(nameControl.closest('label')||nameControl).before(visibilityNote);
joinControl.setAttribute('aria-describedby',[joinControl.getAttribute('aria-describedby'),visibilityNote.id].filter(Boolean).join(' '));
const presetControl=$('avatar-preset');
const appearanceChoice=document.querySelector('[data-fixed-avatar-choice]');
const presetOption=value=>Array.from(presetControl.options??[]).find(option=>option.value===value);
function reflectAppearance(){
  if(!appearanceChoice)return;
  appearanceChoice.hidden=joined&&roomState?.appearance!=='globe-preset-v1';
  const own=roomState?.peers?.find(peer=>peer.id===myId);
  if(own&&presetOption(own.preset))presetControl.value=own.preset;
}
const compassFaces={
  north:{x:0,z:1,angle:0,zh:'北'},east:{x:1,z:0,angle:90,zh:'东'},
  south:{x:0,z:-1,angle:180,zh:'南'},west:{x:-1,z:0,angle:270,zh:'西'}
};
function peerFacing(peer){
  return roomState?.roomFacing==='cardinal-v1'&&Object.hasOwn(compassFaces,peer.facing)?compassFaces[peer.facing]:null;
}
const turnControls=document.createElement('span');
turnControls.hidden=true;
for(const side of ['left','right']){
  const button=document.createElement('button');
  button.type='button';button.dataset.roomTurn=side;
  button.textContent=side==='left'?mapText('向左转身','Turn left'):mapText('向右转身','Turn right');
  button.onclick=()=>{if(joined&&roomState?.roomFacing==='cardinal-v1')sendRoomCommand({type:'turn',direction:side});};
  turnControls.append(button);
}
$('avatar-wave').before(turnControls);
const peerMotions=new Map();
const projectedBadges=new WeakMap();
let peerMotionFrame=0;
function resetPeerMotions(){
  cancelAnimationFrame(peerMotionFrame);peerMotionFrame=0;peerMotions.clear();
}
function shownPeerPosition(motion,now){
  if(!motion.from||now>=motion.start+motion.duration)return motion.to;
  const t=Math.max(0,(now-motion.start)/motion.duration);
  return {x:motion.from.x+(motion.to.x-motion.from.x)*t,z:motion.from.z+(motion.to.z-motion.from.z)*t};
}
function drawAvatars(){
  if(!currentSample||pageAway||document.hidden)return;
  cancelAnimationFrame(peerMotionFrame);peerMotionFrame=0;
  const peers=joined?(roomState?.peers??[]):[{id:'single',name:'我',position:singlePosition,preset:$('avatar-preset').value}];
  const flat=$('room-space'),ns='http://www.w3.org/2000/svg',now=performance.now();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const present=new Set(peers.map(peer=>peer.id));
  for(const id of peerMotions.keys())if(!present.has(id))peerMotions.delete(id);
  const badges=new Map(Array.from(flat.children,el=>[el.dataset.avatarMember,el]));
  clearAvatars();
  const visuals=[];
  for(const peer of peers){
    const to=peer.position??{x:0,z:8};
    let motion=peerMotions.get(peer.id);
    if(!motion||motion.to.x!==to.x||motion.to.z!==to.z){
      let from=motion&&shownPeerPosition(motion,now);
      const distance=from?Math.hypot(to.x-from.x,to.z-from.z):0;
      if(!joined||peer.id===myId||reduce||distance===0||distance>1.5)from=null;
      let duration=125;
      if(from&&!viewer){
        // On the flat map, keep the marker within half a normal 0.8-unit
        // step of its confirmed position, then ease the remaining distance.
        const tail=Math.min(distance,.4);
        if(distance>tail)from={x:to.x+(from.x-to.x)*tail/distance,z:to.z+(from.z-to.z)*tail/distance};
        duration=125*tail/.8;
      }
      motion={from,to,start:now,duration};peerMotions.set(peer.id,motion);
    }
    let group=badges.get(peer.id);
    if(!group){
      group=document.createElementNS(ns,'g');
      group.dataset.avatarMember=peer.id;
      const body=document.createElementNS(ns,'circle'),caption=document.createElementNS(ns,'text');
      body.dataset.member=peer.id;body.setAttribute('r','7');caption.dataset.member=peer.id;
      group.append(body,caption);
    }
    badges.delete(peer.id);
    const slot=flat.children[visuals.length];
    if(slot!==group)flat.insertBefore(group,slot??null);
    const circle=group.firstElementChild,label=group.lastElementChild;
    const color=presetOption(peer.preset)?.dataset.color??({sage:'#6d987c',gold:'#b9954b',plum:'#957591'}[peer.preset]??'#6d987c');
    if(circle.getAttribute('fill')!==color)circle.setAttribute('fill',color);
    const name=globePeerName(peer,peers);
    const caption=name+(peer.waving?mapText(' 挥手',' waving'):'')+(peer.palms?mapText(' 合掌',' · palms joined'):'');
    if(label.textContent!==caption)label.textContent=caption;
    const face=peerFacing(peer);
    let marker=circle.nextElementSibling===label?null:circle.nextElementSibling;
    if(face){
      if(!marker){
        marker=document.createElementNS(ns,'path');
        marker.dataset.member=peer.id;
        marker.setAttribute('d','M -3 -6 L 0 -13 L 3 -6 Z');marker.setAttribute('fill','#263e32');
        group.insertBefore(marker,label);
      }
      if(marker.dataset.facing!==peer.facing)marker.dataset.facing=peer.facing;
    }else if(marker){
      marker.remove();marker=null;
    }
    const parts=[];
    const pos=shownPeerPosition(motion,now);
    if(viewer){
      const material=Cesium.Color.fromCssColorString(color);
      for(const [part,x,y,width,height] of [['body',0,.8,.65,1.1],['left',-.5,1.05,.2,.8],['right',.5,peer.waving||(!joined&&singleWave)?1.7:1.05,.2,.8]]){
        const east=x*(face?.z??1),north=-x*(face?.x??0);
        const position=localPosition(currentSample,pos.x+east,y,pos.z+north);
        const entity=viewer.entities.add({id:'avatar-'+peer.id+'-'+part,position,orientation:Cesium.Transforms.headingPitchRollQuaternion(position,new Cesium.HeadingPitchRoll((face?.angle??0)*Math.PI/180,0,0)),box:{dimensions:new Cesium.Cartesian3(width,.35,height),material}});
        parts.push({entity,x:east,y,z:north});
      }
      const entity=viewer.entities.add({id:'avatar-'+peer.id+'-head',position:localPosition(currentSample,pos.x,1.65,pos.z),ellipsoid:{radii:new Cesium.Cartesian3(.28,.28,.28),material},label:{text:name,font:'14px sans-serif',pixelOffset:new Cesium.Cartesian2(0,-30)}});
      parts.push({entity,x:0,y:1.65,z:0});
      if(face){
        const x=face.x*.29,z=face.z*.29,y=1.64;
        const nose=viewer.entities.add({id:'avatar-'+peer.id+'-face',position:localPosition(currentSample,pos.x+x,y,pos.z+z),
          ellipsoid:{radii:new Cesium.Cartesian3(.10,.10,.10),material:Cesium.Color.fromCssColorString('#b38663')}});
        parts.push({entity:nose,x,y,z});
      }
    }
    visuals.push({motion,circle,label,parts,marker,face});
  }
  for(const departed of badges.values())departed.remove();
  function paint(time){
    peerMotionFrame=0;
    if(pageAway||document.hidden||!currentSample)return;
    let animating=false;
    for(const {motion,circle,label,parts,marker,face} of visuals){
      const pos=shownPeerPosition(motion,reduce?Infinity:time);
      animating ||= pos!==motion.to;
      const cx=110+pos.x*2,cy=110-pos.z*2;
      let drawn=projectedBadges.get(circle);
      if(!drawn){drawn={};projectedBadges.set(circle,drawn);}
      const movedX=drawn.x!==cx,movedY=drawn.y!==cy;
      if(movedX){
        circle.setAttribute('cx',String(cx));label.setAttribute('x',String(cx+10));drawn.x=cx;
      }
      if(movedY){
        circle.setAttribute('cy',String(cy));label.setAttribute('y',String(cy));drawn.y=cy;
      }
      if(marker&&(movedX||movedY||drawn.marker!==marker||drawn.angle!==face.angle)){
        marker.setAttribute('transform','translate('+cx+' '+cy+') rotate('+face.angle+')');
        drawn.marker=marker;drawn.angle=face.angle;
      }
      for(const {entity,x,y,z} of parts)entity.position=localPosition(currentSample,pos.x+x,y,pos.z+z);
    }
    viewer?.scene?.requestRender?.();
    if(animating)peerMotionFrame=requestAnimationFrame(paint);
  }
  paint(now);
}
const rosterLabelKeys=new WeakMap();
function renderPeers(){
  if(document.hidden||pageAway)return;
  turnControls.hidden=!joined||roomState?.roomFacing!=='cardinal-v1';
  syncHostControls();
  const peers=roomState?.peers??[];
  const rows=peers.map(peer=>{
    const style=roomState.appearance==='globe-preset-v1'&&presetOption(peer.preset);
    const facing=peerFacing(peer);
    return {
      id:peer.id,
      text:globePeerName(peer,peers)+(peer.id===myId?mapText('（我）',' (you)'):'')+
        (peer.muted?mapText(' · 静音',' · muted'):'')+
        (peer.waving?mapText(' · 挥手',' · waving'):'')+
        (peer.palms?mapText(' · 合掌',' · palms joined'):''),
      host:roomState.host===peer.id?mapText(' · 房间主持',' · room host'):'',
      preset:style?peer.preset:null,
      outfit:style?' · '+style.textContent:'',
      direction:facing?mapText(' · 朝'+facing.zh,' · facing '+peer.facing):''
    };
  });
  const list=$('room-peers');
  const existing=new Map(Array.from(list.children,item=>[item.dataset.member,item]));
  for(const [index,row] of rows.entries()){
    const li=existing.get(row.id)??document.createElement('li');
    existing.delete(row.id);
    const key=JSON.stringify(row);
    if(rosterLabelKeys.get(li)!==key){
      li.dataset.member=row.id;
      li.textContent=row.text;
      if(row.host){
        const role=document.createElement('span');
        role.dataset.roomHost='';
        role.textContent=row.host;
        li.append(role);
      }
      if(row.preset){
        const outfit=document.createElement('span');
        outfit.dataset.avatarPreset=row.preset;
        outfit.textContent=row.outfit;
        li.append(outfit);
      }
      if(row.direction)li.append(row.direction);
      rosterLabelKeys.set(li,key);
    }
    const current=list.children[index];
    if(current!==li)list.insertBefore(li,current??null);
  }
  for(const departed of existing.values())departed.remove();
  drawAvatars();
}
let roomDeadline,fixedPanel,fixedPending,soloEntry,soloExit,mapSoloOrigin,soloMapReturn,soloWaypoint;
async function endSolo(restoreFocus){
  if(!soloEntry)return;
  const entry=soloEntry,mapReturn=soloMapReturn,waypoint=soloWaypoint;soloEntry=null;soloMapReturn=null;soloWaypoint=null;soloExit?.remove();soloExit=null;
  practiceMounting=null;practiceUI?.dispose();practiceUI=null;
  const root=$('shared-practice');root.replaceChildren();root.hidden=true;
  if(!restoreFocus)return;
  const target=mapReturn||waypoint;
  const sceneAtExit=currentSample;
  if(target.three&&!viewer)await $('enable').onclick();
  else if(!target.three&&viewer)$('flat').onclick();
  if(soloEntry||roomSocket||pageAway||currentSample!==sceneAtExit)return;
  history.replaceState(null,'',target.path);
  if(mapReturn){
    currentSample=null;$('sample').hidden=true;$('social').hidden=true;
    select(mapReturn.site,true);
    focusSite(mapReturn.site,mapReturn.useMap);mapSoloOrigin=null;
  }else if(entry.isConnected){entry.focus();entry.scrollIntoView({block:'nearest'})}
}
async function enterSolo(entry){
  if(soloEntry===entry&&practiceMounting)return;
  if(roomSocket)leaveRoom();
  soloEntry=entry;soloWaypoint={path:location.pathname+location.search+location.hash,three:Boolean(viewer)};soloMapReturn=mapSoloOrigin?.site.id===currentSample?.id?mapSoloOrigin:null;
  await mountPractice({solo:true});
  if(soloEntry!==entry||pageAway||joined)return;
  const root=$('shared-practice');root.hidden=false;
  if(!soloExit){
    soloExit=document.createElement('button');soloExit.type='button';
    soloExit.textContent=mapText('安静退出并返回入口','Leave quietly and return');
    soloExit.onclick=()=>endSolo(true);root.append(soloExit);
  }
  const heading=root.querySelector('h3')||root;heading.tabIndex=-1;heading.focus();
  root.scrollIntoView({block:'nearest'});
}
async function reflectFixedPractice(socket){
  if(roomState?.sharedTimer!=='huazang-timer-v1')return;
  if(fixedPanel){fixedPanel.update(roomState,myId);return}
  if(fixedPending===socket)return;
  fixedPending=socket;
  try{
    const {mountFixedPracticePanel}=await import('/preview/globe/fixed-practice-panel.js');
    if(!joined||socket!==roomSocket||fixedPending!==socket)return;
    fixedPanel=mountFixedPracticePanel($('social'),sendRoomCommand);fixedPanel.update(roomState,myId);
  }catch{if(socket===roomSocket)$('room-status').textContent='共修计时面板暂不可用，可离开或重新加入。'}
  finally{if(fixedPending===socket)fixedPending=null}
}
const roomRecovery=document.createElement('div'),roomSolo=document.createElement('button'),roomSignIn=document.createElement('a');
roomRecovery.hidden=true;roomRecovery.dataset.roomRecovery='';
roomSolo.type='button';roomSolo.textContent=mapText('先继续单人步行','Continue walking alone');
roomSolo.onclick=()=>{roomRecovery.hidden=true;$('single-player').click()};
roomSignIn.href=enMap?'/en/login':'/zh/login';roomSignIn.target='_blank';roomSignIn.rel='noopener noreferrer';
roomSignIn.textContent=mapText('在新标签页登录，返回后手动加入','Sign in in a new tab, then return and join');
const roomEventReturn=document.createElement('a');
roomEventReturn.dataset.inviteEventReturn='';
roomRecovery.append(roomSignIn,' ',roomSolo);$('room-status').after(roomRecovery);
const roomSessionHint=document.querySelector('meta[name="dg-room-session"]');
let checkingAdmission=null;
let needsFreshSession=roomSessionHint?.dataset.signedIn==='false',awaitingRoomRoster=false;
function updateWorldSession(signedIn){
  const label=document.querySelector('[data-main-session]');
  if(label)label.textContent=signedIn?mapText('已通过主站登录，可自行选择是否加入房间。','Signed in through the main site. Choose whether to join the room.'):
    mapText('请通过主站登录，再返回房间。','Sign in through the main site, then return to the room.');
}
async function checkRoomAdmission(){
  const control=new AbortController();checkingAdmission=control;
  const timeout=setTimeout(()=>control.abort(),8000);
  try{
    const url=new URL(roomSessionHint.content,location.origin);
    if(url.origin!==location.origin)throw Error('Wrong session origin');
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:control.signal});
    if(checkingAdmission!==control)return false;
    if(response.status===204){needsFreshSession=false;updateWorldSession(true);return true;}
    if(response.status===403){
      needsFreshSession=false;
      $('room-status').textContent=mapText('当前账户没有本场讨论的有效许可，可继续单人游览。','Your account has no current permission for this discussion. You can walk alone.');
      showRoomRecovery(false);return false;
    }
    needsFreshSession=response.status===401;
    if(needsFreshSession)updateWorldSession(false);
    $('room-status').textContent=needsFreshSession?mapText('请先登录，返回此邀请后手动加入。','Sign in first, then return to this invitation and choose Join room.'):
      mapText('暂时无法核对会话，可稍后重试或单人步行。','Could not check the session. Retry or continue walking alone.');
  }catch{
    if(checkingAdmission!==control)return false;
    $('room-status').textContent=mapText('暂时无法核对会话，可稍后重试或单人步行。','Could not check the session. Retry or continue walking alone.');
  }finally{
    clearTimeout(timeout);
    if(checkingAdmission===control){checkingAdmission=null;$('room-join').disabled=false;}
  }
  showRoomRecovery(needsFreshSession);return false;
}
function showRoomRecovery(signIn=false){
  const params=new URL(location.href).searchParams;
  if(params.has('event')){
    roomRecovery.insertBefore(roomEventReturn,roomSolo);
    const id=singleParam('event',params),valid=/^event-[0-9]{10}$/.test(id);
    roomEventReturn.href='/world/events'+(valid?'/'+id:'')+'?lang='+(enMap?'en':'zh');
    roomEventReturn.textContent=valid?mapText('查看本场活动与预约状态','Check this event and reservation'):
      mapText('打开活动日历','Open the event calendar');
  }else roomEventReturn.remove();
  roomSignIn.hidden=!signIn;roomRecovery.hidden=false;
}
function roomControls(phase){
  heldRoomMoveKeys.clear();
  reflectAppearance();syncHostControls();
  roomRecovery.hidden=true;
  const connecting=phase==='connecting',inRoom=phase==='joined';
  $('room-join').disabled=connecting||inRoom;
  $('room-leave').disabled=!connecting&&!inRoom;
  $('room-join').textContent=phase==='disconnected'?mapText('重试加入','Retry joining'):mapText('加入房间','Join room');
  $('room-leave').textContent=connecting?mapText('取消连接','Cancel connection'):mapText('离开房间','Leave room');
}
function applyRosterGestures(peers,socket){
  const present=new Set(peers.map(peer=>peer.id));
  for(const [id,wave] of wavePresentations){
    if(!present.has(id)){clearTimeout(wave.timer);wavePresentations.delete(id);}
  }
  for(const peer of peers)peer.waving=wavePresentations.get(peer.id)?.socket===socket;
}
function clearWaveTimers(){
  for(const wave of wavePresentations.values())clearTimeout(wave.timer);
  wavePresentations.clear();
  for(const peer of roomState?.peers??[])peer.waving=false;
}
function leaveRoom(reason,phase='lobby'){roomHostEligible=false;roomRelativeSteps=false;turnControls.hidden=true;checkingAdmission?.abort();checkingAdmission=null;awaitingRoomRoster=false;resetPeerMotions();fixedPanel?.dispose();fixedPanel=null;fixedPending=null;practiceMounting=null;voiceMounting=null;clearTimeout(roomDeadline);clearWaveTimers();const socket=roomSocket;roomSocket=null;joined=false;myId=null;roomState=null;if(updateParticles)syncParticles();if(socket){if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'leave'}));socket.close()}if(roomVoiceRelay){voiceUI?.dispose();voiceUI=null;roomVoiceRelay=null}else voiceUI?.stop();practiceUI?.setRoomContext({joined:false,isLeader:false});roomControls(phase);$('room-host').disabled=true;$('room-host-mute').disabled=true;$('room-status').textContent=reason??mapText('单人模式；未加入房间。','Solo mode. You have not joined a room.');$('room-peers').replaceChildren();$('room-space').replaceChildren();clearAvatars()}
$('room-join').onclick=async()=>{
if(joined||roomSocket||checkingAdmission||$('social').hidden)return;
const params=new URL(location.href).searchParams,eventId=singleParam('event',params);
if(params.has('event')&&!/^event-[0-9]{10}$/.test(eventId)){
  leaveRoom(mapText('活动地址无效。','Invalid event link.'),'disconnected');showRoomRecovery();return;
}
if(roomSessionHint){
  $('room-join').disabled=true;
  if(!(await checkRoomAdmission())||pageAway||$('social').hidden)return;
}
endSolo(false);const url=new URL('/preview/globe/room',location.href);if(eventId)url.pathname='/world/event-rooms/'+eventId;url.protocol=url.protocol==='https:'?'wss:':'ws:';let socket;
try{socket=new WebSocket(url);}catch{leaveRoom(mapText('暂时无法连接，可重试加入。','Unable to connect. Retry joining.'),'disconnected');return;}
roomSocket=socket;roomControls('connecting');
$('room-status').textContent=mapText('正在连接临时共修房间…','Connecting to the practice room…');
roomDeadline=setTimeout(()=>{if(socket===roomSocket&&!joined)leaveRoom(mapText('连接超时，可重试加入。','Connection timed out. Retry joining.'),'disconnected');},15000);
socket.onopen=()=>{if(socket!==roomSocket)return;socket.send(JSON.stringify({type:'join',room:roomName,name:$('room-name').value.trim()||'访客',preset:$('avatar-preset').value}))};socket.onmessage=e=>{if(socket!==roomSocket)return;let msg;try{msg=JSON.parse(e.data)}catch{return}if(msg.type==='pose'){
  if(!joined||awaitingRoomRoster||msg.room!==roomName||!roomState?.peers?.some(peer=>peer.id===msg.id))return;
  if(!Object.hasOwn(compassFaces,msg.facing)||![msg.position?.x,msg.position?.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=45)||!Number.isFinite(msg.serverTime))return;
  const timer=roomState.timer;
  if(Object.hasOwn(msg,'remainingMs')&&(timer?.phase!=='running'||!Number.isFinite(msg.remainingMs)||msg.remainingMs<=0||msg.remainingMs>timer.durationMs))return;
  roomState={...roomState,serverTime:msg.serverTime,timer:msg.remainingMs===undefined?timer:{...timer,pausedRemaining:msg.remainingMs},peers:roomState.peers.map(peer=>peer.id===msg.id?{...peer,position:msg.position,facing:msg.facing}:peer)};
  if(msg.remainingMs!==undefined&&fixedPanel){
    if(fixedPanel.syncRunningClock)fixedPanel.syncRunningClock(roomState.timer);
    else fixedPanel.update(roomState,myId);
  }
  pairReceivedAt=performance.now();
  renderPeers();
  // Room listeners keep receiving the projected full view. Timer and voice controls
  // only require updates when the host sends a change to that part of the room.
  voiceUI?.onRoomMessage(roomState);
  for(const listener of messageListeners)listener(roomState);
  return;
}
if(msg.type==='zone_removed'&&msg.room===roomName){leaveRoom(mapText('主持已将你移出十分钟。','The host removed you for 10 minutes.'),'disconnected');return}if(msg.type==='welcome'){if(msg.room!==roomName||typeof msg.id!=='string'||!msg.id){leaveRoom(mapText('房间确认无效，可重试。','Invalid room confirmation. Retry joining.'),'disconnected');return}clearTimeout(roomDeadline);roomVoiceRelay=msg.voiceRelay??null;roomHostEligible=msg.mayClaimHost===true;roomRelativeSteps=msg.relativeSteps===true;myId=msg.id;joined=true;frameRoomEntrance();needsFreshSession=false;awaitingRoomRoster=true;noteVisit('participate');roomControls('joined');sendRoomCommand({type:'mode',mode:viewer?'3d':'2d',...(msg.poseUpdates===true?{poseUpdates:true,...(msg.timedPose===true?{timedPose:true}:{})}:{})});$('room-leave').disabled=false;$('room-status').textContent=mapText('已加入金顶临时共修房间，默认静音。','Joined the Golden Summit practice room. Microphone muted.');$('room-space').focus();mountPractice();mountVoice()}else if(msg.type==='state'){if(msg.room!==roomName)return;
if(awaitingRoomRoster){
  if(!Array.isArray(msg.peers)||!msg.peers.some(peer=>peer.id===myId))return;
  awaitingRoomRoster=false;
  $('room-status').textContent=mapText('已加入金顶临时共修房间，名册已确认，默认静音。','Joined the Golden Summit practice room. Your presence is confirmed. Microphone muted.');
}
roomState=msg;reflectAppearance();pairReceivedAt=performance.now();syncPracticeMute();syncParticles();reflectFixedPractice(socket);applyRosterGestures(roomState.peers??[],socket);renderPeers();practiceUI?.setRoomContext({joined,isLeader:msg.sharedTimer!=='huazang-timer-v1'&&msg.host===myId});try{practiceUI?.applyRoomState(msg.timer??{phase:'idle',durationMs:60000,startedAt:null,pausedRemaining:60000})}catch{$('room-status').textContent='房间静坐状态暂不支持，未推算进度。'};voiceUI?.setRoom({roomId:roomName,selfId:myId,peers:msg.peers??[]})}else if(msg.type==='wave'){const modern=Object.hasOwn(msg,'room')||Object.hasOwn(msg,'eventId');if(modern){const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;if(msg.room!==roomName||Object.keys(msg).sort().join(',')!=='eventId,id,room,type'||typeof msg.eventId!=='string'||!uuid.test(msg.eventId)||typeof msg.id!=='string'||!uuid.test(msg.id))return}else if(Object.keys(msg).sort().join(',')!=='id,type')return;const peer=roomState?.peers?.find(p=>p.id===msg.id);if(peer&&!document.hidden&&!pageAway){if(modern){const now=performance.now(),key=msg.room+'\0'+msg.eventId.toLowerCase();for(const [k,at]of seenWaveEvents)if(now-at>=60000)seenWaveEvents.delete(k);if(seenWaveEvents.has(key))return;if(seenWaveEvents.size>=256)seenWaveEvents.delete(seenWaveEvents.keys().next().value);seenWaveEvents.set(key,now)}clearTimeout(wavePresentations.get(msg.id)?.timer);const token={};const presentation={socket,token};wavePresentations.set(msg.id,presentation);peer.waving=true;renderPeers();presentation.timer=setTimeout(()=>{if(socket!==roomSocket||wavePresentations.get(msg.id)?.token!==token)return;wavePresentations.delete(msg.id);const current=roomState?.peers?.find(p=>p.id===msg.id);if(current){current.waving=false;renderPeers()}},1800)}}else if(msg.type==='error'){if(!joined){
if(msg.code==='room_full'||msg.code==='host_seat_reserved'){
  const text=msg.code==='host_seat_reserved'
    ?mapText('访客席已满，余下一席留给主持。可稍后重试或先独行。','Guest seats are full. The last place is reserved for the host. Retry later or walk alone.')
    :mapText('房间已满。空出名额后可重试加入，也可先独行。','The room is full. Retry joining when a place opens, or walk alone.');
  leaveRoom(text,'disconnected');
  showRoomRecovery();return;
}
leaveRoom(msg.code==='already_joined'?mapText('此账户已在其他标签页或浏览器中入房。请先在那里退出，再回到这里加入。','This account is in the room in another tab or browser. Leave there, then retry here.'):mapText('房间暂不可用，可重试或继续单人体验。','Room unavailable. Retry joining or continue in solo mode.'),'disconnected');return;}$('room-status').textContent=({walk_target:mapText('对方已离房，请重新选择。','That visitor has left. Choose another.'),walk_stale:mapText('该邀请状态已改变，请按当前状态操作。','This invitation changed. Check its current status.'),walk_busy:mapText('有一方已有待处理的邀请或同行者。','One visitor already has an invitation or partner.'),walk_rate:mapText('邀请过于频繁，请一分钟后再试。','Too many invitations. Try again in a minute.')}[msg.code]??mapText('房间操作未完成：','Room action failed: ')+msg.code)}voiceUI?.onRoomMessage(msg);for(const listener of messageListeners)listener(msg)};socket.onclose=event=>{if(socket===roomSocket&&event.code===4401){
  window.dispatchEvent(new Event('dg:session-changed'));return;
}if(socket===roomSocket){leaveRoom(mapText('连接已结束，可重试加入。','Disconnected. Retry joining.'),'disconnected');showRoomRecovery(needsFreshSession)}};socket.onerror=()=>{if(socket===roomSocket){leaveRoom(mapText('房间连接失败，可重试或继续单人体验。','Connection failed. Retry joining or continue in solo mode.'),'disconnected');showRoomRecovery(needsFreshSession)}}};
$('room-leave').onclick=()=>leaveRoom();$('room-host').onclick=()=>{if(roomHostEligible&&joined&&!roomState?.host)sendRoomCommand({type:'hostcreate'})};$('room-host-mute').onclick=()=>sendRoomCommand({type:'hostmute'});$('single-player').onclick=e=>{if(joined||roomSocket||checkingAdmission)leaveRoom();void enterSolo(e.currentTarget);drawAvatars()};$('avatar-preset').onchange=()=>{if(joined){if(roomState?.appearance==='globe-preset-v1')sendRoomCommand({type:'appearance',preset:presetControl.value});}else drawAvatars()};
function move(direction){if($('social').hidden)return;const own=joined?roomState?.peers?.find(p=>p.id===myId)?.position:singlePosition;if(!own)return;const delta={north:[0,.8],south:[0,-.8],west:[-.8,0],east:[.8,0]}[direction];const position={x:Math.max(-45,Math.min(45,own.x+delta[0])),z:Math.max(-45,Math.min(45,own.z+delta[1]))};if(joined)sendRoomCommand(roomRelativeSteps?{type:'step',direction}:{type:'position',...position});else{singlePosition=position;drawAvatars()}if(viewer)viewer.camera.flyTo({destination:localPosition(currentSample,position.x,5,position.z-10),orientation:{heading:0,pitch:-.3,roll:0},duration:0})}
for(const button of document.querySelectorAll('[data-move]'))button.onclick=()=>{move(button.dataset.move);$('room-space').focus()};
const roomSpace=$('room-space');
const roomMoveDirections={w:'north',ArrowUp:'north',s:'south',ArrowDown:'south',a:'west',ArrowLeft:'west',d:'east',ArrowRight:'east'};
const movementKey=e=>e.code||e.key.toLowerCase();
document.addEventListener('keydown',e=>{
  if(e.target!==roomSpace&&!roomSpace.contains?.(e.target))return;
  if(e.target.closest('input,textarea,select,button,[contenteditable]')||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return;
  const direction=roomMoveDirections[e.key.length===1?e.key.toLowerCase():e.key];
  if(!direction||$('social').hidden)return;
  e.preventDefault();
  const key=movementKey(e);
  if(e.repeat&&!heldRoomMoveKeys.has(key))return;
  heldRoomMoveKeys.add(key);move(direction);
});
document.addEventListener('keyup',e=>heldRoomMoveKeys.delete(movementKey(e)));
roomSpace.addEventListener('focusout',e=>{if(!roomSpace.contains(e.relatedTarget))heldRoomMoveKeys.clear()});
window.addEventListener('blur',()=>heldRoomMoveKeys.clear());$('avatar-wave').onclick=()=>{if(joined)sendRoomCommand({type:'wave'});else{singleWave=!singleWave;drawAvatars()}};
function globeVisibility(){
  if(viewer){
    viewer.useDefaultRenderLoop=!pageAway&&!document.hidden;
    if(viewer.useDefaultRenderLoop){viewer.resize?.();viewer.scene?.requestRender?.();}
  }
  if(pageAway||document.hidden){heldRoomMoveKeys.clear();clearWaveTimers();resetPeerMotions();}else if(joined)renderPeers();else drawAvatars();
}
// A host session change invalidates room membership and any tab-private material.
const sessionMarker='dg-room-session-change-v1';
function readSessionMarker(){try{return localStorage.getItem(sessionMarker)}catch{return null}}
let lastSessionMarker=readSessionMarker(),applyingSiblingChange=false;
window.addEventListener('dg:session-changed',()=>{
  if(!applyingSiblingChange){
    try{lastSessionMarker=crypto.randomUUID();localStorage.setItem(sessionMarker,lastSessionMarker)}catch{}
  }
  pageGeneration++;
  nameControl.value='';
  presetControl.value='sage';
  needsFreshSession=true;updateWorldSession(false);
  leaveRoom(mapText('会话已变更，已退出房间。','Session changed. You have left the room.'));
  showRoomRecovery(true);
  voiceUI?.dispose?.();voiceUI=null;
  dashboardUI?.dispose?.();dashboardUI=null;
  $('my-practice-dashboard').replaceChildren();$('my-practice-dashboard').hidden=true;
});
function checkSessionMarker(){
  const marker=readSessionMarker();
  if(!marker||marker===lastSessionMarker)return;
  lastSessionMarker=marker;applyingSiblingChange=true;
  try{window.dispatchEvent(new Event('dg:session-changed'))}finally{applyingSiblingChange=false}
}
window.addEventListener('storage',event=>{if(event.key===sessionMarker)checkSessionMarker()});
window.addEventListener('pageshow',checkSessionMarker);
document.addEventListener('visibilitychange',globeVisibility);
window.addEventListener('pagehide',()=>{
  endSolo(false);resumePractice=Boolean(practiceUI||practiceMounting);pageAway=true;pageGeneration++;generation++;cancelCesiumLoad?.();globeVisibility();
  leaveRoom();practiceUI?.dispose();practiceUI=null;voiceUI?.dispose?.();voiceUI=null;
  dashboardUI?.dispose?.();dashboardUI=null;
});
window.addEventListener('pageshow',()=>{pageAway=false;globeVisibility();if(resumePractice&&!$('social').hidden)mountPractice();resumePractice=false;});

roomControls('lobby');
flatMap();render();
// The embedded list works before the optional directory and source tools arrive.
const extrasStatus=document.createElement('p');
extrasStatus.setAttribute('role','status');
extrasStatus.dataset.resource='map-tools';
$('search').after(extrasStatus);
let extrasAttempt=0;
async function loadDirectoryTools() {
  const attempt=++extrasAttempt;
  extrasStatus.textContent=mapText('正在载入目录与来源工具…','Loading directory and source tools…');
  let timer;
  try {
    const module=await Promise.race([
      import('/monastery/earth/directory-interaction.js'+(attempt===1?'':'?retry='+attempt)),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),15000);})
    ]);
    clearTimeout(timer);
    extrasStatus.remove();
    mapWalkStops=module.mapWalkStops;
    siteMarkerInfo=module.siteMarkerInfo;
    for(const button of $('sites').querySelectorAll('button[data-site]')){
      addMarkerLabel(button.parentElement,button.dataset.site,enMap);
    }
    primaryAction=module.sitePrimaryAction;
    syncSelectedGuideTargets();
    mountSources=module.mountMapSources;
    addSourcesButton();
    await module.mountGlobeFilters($('search'), allowed=>{
      const active=document.activeElement,restore=$('sites').contains(active) || markerLayer.contains(active);
      render(allowed);syncSelectedGuideTargets();
      const selected=sites.find(site=>site.id===activeSiteId);
      if(restore && selected && visibleSiteIds.has(selected.id))focusSite(selected,mapEntryFocus==='marker');
    });
  } catch {
    extrasStatus.textContent=attempt===1 ? mapText('目录工具加载失败。','Directory tools failed to load.') :
      mapText('目录工具仍不可用。已载入的地点列表可继续使用。','Directory tools are still unavailable. The loaded sites remain available.');
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent=mapText('重试目录工具','Retry directory tools');
    retry.onclick=loadDirectoryTools;
    const fallback=document.createElement('a');
    const target=()=>$('selection').querySelector('[data-site-archive]')?.href || '/monastery/earth?lang='+(enMap?'en':'zh')+'&view=text';
    fallback.href=target();
    fallback.onclick=()=>{fallback.href=target();};
    fallback.textContent=mapText('打开文字档案','Open text archive');
    extrasStatus.append(' ',retry,' ',fallback);
  } finally {clearTimeout(timer);}
}
loadDirectoryTools();
const params=new URL(location.href).searchParams;
const roomInvitation=isGateInvite(params);
if(params.has('room')&&!roomInvitation){
  const url=new URL(location.href);url.searchParams.delete('room');
  history.replaceState(null,'',url.pathname+url.search+url.hash);
}
const initial=sites.find(s=>s.id===singleParam('site',params));if(initial){select(initial,true);if(['marker','list','unlocated'].includes(singleParam('focus',params)))focusSite(initial,mapEntryFocus==='marker');const sample=samples.find(s=>s.id===initial.id);if(sample&&singleParam('scene',params)==='gate'){if(!sample.childPoints||selectedPoint?.id===sample.defaultPoint)openSample(sample,singleParam('stop',params));else $('status').textContent='该子点目前提供文字导览，尚无山门样板；可选择金顶华藏寺。'}}
if(pendingCamera && initial)void $('enable').onclick();
if(roomInvitation&&!$('social').hidden){
  const lang=enMap?'en':'zh-CN';
  $('room-status').textContent=enMap?'Huazang invitation · '+roomName+'. Choose Join room to enter.':'华藏寺邀请 · '+roomName+'。点击加入房间后才会进入。';
  $('room-join').textContent=mapText('加入房间','Join room');
  $('room-status').lang=lang;
  $('room-join').lang=lang;
  const arrival=document.createElement('section');
  arrival.id='gate-invite-arrival';arrival.lang=lang;
  const title=document.createElement('strong');
  title.textContent=mapText('同游邀请','Courtyard invitation');
  const location=document.createElement('p');
  location.textContent=$('room-location').textContent;
  const controls=document.createElement('button');
  controls.type='button';
  controls.textContent=mapText('查看入房选项','View room entry options');
  controls.onclick=()=>{const next=$('room-name');next.scrollIntoView({block:'center'});next.focus({preventScroll:true});};
  arrival.append(title,location,controls);
  (document.querySelector('main')||document.body).prepend(arrival);
  if(needsFreshSession)showRoomRecovery(true);
}
})();
