// The inset uses the same local east (x), south (z) axes as the walk.
export function mountJunctionMap(anchor,en){
  const map=document.createElementNS('http://www.w3.org/2000/svg','svg');
  map.id='campus-junction-map';
  map.setAttribute('viewBox','-8 -5 19 20');
  map.setAttribute('width','114');
  map.setAttribute('height','120');
  map.setAttribute('role','img');
  map.innerHTML='<title></title><desc>'+(en?'Filled dot: your position. Arrow: the next landmark.':'实点为当前位置，箭头指向下一地标。')+'</desc>'+
    '<defs><marker id="campus-junction-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="1.8" markerHeight="1.8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L7 4L0 8Z" fill="#18594a"/></marker></defs><rect x="-8" y="-5" width="19" height="20" fill="#ede9dc"/>'+
    '<path d="M0 13V-4 M0 2.1H6.2V-1 M0 -.45H-4.5V7" fill="none" stroke="#968c70" stroke-width=".8"/>'+
    '<rect x="-7" y="4.5" width="5" height="5" fill="#af8060"/>'+
    '<path d="M3 1.35V.15H9V4H3V2.85 M3 -.95H9" fill="none" stroke="#896953" stroke-width=".32"/>'+
    '<text x="-7" y="-2.3" font-size="1.6" fill="#243d30">'+(en?'↑ N':'↑ 北')+'</text>'+
    '<line data-route-vector="" stroke="#18594a" stroke-width=".4" marker-end="url(#campus-junction-tip)"/>'+
    '<circle data-destination="" r=".70" fill="none" stroke="#18594a" stroke-width=".3"/>'+
    '<circle data-position="" r=".42" fill="#172d30"/>';
  anchor.after(map);
  const title=map.querySelector('title'),vector=map.querySelector('line');
  const destination=map.querySelector('[data-destination]'),position=map.querySelector('[data-position]');
  const waypoints={
    tower:[0,7,'向北走到三号大塔旁的主路观察点。','Walk north to the Temple 3 viewpoint on the main path.'],
    turning:[0,2.1,'向北循浅色主路，到双蓝标岔口。','Follow the pale path north to the double blue bars at the junction.'],
    gate:[2.1,2.1,'在双蓝标岔口向东转，朝 M9 西门走。','Turn east at the double blue bars toward the M9 west gate.'],
    court:[6.2,2.1,'向东穿过西门，进入 M9 庭院。','Go east through the west gate into the M9 courtyard.'],
    gallery:[6.2,-.95,'进院后走向北侧廊柱和两级踏步。','From the court, head toward the north gallery posts and two steps.']
  };
  map.style.display='none';
  let lastPose='',lastTarget;
  return function update(x,z,stop,visited){
    let target;
    if(!visited.has('gallery')&&!visited.has('cell')){
      if(stop==='m9-court')target='gallery';
      else if(x>=1.8&&x<3.05&&z>=1.15&&z<=3.1)target='court';
      else if(Math.abs(x)<=1.75&&z>=1.15&&z<=2.85)target='gate';
      else if(Math.abs(x)<=1.75&&z>2.85&&z<=13.3)target=z>8.3?'tower':'turning';
    }
    if(Boolean(target)!==Boolean(lastTarget))map.style.display=target?'':'none';
    if(!target)lastTarget=null;
    if(!target)return null;
    const [tx,tz,zh,english]=waypoints[target],hint=en?english:zh;
    if(target!==lastTarget){
      lastTarget=target;map.dataset.target=target;
      title.textContent=(en?'North-up route map. ':'上北路线图。')+hint;
      vector.setAttribute('x2',tx);vector.setAttribute('y2',tz);
      destination.setAttribute('cx',tx);destination.setAttribute('cy',tz);
    }
    const px=x.toFixed(2),pz=z.toFixed(2),pose=px+','+pz;
    if(pose!==lastPose){
      lastPose=pose;
      vector.setAttribute('x1',px);vector.setAttribute('y1',pz);
      position.setAttribute('cx',px);position.setAttribute('cy',pz);
    }
    return hint;
  };
}
