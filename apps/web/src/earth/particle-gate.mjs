import {createGateParticleChoice} from './gate-particle-choice.mjs';
import {mountCourtyards} from './gate-courtyards.mjs';
/** An original schematic; the central opening is deliberately kept clear in all three views. */
export function mountParticleGate({anchor,alignCamera,changeSide,flatView,showBlocks,lookAt,hallActions}){
  const root=document.createElement('figure'),canvas=document.createElement('canvas');
  const caption=document.createElement('figcaption'),approach=document.createElement('button');
  const still=document.createElement('button'),camera=document.createElement('button');
  for(const button of [approach,still,camera])button.type='button';
  root.hidden=true;root.dataset.particleGate='';canvas.width=312;canvas.height=150;canvas.style.maxWidth='100%';canvas.style.height='auto';
  canvas.setAttribute('aria-hidden','true');caption.setAttribute('aria-live','polite');
  root.append(canvas,caption,approach,still,camera);anchor.after(root);
  let ctx=null;
  try{ctx=canvas.getContext('2d')}catch{}
  let lost=false,outline;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let lowQuality=false;
  const choice=createGateParticleChoice();
  let manualStill=choice.read();
  let stage='far',english=false,visible=false,timer=null,time=0,active=false,three=false;
  const t=(zh,en)=>english?en:zh;
  function gateDimensions(){
    return stage==='far'?[76,57,111]:stage==='near'?[135,30,128]:[186,14,141];
  }
  function showOutline(show){
    if(show&&!outline){
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
      const frame=document.createElementNS(ns,'path');
      svg.setAttribute('width','312');svg.setAttribute('height','150');svg.setAttribute('viewBox','0 0 312 150');
      svg.setAttribute('aria-hidden','true');svg.style.cssText='max-width:100%;height:auto;background:#274048';
      frame.setAttribute('fill','none');frame.setAttribute('stroke','#dfc792');frame.setAttribute('stroke-width','3');
      svg.append(frame);canvas.after(svg);outline={svg,frame};
    }
    if(!outline)return;
    outline.svg.style.display=show?'block':'none';
    if(show){
      const [width,top,floor]=gateDimensions(),left=156-width/2,right=156+width/2;
      outline.frame.setAttribute('d','M '+left+' '+floor+' V '+(top+7)+' L 156 '+top+' L '+right+' '+(top+7)+' V '+floor);
    }
  }
  function draw(){
    if(!ctx||lost||!active||lowQuality||!visible||document.hidden)return;
    const w=312,h=150;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    const [width,top,floor]=gateDimensions();
    const mid=w/2,left=mid-width/2,right=mid+width/2;
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#152e32');sky.addColorStop(1,'#40564c');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#253e3b';ctx.beginPath();ctx.moveTo(0,109);
    for(let x=0;x<=w;x+=8)ctx.lineTo(x,98+7*Math.sin(x/23)+3*Math.cos(x/9));
    ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
    ctx.fillStyle='#4e6052';ctx.beginPath();ctx.moveTo(mid-width*.12,floor);ctx.lineTo(mid+width*.12,floor);
    ctx.lineTo(w*.76,h);ctx.lineTo(w*.24,h);ctx.fill();
    ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#c7ab75';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(left,floor);ctx.lineTo(left,top+7);ctx.lineTo(mid,top);
    ctx.lineTo(right,top+7);ctx.lineTo(right,floor);ctx.stroke();
    ctx.strokeStyle='#876f4e';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(left-7,top+8);ctx.lineTo(mid,top-1);ctx.lineTo(right+7,top+8);ctx.stroke();
    // Fixed count, constant opacity, small continuous offsets along the threshold.
    ctx.fillStyle='#dfc792';
    for(let i=0;i<72;i++){
      const side=i%3,u=(Math.floor(i/3)+.5)/24;
      const x=side===2?left+width*u:side===0?left:right;
      const y=side===2?top+14*Math.abs(u-.5):top+7+(floor-top-7)*u;
      ctx.beginPath();ctx.arc(x+3.5*Math.sin(i*2.3+time),y+2.3*Math.cos(i*1.7+time),1.15,0,Math.PI*2);ctx.fill();
    }
  }
  function stop(){if(timer!==null)clearInterval(timer);timer=null}
  function refresh(){
    stop();root.hidden=!active;if(!active)return;
    const unavailable=!ctx||lost;
    const fixed=manualStill||motion.matches||lowQuality||unavailable;
    canvas.hidden=lowQuality||unavailable;
    showOutline(unavailable&&!lowQuality);
    root.dataset.stage=stage;root.dataset.motion=fixed?'static':'gentle';
    caption.textContent=({far:t('远看山门','Gate from afar'),near:t('靠近门洞','Approaching the opening'),crossed:t('已穿过山门','Beyond the gate')})[stage];
    approach.textContent=stage==='near'?t('退回远看','Step back'):t('靠近看看','Approach the gate');
    approach.disabled=stage==='crossed';
    still.textContent=motion.matches?t('系统已减弱动效','System reduced motion'):t('静态模式','Static mode');
    still.setAttribute('aria-pressed',String(fixed));still.disabled=motion.matches||lowQuality||unavailable;
    camera.textContent=t('将三维镜头对准山门','Point the 3D camera at the gate');camera.hidden=!three;
    draw();
    if(ctx&&!fixed&&visible&&!document.hidden)timer=setInterval(()=>{time+=.065;draw()},90);
  }
  approach.onclick=()=>{stage=stage==='near'?'far':'near';refresh()};
  still.onclick=()=>{manualStill=!manualStill;choice.set(manualStill);refresh()};camera.onclick=alignCamera;
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;refresh()});
  new ResizeObserver(([entry])=>{
    const width=Math.max(1,Math.min(312,Math.floor(entry.contentRect.width)));
    if(canvas.width!==width){canvas.width=width;canvas.height=Math.round(width*150/312);draw()}
  }).observe(root);
  canvas.addEventListener('contextlost',()=>{lost=true;refresh()});
  canvas.addEventListener('contextrestored',()=>{lost=false;refresh()});
  observer.observe(canvas);motion.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);window.addEventListener('pagehide',stop);window.addEventListener('pageshow',()=>{manualStill=choice.read();refresh()});
  const updateCourtyards=mountCourtyards({anchor:root,changeSide,showBlocks,lookAt,hallActions,setLow(value){
    lowQuality=value;if(value)flatView();refresh();
  }});
  return ({show,inside,en,viewer})=>{
    const previousStage=stage;
    if(!show || !active || (stage==='crossed'&&!inside))stage='far';
    if(inside)stage='crossed';
    const changed=stage!==previousStage||english!==en||active!==show||three!==viewer;
    english=en;active=show;three=viewer;
    if(changed)refresh();
    updateCourtyards({show,inside,en,viewer});
  };
}
import {mountMeetup} from './walk-meetup.mjs';
import {mountCourtyardChat} from './courtyard-chat.mjs';
import {mountQuietHall} from './quiet-hall.mjs';
export const particleGateSource=createGateParticleChoice.toString()+'\nconst mountMeetup='+mountMeetup.toString()+';\nconst mountCourtyardChat='+mountCourtyardChat.toString()+';\nconst mountQuietHall='+mountQuietHall.toString()+';\nconst mountCourtyards='+mountCourtyards.toString()+';\nexport const mountParticleGate='+mountParticleGate.toString();
