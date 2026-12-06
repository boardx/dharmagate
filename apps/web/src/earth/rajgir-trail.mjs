const source = 'https://asi.nic.in/admin/whatsnew/download/362';
const stops = {
  baithka: {
    step:116, name:['Jarasandh 石座','Jarasandh ka Baithak'],
    note:['石座为干砌石台，台底 25.9 × 24.7 米，台顶 24.8 × 24 米，高 6–8 米。此图取中间高度 7 米。台底四面有小室，位置和开口形状仅作示意。',
      'The dry-stone platform measures 25.9 × 24.7 m at its base and 24.8 × 24 m at the top. The recorded height is 6–8 m. This study uses 7 m. Small cells occur around the base. Their positions and outlines here are illustrative.']
  },
  caves: {
    step:560, name:['七叶窟洞前台地','Saptaparni cave terrace'],
    note:['台地长约 36.57 米，东端宽 10.36 米，西端宽 3.65 米。报告记录弯曲岩壁间有六处洞穴，外缘挡墙仅存约 5 米长、2.5 米高的一段。洞口间距、岩壁轮廓及残墙的具体位置为示意。',
      'The terrace extends about 36.57 m. Its eastern end is 10.36 m wide and the western end 3.65 m. The report describes six caves along a bend in the rock and about 5 m of retaining wall, 2.5 m high. Opening positions, cliff profile and the wall segment’s placement are illustrative.']
  }
};

export function rajgirTrailView(url) {
  const values=url.searchParams.getAll('trail');
  return values.length===1 && /^(baithka|caves)-(oblique|plan)$/.test(values[0]) ? values[0] : null;
}

// Local axes describe each monument separately. Intermediate cliff and terrace edges are interpretive.
function draw(id, plan, en) {
  const shapes=[];
  const point=([x,y,z])=>plan?[180+x*7.8,120+z*6]:[180+5.8*x-3.6*z,145+1.6*x+2.4*z-7*y];
  function face(vertices,fill) {
    shapes.push('<polygon points="'+vertices.map(v=>point(v).map(n=>n.toFixed(1)).join(',')).join(' ')+'" fill="'+fill+'" stroke="#51483c" stroke-width=".8" stroke-linejoin="round"/>');
  }
  if(id==='baithka'){
    const ring=(w,d,h)=>[[-w/2,h,-d/2],[w/2,h,-d/2],[w/2,h,d/2],[-w/2,h,d/2]];
    const base=ring(25.9,24.7,0),top=ring(24.8,24,7);
    for(const side of [0,3,1,2]){
      const next=(side+1)%4;
      face([base[side],base[next],top[next],top[side]],['#90785c','#80694e','#a58a66','#b19473'][side]);
    }
    if(!plan)for(const x of [-7,2,8])face([[x,0,12.35],[x+1.4,0,12.35],[x+1.3,1.7,12.27],[x+.3,1.9,12.26]],'#493f34');
    face(top,'#d3b992');
  }else{
    const edge=[],front=[];
    for(let j=0;j<=6;j++){
      const t=j/6,x=36.57*(t-.5),z=-4*Math.sin(Math.PI*t);
      edge.push([x,0,z]);front.push([x,0,z+3.65+(10.36-3.65)*t]);
    }
    for(let j=0;j<6;j++){
      const [x,,z]=edge[j],[x2,,z2]=edge[j+1],height=4+0.8*Math.sin(j);
      const rock=(t,y)=>[x+(x2-x)*t,y,z+(z2-z)*t];
      face([rock(0,0),rock(1,0),rock(1,height),rock(.2,height+.5),rock(0,height)],j%2?'#8c816e':'#998c74');
      if(plan)face([rock(.25,0),rock(.7,0),[rock(.7,0)[0],0,rock(.7,0)[2]-1.5],[rock(.25,0)[0],0,rock(.25,0)[2]-1.5]],'#53483e');
      else face([rock(.22,0),rock(.70,0),rock(.65,1.7),rock(.45,2.5),rock(.28,1.8)],'#493f36');
    }
    face([...edge,...front.slice().reverse()],'#d5b992');
    const a=front[3],b=front[4],length=Math.hypot(b[0]-a[0],b[2]-a[2]);
    const c=[a[0]+5*(b[0]-a[0])/length,0,a[2]+5*(b[2]-a[2])/length];
    face([a,c,[c[0],-2.5,c[2]],[a[0],-2.5,a[2]]],'#967452');
  }
  return '<svg data-rajgir-geometry="'+id+'" role="img" aria-label="'+stops[id].name[Number(en)]+'" viewBox="0 0 360 235" style="display:block;width:100%;max-width:620px;background:#f0e9da;border-radius:8px">'+shapes.join('')+'</svg>';
}

export function rajgirTrail(view,en,archive){
  const [id,angle]=view.split('-'),i=Number(en),tr=(zh,eng)=>en?eng:zh;
  const data=stops[id],other=id==='baithka'?'caves':'baithka';
  const url=(target,mode)=>archive+'&amp;trail='+target+'-'+mode+'#rajgir-scene';
  return '<section><h2 id="rajgir-scene" tabindex="-1">'+data.name[i]+'</h2><p>'+tr('王舍城 · 毗婆罗山阶道 · 累计第','Rajgir · Vaibharagiri stairway · Cumulative step ')+data.step+'</p>'+
    draw(id,angle==='plan',en)+'<p>'+tr('原创形制示意 · ','Original geometric study · ')+(angle==='plan'?tr('俯视','Plan view'):tr('斜视','Oblique view'))+'</p><p>'+data.note[i]+'</p>'+
    '<p><a data-trail-view href="'+url(id,angle==='plan'?'oblique':'plan')+'">'+(angle==='plan'?tr('转到斜视','Show oblique view'):tr('转到俯视','Show plan view'))+'</a> · <a href="'+source+'">'+tr('印度考古调查局 · 文物形制，第45页','Archaeological Survey of India · Monument descriptions, p. 45')+'</a></p>'+
    '<p><a data-trail-next href="'+url(other,'oblique')+'">'+(id==='baithka'?tr('上行至七叶窟','Continue up to Saptaparni'):tr('下行至石座','Return down to the platform'))+'</a> · <a href="'+archive+'#rajgir-trail">'+tr('返回阶道索引','Return to stairway index')+'</a></p>'+
    '<p>'+tr('站点间依照文献级数切换。阶梯的实际坡度、转弯与今日通行条件待核。','Stops follow the recorded stair count. The gradient, turns and present access remain unverified.')+'</p>'+
    '<a data-trail-reading href="'+archive+'&amp;trail='+view+'&amp;landmark='+id+'&amp;reading=rajgir#bihar-reading">'+tr('对读 DN 2 · 王舍城芒果园','Read DN 2 · The Mango Grove at Rājagaha')+'</a></section>';
}
