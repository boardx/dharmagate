export function walkModeControls(tr){
  return '<div class="walk-tools"><button id="walk-free" type="button">'+tr('自由走','Free walk')+'</button> '+
    '<button id="walk-guide" type="button">'+tr('导览行进','Guided walk')+'</button> '+
    '<span id="walk-mode-status" role="status"></span></div>';
}

export function visitNavigation(stops,canvas,lang,moveTo,rest){
  const get=id=>document.getElementById(id),text=(zh,en)=>lang?en:zh;
  let paused=false,latest={x:0,z:12,yaw:0};
  const linear=Number.isFinite(stops[0].z);
  const end=stops.at(-1).z,length=12-end;
  const profile=stops[0].distanceProfile,canyon=stops[0].canyonPath;
  const quality=get('first-walk') && get('campus-quality');
  if(quality){
    const preference='first-visit-graphics';
    const restoreQuality=()=>{try{quality.value=sessionStorage.getItem(preference)==='low'?'low':'normal';}catch{}};
    restoreQuality();
    if(quality.parentElement.hasAttribute('data-quality-entry'))quality.parentElement.hidden=false;
    window.addEventListener('pageshow',restoreQuality);
    quality.addEventListener('change',()=>{try{sessionStorage.setItem(preference,quality.value);}catch{}});
  }
  const gate=get('emei-gate-side');
  const gateZ=gate?Number(gate.dataset.gateZ):null;
  const particleGate=get('summit-static-particles');
  let crossedOpening=false;
  const zonePanel=get('summit-zones');
  const zones=zonePanel?[...zonePanel.querySelectorAll('[data-summit-zone]')].map(button=>({
    button,id:button.dataset.summitZone,x:Number(button.dataset.x),z:Number(button.dataset.z)
  })):[];
  for(const zone of zones)zone.button.onclick=()=>{
    rest();crossedOpening=false;setMode('map');moveTo(zone.x,zone.z,latest.yaw);
    canvas.focus({preventScroll:true});
    canvas.scrollIntoView({block:'nearest',behavior:'instant'});
  };

  const inbound=get('canyon-inbound');
  if(inbound)inbound.onchange=()=>{rest();update(latest.x,latest.z,latest.yaw);canvas.focus();};
  function trackCanyon(x,z,yaw){
    let along=0,offset=Infinity;
    for(let i=1;i<canyon.length;i++){
      const a=canyon[i-1],b=canyon[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
      const gap=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      if(gap<offset){offset=gap;along=a[3]+(b[3]-a[3])*t;}
    }
    const total=canyon.at(-1)[3],back=inbound.checked;
    const goal=Math.max(0,Math.min(total,along+(back?-7:7)));
    const i=Math.max(1,canyon.findIndex(p=>p[3]>=goal)),a=canyon[i-1],b=canyon[i];
    const t=(goal-a[3])/(b[3]-a[3]);
    const target=Math.atan2(a[0]+(b[0]-a[0])*t-x,z-a[1]-(b[1]-a[1])*t);
    const angle=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
    const arrived=offset<1.5&&(back?along<.8:along>total-.8);
    const arrivalText=stops[0].arrivalText?.[back?0:1]?.[lang];
    const cue=arrived?(arrivalText||(back?text('已回到谷口。','Back at the valley entrance.'):text('已到橡树林歇脚处。','At the oak-grove pause.'))):
      Math.abs(angle)<.09?text('沿浅色小径向前。','Follow the pale path ahead.'):
      angle>0?text('向右转，看下一段浅色小径。','Turn right toward the next pale stretch.'):text('向左转，看下一段浅色小径。','Turn left toward the next pale stretch.');
    if(get('canyon-cue').textContent!==cue)get('canyon-cue').textContent=cue;
    return {along,offset,total};
  }
  function distanceOnProfile(z){
    let distance=0;
    for(let i=1;i<profile.length;i++){
      const [a,y]=profile[i-1],[b,h]=profile[i];
      const fraction=Math.max(0,Math.min(1,(a-z)/(a-b)));
      distance+=fraction*Math.hypot(a-b,h-y);
      if(fraction<1)break;
    }
    return distance;
  }
  let cursor=-1,mode='free';
  function setMode(value){
    if(!['map','guide','free'].includes(value))return;
    mode=value;canvas.dataset.walkMode=value;
    get('walk-mode-status').textContent={map:text('地图直达','Map arrival'),guide:text('导览行进','Guided walk'),free:text('自由走','Free walk')}[value];
    for(const key of ['free','guide'])get('walk-'+key).setAttribute('aria-pressed',String(value===key));
  }
  for(const key of ['free','guide'])get('walk-'+key).onclick=()=>{rest();setMode(key);canvas.focus({preventScroll:true});};
  setMode('free');
  function update(x,z,yaw,obstruction=''){
    const previous=latest;
    latest={x,z,yaw,obstruction};
    if(zonePanel){
      const zone=zones.find(item=>Math.hypot(x-item.x,z-item.z)<1.75);
      const id=zone?.id||'path';
      if(zonePanel.dataset.zone!==id){
        zonePanel.dataset.zone=id;
        zonePanel.querySelector('[data-current-zone]').textContent=zone?zone.button.textContent:text('区域间步道','Connecting path');
        for(const item of zones)item.button.setAttribute('aria-pressed',String(item===zone));
      }
    }
    if(gate){
      const side=z>gateZ+.35?'approach':z<gateZ-.35?'court':'threshold';
      let particleStage='';
      if(particleGate){
        if(z>=gateZ)crossedOpening=false;
        else if(previous.z>=gateZ&&Math.abs(previous.x)<1.5&&Math.abs(x)<1.5&&Math.hypot(x-previous.x,z-previous.z)<.5)crossedOpening=true;
        particleStage=crossedOpening?'crossed':Math.hypot(x,gateZ-z)<5?'near':'far';
      }
      if(gate.dataset.side!==side||gate.dataset.stage!==particleStage){
        gate.dataset.side=side;gate.dataset.stage=particleStage;
        gate.textContent=side==='approach'?text('门前一侧','Approach side of the gate'):side==='court'?text('门后一侧','Courtyard side of the gate'):text('与门槛齐平','Level with the threshold');
        if(particleGate)gate.textContent+=' · '+({far:text('远看粒子门','Gate from afar'),near:text('靠近粒子门','Near the particle gate'),crossed:text('已穿过门洞','Through the opening')})[particleStage];
      }
    }
    const current=stops.findIndex(stop=>stop.id===canvas.dataset.stop);
    if(current>=0)cursor=current;
    if(linear){
      const track=canyon?trackCanyon(x,z,yaw):null;
      const along=Math.min(length,Math.max(0,12-z));
      const offset=track?track.offset:Math.hypot(x,z-Math.max(end,Math.min(12,z)));
      let index=current>=0?current:stops.findIndex(s=>s.z<z);
      if(index<0)index=stops.length-1;
      const info=get('visit-distance');
      const line=track?track.along.toFixed(1)+' / '+track.total.toFixed(0)+' '+text('模型米','model m'):profile?distanceOnProfile(z).toFixed(1)+' / '+distanceOnProfile(end).toFixed(0)+' '+text('模型米','model m'):
        along.toFixed(1)+' / '+length+' '+text('场景单位','scene units');
      if(info.textContent!==line)info.textContent=line;
      const boundary=obstruction==='boundary'?text('已到场景边界，转身或回到最近路标。','Scene boundary. Turn back or return to the nearest sign. '):'';
      const status=boundary+(paused?text('已暂停 · ','Paused · '):'')+(offset>2?text('偏离步道 · ','Off the path · '):'')+
        (current>=0?text('当前站 · ','Current stop · '):text('走向 · ','Walk to · '))+stops[index].name[lang]+
        (current>=0&&index<stops.length-1?text(' · 下一站 · ',' · Next · ')+stops[index+1].name[lang]:'');
      if(get('campus-status').textContent!==status)get('campus-status').textContent=status;
      const row=get('stop-'+stops[index].id),note=get('visit-note'),target=row.querySelector('a').href;
      const textMode=document.querySelector('[data-walk-text-mode]');
      if(textMode && textMode.getAttribute('href')!==row.dataset.textNotes)textMode.setAttribute('href',row.dataset.textNotes);
      if(note.href!==target)note.href=target;
    }
    get('visit-prev').disabled=previousIndex()<0;
    get('visit-next').disabled=nextIndex()>=stops.length;
  }
  function previousIndex(){
    if(canvas.dataset.stop!=='path')return cursor-1;
    return linear?stops.findLastIndex(s=>s.z>latest.z):cursor;
  }
  function nextIndex(){
    if(!linear||canvas.dataset.stop!=='path')return cursor+1;
    const next=stops.findIndex(s=>s.z<latest.z);
    return next<0?stops.length:next;
  }
  function orient(i){
    if(!stops[i])return;
    const [w,e,n,s]=stops[i].bounds;
    rest();setMode('guide');moveTo((w+e)/2,(n+s)/2,0);
  }
  get('visit-prev').onclick=()=>orient(previousIndex());
  get('visit-next').onclick=()=>orient(nextIndex());
  get('visit-pause').onclick=()=>{
    paused=!paused;rest();get('visit-pause').textContent=paused?text('继续','Resume'):text('暂停','Pause');
    get('visit-pause').setAttribute('aria-pressed',String(paused));update(latest.x,latest.z,latest.yaw,latest.obstruction);
  };
  return {update,goTo:orient,paused:()=>paused,setMode,manual(){if(mode!=='free')setMode('free');},
    snapshot:()=>({mode,cursor,...(particleGate?{crossedOpening}:{}),...(inbound?{inbound:inbound.checked}:{})}),restore(value){
      if(!value)return;
      if(particleGate)crossedOpening=value.crossedOpening===true;
      if(inbound)inbound.checked=value.inbound===true;
      if(Number.isInteger(value.cursor)&&value.cursor>=-1&&value.cursor<stops.length)cursor=value.cursor;
      setMode(value.mode);
    }};
}
