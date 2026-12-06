import catalog from '../../../../docs/project/3d/earth/building-kits/model-catalog.json' with {type:'json'};

export const templates = new Map(catalog.models.map(template => [template.id, template]));
export const maxPieces = 24;
export const pieces = {
  bench: {label:'木长凳', size:[1.9,.55,.48]},
  mat: {label:'静坐蒲团', size:[.72,.72,.12]},
  pavilion: {label:'四面开放的会友亭', size:[3.6,3.6,3.4],independent:true},
  study: {label:'可走入的阅经屋', size:[4.8,4.2,3.8], independent:true},
  meditation: {label:'三席静坐室',size:[4.4,4,3.55],independent:true},
  bell: {label:'钟亭',size:[2.8,2.8,3.8],independent:true},
  lotus: {label:'石沿莲池',size:[3.8,3.2,.18],independent:true},
  tree: {label:'庭院树',size:[2.8,2.8,3.5],independent:true},
  lamp: {label:'暖光石灯',size:[.66,.66,1.49]},
  screen: {label:'木格栅屏风',size:[1.9,.44,1.65]},
};

// A ramp meets a raised deck at its edge. The route markers themselves sit on the deck.
function deckEdge(template, point, toward) {
  const [x,y,z]=point, dx=toward[0]-x, dz=toward[2]-z;
  let end=0;
  for(const zone of template.zones){
    if(!zoneIsPlatform(zone)||Math.abs(zone.at[1]+zone.size[2]-y)>.001)continue;
    const rect=zoneBox(zone);
    if(!inside(x,z,rect))continue;
    const tx=dx?(rect.x+Math.sign(dx)*rect.w/2-x)/dx:Infinity;
    const tz=dz?(rect.z+Math.sign(dz)*rect.d/2-z)/dz:Infinity;
    end=Math.max(end,Math.min(tx,tz,1));
  }
  return [x+dx*end,y,z+dz*end];
}

export function pathsFor(template) {
  return template.routes.filter(route => route.kind !== 'optional' || template.id !== 'sanchi-circuit')
    .flatMap(route => route.points.slice(1).map((end,index) => {
      const start=route.points[index];
      const slope=start[1]===end[1]?null:{start:deckEdge(template,start,end),end:deckEdge(template,end,start)};
      return {start,end,kind:route.kind,slope};
    }));
}

export function projectOnPath(x,z,{start:[ax,ay,az],end:[bx,by,bz]}) {
  const dx=bx-ax,dz=bz-az;
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz || 1)));
  return {distance:Math.hypot(x-ax-dx*t,z-az-dz*t),height:ay+(by-ay)*t};
}

export function box(x,z,w,d) { return {x,z,w,d}; }
const zoneBox = zone => box(zone.at[0],zone.at[2],...zone.size);
export function inside(x,z,rect,pad=0) {
  return Math.abs(x-rect.x)<rect.w/2+pad && Math.abs(z-rect.z)<rect.d/2+pad;
}
function overlap(a,b,pad=0) {
  return Math.abs(a.x-b.x)<(a.w+b.w)/2+pad && Math.abs(a.z-b.z)<(a.d+b.d)/2+pad;
}
export function footprint({kind,x,z,turn}) {
  const [w,d]=pieces[kind].size;
  return box(x,z,turn%2?d:w,turn%2?w:d);
}
export function zoneIsPlatform(zone) {
  return zone.role==='path' && zone.form==='flat' && zone.size[2]>0 && zone.size[2]<2.81;
}
export function floorAt(template,paths,x,z) {
  let height=0;
  for(const zone of template.zones) if(zoneIsPlatform(zone) && inside(x,z,zoneBox(zone))) {
    height=Math.max(height,zone.at[1]+zone.size[2]);
  }
  let closest=Infinity, rampHeight=height;
  for(const path of paths) {
    if(path.start[1]===path.end[1])continue;
    const point=projectOnPath(x,z,path);
    if(point.distance<1.05 && point.distance<closest) {
      closest=point.distance;
      rampHeight=projectOnPath(x,z,path.slope??path).height;
    }
  }
  return Math.max(height,rampHeight);
}
export function placementError(template,paths,items,piece,selected=-1) {
  const rect=footprint(piece);
  if(Math.abs(rect.x)+rect.w/2>template.plot[0]/2-.55 ||
    Math.abs(rect.z)+rect.d/2>template.plot[1]/2-.55)return '构件须留在院界内。';
  const isBuilding=pieces[piece.kind].independent;
  for(const zone of template.zones) {
    if(!overlap(rect,zoneBox(zone),.22))continue;
    if(template.buildable.includes(zone.id) && !isBuilding &&
        Math.abs(rect.x-zone.at[0])+rect.w/2<=zone.size[0]/2-.22 &&
        Math.abs(rect.z-zone.at[2])+rect.d/2<=zone.size[1]/2-.22) continue;
    return '这里有模板建筑、地标或保留的庭院空间。';
  }
  if(paths.some(path => projectOnPath(rect.x,rect.z,path).distance < Math.hypot(rect.w,rect.d)/2+1.04) ||
    inside(template.spawn[0],template.spawn[2],rect,1.5) ||
    template.seating.some(seat => inside(seat.at[0],seat.at[2],rect,.75)))return '请为步道、入口和静坐席留出空间。';
  if(items.some((other,index) => index!==selected && overlap(rect,footprint(other),.32)))return '与已放置的构件重叠。';
  const height=floorAt(template,paths,rect.x,rect.z);
  for(const dx of [-rect.w/2,rect.w/2]) for(const dz of [-rect.d/2,rect.d/2]) {
    if(Math.abs(floorAt(template,paths,rect.x+dx,rect.z+dz)-height)>.06)return '请在同一块平整地面上放置。';
  }
  return '';
}

