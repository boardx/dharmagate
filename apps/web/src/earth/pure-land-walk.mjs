import {calendarContext} from './chapter-calendar-context.mjs';
import {integrateWalk,manualWalkSpeed,slideWalk} from './walk-motion.mjs';
import {pureLandPath} from './pure-land-observations.mjs';

const path=pureLandPath+'/walk';
export const walkAsset=path+'/controls.js';
export function isPureLandWalk(route){return route===path||route===walkAsset;}

export function addPureLandWalk(html,url){
  if(url.pathname.replace(/\/$/,'')!==pureLandPath||url.searchParams.has('observation'))return html;
  const en=url.searchParams.get('lang')==='en';
  return html.replace('</h1>','</h1><a id="walk-entry" href="'+path+'?lang='+(en?'en':'zh')+calendarContext(url)+'">'+(en?'Walk among the landmarks':'步行探访地标')+'</a>');
}

// Dimensions and layout are original illustrative scene units. Only the subjects
// (nets, tree rows and lotus colours) are drawn from the chapter's cited text.
const landmarks=[
  {id:'net',names:['宝网','Jewelled net'],x:0,z:0,w:3,d:.28,h:2.5,color:'#bc8d49'},
  {id:'trees',names:['行树','Rows of trees'],x:-3,z:2,w:.62,d:.62,h:2.35,color:'#658c69'},
  {id:'lotuses',names:['四色莲池','Four-colour lotus pond'],x:3.5,z:1,w:2.1,d:2,h:.38,color:'#4b8386'}
];
const solids=landmarks.map(v=>({...v}));
for(let i=1;i<7;i++)solids.push({...landmarks[1],z:2-i*1.6});
const gate={id:'gate',x:0,z:5.4,w:.24,d:.3,h:2.5,color:'#976e47'};
solids.push({...gate,x:-1.15},{...gate,x:1.15});
const lintel={...gate,w:2.55,h:.24,base:2.5};
const unit=52;
function block(v){
  const w=v.w*unit,d=v.d*unit,h=v.h*unit;
  const style=(width,height,transform)=>'width:'+width+'px;height:'+height+'px;transform:translate(-50%,-50%) '+transform;
  const face=(width,height,transform,cls='')=>'<i class="'+cls+'" style="'+style(width,height,transform)+'"></i>';
  return '<div class="block '+v.id+'" style="transform:translate3d('+v.x*unit+'px,'+(-h/2-(v.base||0)*unit)+'px,'+v.z*unit+'px);--tone:'+v.color+'">'+
    face(w,h,'translateZ('+d/2+'px)')+face(w,h,'rotateY(180deg) translateZ('+d/2+'px)')+
    face(d,h,'rotateY(90deg) translateZ('+w/2+'px)')+face(d,h,'rotateY(-90deg) translateZ('+w/2+'px)')+
    face(w,d,'rotateX(90deg) translateZ('+h/2+'px)','top')+'</div>';
}
export function renderPureLandWalk(url){
  const en=url.searchParams.get('lang')==='en',t=(zh,eng)=>en?eng:zh,lang=en?'en':'zh';
  return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+t('极乐国土地标漫游','Sukhāvatī landmark walk')+'</title><style>'+
    '*{box-sizing:border-box}body{margin:0;background:#f4f1e8;color:#213c34;font:1rem/1.5 system-ui}main{max-width:54rem;margin:auto;padding:1rem}a{color:#245044}button,a{min-height:44px}button{padding:.45rem .8rem;font:inherit;color:inherit;background:#fffaf0;border:1px solid #738477;border-radius:.3rem}button:focus-visible,a:focus-visible,#view:focus-visible{outline:3px solid #ac6923}h1{font:2rem Georgia,serif}#view{position:relative;height:clamp(14rem,48vh,27rem);overflow:hidden;perspective:340px;background:linear-gradient(#c8dbdf,#f3e8bc 53%,#abb896 54%,#819877);touch-action:none}#world,.block,.block i,.ground{position:absolute;transform-style:preserve-3d}#world{top:50%;left:50%}.ground{width:728px;height:832px;transform:translate(-50%,-50%) rotateX(90deg);background:repeating-linear-gradient(0deg,#a6b494 0 50px,#9aa987 51px 52px);border:4px solid #657650}.block i{background:var(--tone);border:1px solid #3b493e}.net i{background:repeating-linear-gradient(45deg,transparent 0 8px,#b2843b 9px 12px),repeating-linear-gradient(-45deg,transparent 0 8px,#b2843b 9px 12px)}.trees i{background:linear-gradient(#486d54 0 54%,#728e63 55% 68%,#76664b 69%)}.lotuses .top{background:radial-gradient(ellipse at 22% 26%,#4377c3 0 8%,transparent 9%),radial-gradient(ellipse at 70% 32%,#edcf68 0 9%,transparent 10%),radial-gradient(ellipse at 28% 66%,#ce655d 0 9%,transparent 10%),radial-gradient(ellipse at 75% 72%,#fff8e4 0 9%,transparent 10%),#6d9995}.controls{display:flex;flex-wrap:wrap;gap:.4rem;margin:.6rem 0}.controls button{touch-action:none;user-select:none}.controls button[aria-pressed=true]{background:#d1e1ce}#near{display:block;min-height:1.7em}</style>'+
    '<main><a data-walk-return href="'+pureLandPath+'?lang='+lang+calendarContext(url)+'#walk-entry">'+t('返回章节观察图','Return to the chapter illustration')+'</a><h1>'+t('极乐国土地标漫游','Sukhāvatī landmark walk')+'</h1><p>'+t('前方是宝网，左边是行树，右边是莲池。身后的木门标记入口。按住方向按钮或使用方向键步行与转向，也可拖动画面转身。','The net is ahead, the tree rows on the left and the lotus pond on the right. The wooden gate behind you marks the entrance. Hold the controls or arrow keys to walk and turn, or drag the view to turn.')+'</p>'+
    '<p hidden id="return-status" data-return-status role="status"></p><div id="view" tabindex="0" role="region" aria-label="'+t('第一人称地标步道','First-person landmark path')+'"><div id="world" aria-hidden="true"><div class="ground"></div>'+[...solids,lintel].map(block).join('')+'</div></div><div class="controls">'+
    ['forward','back','left','right'].map((k,i)=>'<button data-move="'+k+'" aria-pressed="false">'+[t('前进','Forward'),t('后退','Back'),t('左转','Turn left'),t('右转','Turn right')][i]+'</button>').join('')+'</div><button id="reset">'+t('回到入口','Return to entrance')+'</button> <output id="near" aria-live="polite"></output><a id="reading" hidden>'+t('阅读此处经文','Read this passage')+'</a><p>'+t('依据本章所引《佛说阿弥陀经》制作的原创空间示意。','An original spatial illustration based on the Amitābha Sutra passages cited in this chapter.')+'</p><noscript>'+t('步行需要 JavaScript，上方链接可返回章节地图及观察点列表。','Walking requires JavaScript. Use the chapter link above for the observation list.')+'</noscript></main><script type="module" src="'+walkAsset+'"></script></html>';
}
function mount(solids,unit,speed){
  const $=s=>document.querySelector(s),view=$('#view'),world=$('#world'),near=$('#near'),reading=$('#reading');
  const en=document.documentElement.lang==='en',index=en?1:0;
  const spawn={x:0,z:5,yaw:0},pose={...spawn},motion={vx:0,vz:0};
  const keys=new Map(),pointers=new Map(),drag=new Map();
  const readingKey=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  const controls=[...document.querySelectorAll('[data-move]')];
  let frame=0,last=0,active;
  function render(){
    const {x,z,yaw}=pose;
    world.style.transform='translateZ(340px) rotateY('+yaw+'rad) translate3d('+(-x*unit)+'px,'+1.55*unit+'px,'+(-z*unit)+'px)';
    Object.assign(view.dataset,{x,z,yaw});
    let nearest,minimum=1.55;
    for(const o of solids){
      if(!o.names)continue;
      const dist=Math.hypot(Math.max(Math.abs(x-o.x)-o.w/2,0),Math.max(Math.abs(z-o.z)-o.d/2,0));
      if(dist<minimum){minimum=dist;nearest=o;}
    }
    const id=nearest?.id||(Math.hypot(x-spawn.x,z-spawn.z)<.5?'entrance':'path');
    if(active===id)return;
    active=id;view.dataset.point=id;
    near.textContent=nearest?(en?'Nearby · ':'附近 · ')+nearest.names[index]:id==='entrance'?(en?'Entrance':'入口'):(en?'On the path':'步道上');
    reading.hidden=!nearest;
    if(nearest){
      const target=new URL($('[data-walk-return]').href);
      target.searchParams.set('observation',id);target.searchParams.set('walk',readingKey);target.hash='passage';
      reading.href=target.href;
    }
    else reading.removeAttribute('href');
  }
  function obstructed(_x,_z,x,z){
    const radius=.25;
    if(Math.abs(x)>7-radius||Math.abs(z)>8-radius)return 'edge';
    return solids.find(o=>Math.abs(x-o.x)<o.w/2+radius&&Math.abs(z-o.z)<o.d/2+radius)?.id;
  }
  function tick(now){
    frame=0;
    const dt=Math.min(.05,(now-last)/1000);last=now;
    const held=new Set([...keys.values(),...pointers.values()]),axis=(a,b)=>Number(held.has(a))-Number(held.has(b));
    pose.yaw+=axis('right','left')*1.5*dt;
    const forward=axis('forward','back')*speed;
    integrateWalk(motion,Math.sin(pose.yaw)*forward,-Math.cos(pose.yaw)*forward,dt);
    const next=slideWalk(pose.x,pose.z,motion.dx,motion.dz,obstructed);
    pose.x=next.x;pose.z=next.z;
    if(next.obstruction)view.dataset.contact=next.obstruction;
    render();
    if(held.size||motion.vx||motion.vz)frame=requestAnimationFrame(tick);
  }
  function start(){if(!frame){last=performance.now();frame=requestAnimationFrame(tick);}}
  function paintKeys(){for(const b of controls)b.setAttribute('aria-pressed',String([...pointers.values(),...keys.values()].includes(b.dataset.move)));}
  function clear(){keys.clear();pointers.clear();drag.clear();motion.vx=motion.vz=0;cancelAnimationFrame(frame);frame=0;paintKeys();}
  for(const b of controls){
    b.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();view.focus({preventScroll:true});b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,b.dataset.move);paintKeys();start();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{pointers.delete(e.pointerId);paintKeys();});
    b.addEventListener('click',e=>{
      if(e.detail!==0)return;
      // Native keyboard/assistive button activation also performs a single step.
      const action=b.dataset.move;
      if(action==='left'||action==='right')pose.yaw+=(action==='left'?-1:1)*.2;
      else{
        const step=action==='forward'?.3:-.3;
        const next=slideWalk(pose.x,pose.z,Math.sin(pose.yaw)*step,-Math.cos(pose.yaw)*step,obstructed);
        pose.x=next.x;pose.z=next.z;
      }
      render();
    });
  }
  const codes={ArrowUp:'forward',KeyW:'forward',ArrowDown:'back',KeyS:'back',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
  view.addEventListener('keydown',e=>{if(!codes[e.code]||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;e.preventDefault();if(!e.repeat){keys.set(e.code,codes[e.code]);paintKeys();start();}});
  window.addEventListener('keyup',e=>{keys.delete(e.code);paintKeys();});
  view.addEventListener('blur',clear);
  view.addEventListener('pointerdown',e=>{if(e.button!==0||drag.size)return;view.focus({preventScroll:true});drag.set(e.pointerId,e.clientX);view.setPointerCapture(e.pointerId);});
  view.addEventListener('pointermove',e=>{if(!drag.has(e.pointerId))return;pose.yaw+=(e.clientX-drag.get(e.pointerId))*.008;drag.set(e.pointerId,e.clientX);render();});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,e=>drag.delete(e.pointerId));
  window.addEventListener('blur',clear);window.addEventListener('pagehide',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  $('#reset').addEventListener('click',()=>{clear();Object.assign(pose,spawn);delete view.dataset.contact;render();view.focus({preventScroll:true});});
  const poseKey='dg.pure-land.reading-position';
  reading.addEventListener('click',()=>{
    clear();
    try{sessionStorage.setItem(poseKey,JSON.stringify({point:active,pose,key:readingKey,
      calendar:new URL(reading.href).searchParams.get('calendarPage')}));}catch{}
  });
  const here=new URL(location.href),resume=here.searchParams.get('resume');
  if(resume){
    let restored=false;
    try{
      const saved=JSON.parse(sessionStorage.getItem(poseKey));
      if(saved&&here.searchParams.getAll('resume').length===1&&here.searchParams.getAll('walk').length===1&&saved.key===here.searchParams.get('walk')&&
         saved.point===resume&&saved.calendar===here.searchParams.get('calendarPage')&&
         ['x','z','yaw'].every(k=>Number.isFinite(saved.pose?.[k]))&&!obstructed(0,0,saved.pose.x,saved.pose.z)){
        Object.assign(pose,saved.pose);restored=true;
        sessionStorage.removeItem(poseKey);
      }
    }catch{}
    if(!restored){
      const notice=$('#return-status');
      notice.textContent=en?'This tab has no matching saved position. Your walk starts at the entrance.':'此标签页没有对应的步道位置，已从入口开始。';
      notice.hidden=false;view.setAttribute('aria-describedby',notice.id);
    }
    here.searchParams.delete('resume');here.searchParams.delete('walk');
    history.replaceState(history.state,'',here);
    view.focus({preventScroll:true});
  }else{
    try{sessionStorage.removeItem(poseKey);}catch{}
  }
  render();
}
export function pureLandWalkClient(){
  return [integrateWalk,slideWalk].map(fn=>fn.toString()).join('\n')+'\n('+mount.toString()+')('+JSON.stringify(solids)+','+unit+','+manualWalkSpeed+');';
}
