import {mountMeetup} from './walk-meetup.mjs';
import {mountCourtyardChat} from './courtyard-chat.mjs';
import {mountQuietHall} from './quiet-hall.mjs';
// Original four-zone blockout. Coordinates are relative design units, not a temple survey.
export function mountCourtyards({anchor,changeSide,setLow,showBlocks,lookAt,hallActions}){
  const zones=[
    ['gate','山门','Gate','穿过山门可到前庭。','Cross the gate to reach the forecourt.',0,0],
    ['court','前庭','Forecourt','从前庭可往静殿或茶庭。','The forecourt connects the quiet hall and tea garden.',0,2],
    ['hall','静殿','Quiet hall','静殿位于中央步道尽端，可回前庭。','The quiet hall ends the central path. Return by the forecourt.',0,4],
    ['tea','茶庭','Tea garden','沿侧径可回前庭。','The side path leads back to the forecourt.',2,2]
  ];
  const blocks=[[0,4.3,17,.55,.36],[2.05,2.4,8,.36,.24],[-.47,1.9,4,.10,.46],[.47,1.9,4,.10,.46]];
  const el=(tag)=>document.createElement(tag),root=el('section'),heading=el('h3'),caption=el('p');
  const canvas=el('canvas'),nav=el('div'),low=el('button'),view=el('button'),hint=el('p'),buttons=new Map();
  root.dataset.courtyards='';canvas.width=252;canvas.height=136;canvas.style.maxWidth='100%';canvas.style.height='auto';canvas.setAttribute('aria-hidden','true');
  caption.setAttribute('role','status');nav.setAttribute('role','group');low.type=view.type='button';
  root.append(heading,hint,canvas,caption,nav,view,low);anchor.after(root);
  let current='gate',en=false,inside=false,compact=false,show=false,three=false;
  const ctx=canvas.getContext('2d'),t=(zh,english)=>en?english:zh;
  let partnerZone=null,paintedZone=null,paintedPartner=null;
  const updateMeetup=mountMeetup({root,actions:hallActions,go:id=>buttons.get(id)?.click(),zones,redraw:()=>render()});
  function draw(){
    if(!ctx||compact||!show)return;
    if(paintedZone===current&&paintedPartner===partnerZone)return;
    paintedZone=current;paintedPartner=partnerZone;
    const project=(x,z,y=0)=>[82+x*42+z*16,112+x*7-z*15-y];
    ctx.fillStyle='#e7e5dd';ctx.fillRect(0,0,252,136);
    function face(vertices,color){ctx.beginPath();for(const [i,p] of vertices.entries()){const xy=project(...p);if(i===0)ctx.moveTo(...xy);else ctx.lineTo(...xy)}ctx.closePath();ctx.fillStyle=color;ctx.fill()}
    function block(x,z,h,wide,deep){
      const a=x-wide,b=x+wide,c=z-deep,d=z+deep;
      face([[a,c],[b,c],[b,c,h],[a,c,h]],'#777b74');face([[b,c],[b,d],[b,d,h],[b,c,h]],'#555f5b');
      face([[a,c,h],[a,d,h],[b,d,h],[b,c,h]],'#a1a49a');
    }
    face([[-.8,-.6],[-.8,4.8],[2.7,4.8],[2.7,-.6]],'#c8ccba');
    for(const [x,z] of [[0,4],[2,2]]){
      ctx.beginPath();ctx.moveTo(...project(0,0));ctx.lineTo(...project(0,2));ctx.lineTo(...project(x,z));
      ctx.strokeStyle='#f4efdd';ctx.lineWidth=9;ctx.stroke();
    }
    for(const args of blocks)block(...args);
    block(-.39,0,13,.11,.13);block(.39,0,13,.11,.13);
    const zone=zones.find(item=>item[0]===current),[px,py]=project(zone[5],zone[6]-.24);
    ctx.beginPath();ctx.arc(px,py,5,0,Math.PI*2);ctx.fillStyle='#934730';ctx.fill();
    ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    if(partnerZone){
      const [cx,cy]=project(partnerZone[5]+.22,partnerZone[6]-.24);
      ctx.fillStyle='#235c66';ctx.fillRect(cx-4,cy-4,8,8);ctx.strokeRect(cx-4,cy-4,8,8);
    }
  }
  canvas.addEventListener('contextrestored',()=>{paintedZone=null;draw()});
  const updateChat=mountCourtyardChat({root,transport:hallActions.chat});
  const updateHall=mountQuietHall({anchor:root,...hallActions,leaveHall:()=>{
    current='court';render();buttons.get('court').focus();
  }});
  function render(){
    const partnerId=updateMeetup(show?current:null,en);partnerZone=zones.find(z=>z[0]===partnerId);
    updateChat(show&&['court','tea'].includes(current)?current:null,en);
    root.hidden=!show;updateHall(show&&current==='hall',en);if(!show)return;
    root.dataset.zone=current;heading.textContent=t('四区示意步道','Four-zone schematic walk');
    hint.textContent=t('原创灰盒示意，位置与建筑未经实地测绘。','Original blockout with illustrative positions and buildings.');
    const zone=zones.find(item=>item[0]===current);
    const locationText=zone[en?2:1]+' · '+zone[en?4:3];
    if(caption.textContent!==locationText)caption.textContent=locationText;
    nav.setAttribute('aria-label',t('跳转到区域','Go to zone'));
    for(const [id,zh,english] of zones){
      const button=buttons.get(id);button.textContent=t(zh,english);button.setAttribute('aria-pressed',String(id===current));
    }
    low.textContent=t('低画质 · 文字步道','Low quality · text route');low.setAttribute('aria-pressed',String(compact));
    view.hidden=!three||compact;view.textContent=t('在三维查看当前区域','View this zone in 3D');
    view.onclick=()=>lookAt(zone[5]*8,zone[6]*8);
    if(three&&!compact)showBlocks(blocks,zone[5]*8,zone[6]*8,partnerZone?[partnerZone[5],partnerZone[6]]:null);
    canvas.hidden=compact||!ctx;draw();
  }
  for(const [id] of zones){
    const button=el('button');button.type='button';button.dataset.zone=id;
    button.onclick=()=>{
      if((id!=='gate')!==inside)changeSide(id!=='gate');
      current=id;render();
    };
    nav.append(button);buttons.set(id,button);
  }
  low.onclick=()=>{compact=!compact;setLow(compact);render()};
  return function update(state){
    if(!state.show||!state.inside)current='gate';
    else if(!inside||current==='gate')current='court';
    // Explicitly enabling the 3D map leaves the text-only route presentation.
    if(state.viewer&&!three&&compact){compact=false;setLow(false)}
    inside=state.inside;en=state.en;show=state.show;three=state.viewer;render();
  };
}