export function firstPlacement(template,paths,items,kind) {
  for(let radius=0;radius<=Math.max(...template.plot)/2;radius+=2){
    for(let x=-radius;x<=radius;x+=2) for(let z=-radius;z<=radius;z+=2){
      if(Math.max(Math.abs(x),Math.abs(z))!==radius)continue;
      const candidate={kind,x,z,turn:0};
      if(!placementError(template,paths,items,candidate))return candidate;
    }
  }
}

export function readLayout(raw) {
  if(typeof raw!=='string'||raw.length>4000)return null;
  try {
    const {version,template:id,items}=JSON.parse(raw);
    const template=templates.get(id);
    if(version!==1||!template||!Array.isArray(items)||items.length>maxPieces)return null;
    const paths=pathsFor(template), accepted=[];
    for(const item of items) {
      const {kind,x,z,turn}=item;
      if(!Object.hasOwn(pieces,kind)||![x,z,turn].every(Number.isInteger)||turn<0||turn>3)return null;
      const piece={kind,x,z,turn};
      if(placementError(template,paths,accepted,piece))return null;
      accepted.push(piece);
    }
    return {version,template:id,items:accepted};
  } catch {return null;}
}

export function partBox(piece,part) {
  const [x,,z,w,,d]=part;
  const {turn}=piece;
  if(turn===1)return box(piece.x-z,piece.z+x,d,w);
  if(turn===2)return box(piece.x-x,piece.z-z,w,d);
  if(turn===3)return box(piece.x+z,piece.z-x,d,w);
  return box(piece.x+x,piece.z+z,w,d);
}

// Local x, bottom y, local z, width, height, depth, material, solid.
export function pieceParts(kind) {
  if(kind==='mat')return [[0,0,0,.72,.12,.72,'fabric',false]];
  if(kind==='bench')return [
    [0,.39,0,1.9,.09,.55,'wood',true],[-.67,0,0,.15,.39,.39,'rail',false],[.67,0,0,.15,.39,.39,'rail',false],
  ];
  if(kind==='lamp')return [[0,0,0,.61,.15,.61,'stone',true],[0,.15,0,.23,.68,.23,'stone',true]];
  if(kind==='tree')return [[0,0,0,.48,.22,.48,'earth',true]];
  if(kind==='lotus')return [[0,0,0,3.8,.17,3.2,'stone',true]];
  if(kind==='screen'){
    const parts=[[0,.1,0,1.8,1.46,.10,'wood',true]];
    // The solid panel above is a proxy. The renderer draws its individual slats.
    for(const x of [-.86,.86])parts.push([x,0,0,.13,1.65,.34,'rail',true]);
    return parts;
  }
  const [w,d]=pieces[kind].size;
  const parts=[[0,0,0,w,.04,d,'paving',false]];
  if(kind==='pavilion'||kind==='bell'){
    const span=w/2-.32,top=kind==='bell'?2.5:2.65;
    for(const x of [-span,span])for(const z of [-span,span])parts.push([x,0,z,.18,top,.18,'wood',true]);
    return parts;
  }
  parts.push([0,0,-d/2+.08,w,2.65,.16,'plaster',true],
    [-w/2+.08,0,0,.16,2.65,d,'plaster',true],[w/2-.08,0,0,.16,2.65,d,'plaster',true]);
  const door=1.48, wing=(w-door)/2;
  for(const side of [-1,1])parts.push([side*(door+wing)/2,0,d/2-.08,wing,2.65,.16,'plaster',true]);
  parts.push([0,2.24,d/2-.08,door,.41,.16,'rail',false]);
  if(kind==='study')parts.push([0,0,-1.2,1.7,.73,.55,'wood',true]);
  return parts;
}
