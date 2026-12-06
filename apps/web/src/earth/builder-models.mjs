import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Original modular geometry for the six virtual plots. All dimensions are metres.
export const palette={
  plaster:0xd5c6a4,rail:0x52392c,wood:0x9a6744,paving:0xa89f88,fabric:0x42685a,
  stone:0xb9a383,ground:0x778660,grass:0x586b4d,water:0x3f7471,bronze:0x907141,
  visit:0xc6b695,quiet:0x9caf8c,optional:0x9caa98,edge:0xffdf87,invalid:0xee8b66,
  pine:0x365b47,fern:0x638155,reed:0x8d9257,petal:0xd49a85,brick:0xa96c4e,earth:0x635442,
  darkstone:0x726958,whitewash:0xe6d7b8,red:0x834335,gold:0xc99959,cream:0xe5c482,
  slate:0x454b49,shingle:0x574943,waterline:0x8caaa0,shadow:0x4d5746,
};
const styles={
  'sanchi-circuit':{roof:'stone',frame:'brick',base:'stone',trim:'gold',curve:.14},
  'foguang-terraces':{roof:'slate',frame:'red',base:'darkstone',trim:'wood',curve:.38},
  'eiheiji-corridors':{roof:'shingle',frame:'rail',base:'darkstone',trim:'wood',curve:.26},
  'sukhothai-lotus':{roof:'brick',frame:'red',base:'brick',trim:'gold',curve:.29},
  'jokhang-covered-court':{roof:'red',frame:'rail',base:'whitewash',trim:'gold',curve:0},
  'lumbini-water-axis':{roof:'shingle',frame:'wood',base:'brick',trim:'rail',curve:.16},
};
export const architectureStyle=id=>styles[id];

export function seededRandom(seed) {
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

export function surfaceTexture(type){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const random=seededRandom(481);
  ctx.fillStyle='#e4e4e4';
  ctx.fillRect(0,0,128,128);
  for(let i=0;i<1900;i++){
    ctx.fillStyle=i%2?'rgba(80,80,80,.11)':'rgba(255,255,255,.20)';
    const x=random()*128,y=random()*128;
    const w=type==='wood'?8+random()*60:1+random()*5;
    ctx.fillRect(x,y,w,type==='wood'?.6:1+random()*3);
  }
  if(type==='brick'||type==='tile'){
    ctx.strokeStyle=type==='brick'?'rgba(65,55,49,.28)':'rgba(45,45,45,.33)';
    ctx.lineWidth=1;
    ctx.beginPath();
    for(let row=0;row<8;row++){
      const y=row*16+.5;
      ctx.moveTo(0,y);ctx.lineTo(128,y);
      for(let col=0;col<5;col++){
        const x=col*32+(row%2===0?0:16)+.5;
        ctx.moveTo(x,y);ctx.lineTo(x,y+16);
      }
    }
    ctx.stroke();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

const textures={
  rail:'wood',wood:'wood',shingle:'tile',slate:'tile',brick:'brick',
  paving:'mineral',stone:'mineral',darkstone:'mineral',plaster:'mineral',whitewash:'mineral',
  ground:'mineral',grass:'mineral',
};
export function modelMaterial(key,cache) {
  const texture=textures[key];
  if(texture&&!cache.has(texture))cache.set(texture,surfaceTexture(texture));
  const options={color:palette[key]??key,roughness:.9,side:THREE.DoubleSide};
  if(texture)options.map=cache.get(texture);
  if(key==='water')Object.assign(options,{roughness:.24,metalness:.18});
  if(key==='bronze'||key==='gold')Object.assign(options,{roughness:.47,metalness:.32});
  if(key==='cream')Object.assign(options,{emissive:0xc1843f,emissiveIntensity:.3});
  return new THREE.MeshStandardMaterial(options);
}

function quad(indices,a,b,c,d){indices.push(a,b,c,a,c,d);}

function roofShape(w,d,rise,curve,gable){
  const vertices=[],uv=[],indices=[],rows=7,cols=12;
  const append=(x,y,z,u,v)=>{vertices.push(x,y,z);uv.push(u,v);};
  for(const front of [-1,1]){
    const offset=vertices.length/3;
    for(let row=0;row<=rows;row++){
      const t=row/rows;
      const span=w/2*(1-(gable?0:.27)*t);
      for(let col=0;col<=cols;col++){
        const u=col/cols,ends=Math.abs(2*u-1)**6;
        append((2*u-1)*span,rise*(t**(1+curve)+curve*.28*ends*(1-t)),
          front*d/2*(1-t),u*w/4,t*d/2.5);
      }
    }
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const a=offset+row*(cols+1)+col,b=a+cols+1;
      if(front>0)quad(indices,a,b,b+1,a+1);
      else quad(indices,a,a+1,b+1,b);
    }
  }
  for(const side of [-1,1]){
    const offset=vertices.length/3;
    for(let row=0;row<=rows;row++){
      const t=row/rows;
      const span=w/2*(1-(gable?0:.27)*t);
      const height=rise*(t**(1+curve)+curve*.28*(1-t));
      append(side*span,height,-d/2*(1-t),0,t*d/2.5);
      append(side*span,height,d/2*(1-t),d/3,t*d/2.5);
    }
    for(let row=0;row<rows;row++){
      const a=offset+row*2;
      if(side>0)quad(indices,a,a+1,a+3,a+2);
      else quad(indices,a,a+2,a+3,a+1);
    }
  }
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  shape.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

export function addRoof(draw,x,y,z,w,d,h,style,{gable=false}={}){
  const {block,mesh}=draw;
  if(!style.curve){
    block(x,y,z,w,Math.min(.3,h),d,style.frame);
    block(x,y+.25,z,w-.12,Math.min(.22,h),d-.12,style.trim);
    return;
  }
  mesh(roofShape(w,d,h,style.curve,gable),x,y,z,style.roof);
  block(x,y-.13,z,w*.98,.15,d+.035,style.trim);
  block(x,y+h-.04,z,w*(gable?.98:.74),.12,.14,style.trim);
  if(style.curve>.24){
    for(const side of [-1,1]){
      const cap=mesh(new THREE.ConeGeometry(.14,.48,5),x+side*w*(gable?.48:.36),y+h+.13,z,style.trim);
      cap.rotation.z=-side*.56;
    }
  }
}

export function addColumn(draw,x,y,z,height,key,width=.28,base='stone'){
  const {block}=draw;
  block(x,y,z,width+.15,.15,width+.15,base);
  block(x,y+.15,z,width,height-.15,width,key);
  if(height>2.1){
    block(x,y+height-.36,z,width+.23,.13,width+.19,key);
    block(x,y+height-.21,z,width+.42,.16,width+.28,key);
  }
}

export function addTree(draw,x,y,z,height,variant=0){
  const {mesh}=draw;
  mesh(new THREE.CylinderGeometry(.07,height*.045,height*.62,7),x,y+height*.31,z,'rail');
  if(variant===0){
    for(let i=0;i<3;i++){
      mesh(new THREE.ConeGeometry(height*(.32-i*.055),height*.51,8),x,y+height*(.56+i*.15),z,i%2?'fern':'pine');
    }
    return;
  }
  for(const [dx,dy,dz,r] of [[0,.76,0,.31],[-.24,.61,.06,.22],[.24,.69,-.06,.24],[.06,.88,.17,.22]]){
    const crown=mesh(new THREE.IcosahedronGeometry(r*height,1),x+dx*height,y+dy*height,z+dz*height,variant===2?'reed':'fern');
    crown.scale.y=.76;
  }
}

function lotus(draw,x,y,z,radius){
  const {mesh}=draw;
  const leaf=mesh(new THREE.CylinderGeometry(radius,radius,.024,9),x,y,z,'fern');
  leaf.scale.z=.75;
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    const petal=mesh(new THREE.SphereGeometry(radius*.28,6,4),x+Math.cos(a)*radius*.36,y+.055,z+Math.sin(a)*radius*.36,'petal');
    petal.scale.set(.7,.48,1.5);
    petal.rotation.y=-a;
  }
}

export function addWater(draw,x,y,z,w,d,{pool=false}={}){
  const {block}=draw;
  block(x,y,z,w,.016,d,'water');
  for(let side of [-1,1]){
    block(x+side*(w/2+.065),y-.015,z,.14,.07,d+.16,'stone');
    if(pool)block(x,y-.015,z+side*d/2,w,.07,.14,'stone');
  }
  const rng=seededRandom(Math.round(w*3145+d*819));
  const count=Math.min(24,Math.ceil(w*d/5));
  for(let i=0;i<count;i++){
    const px=x+(rng()-.5)*w*.83,pz=z+(rng()-.5)*d*.91;
    if(i%3===0)lotus(draw,px,y+.022,pz,.13+rng()*.17);
    else block(px,y+.018,pz,.13+rng()*.46,.005,.014,'waterline');
  }
}

function lathe(draw,x,y,z,profile,key){
  return draw.mesh(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),40),x,y,z,key);
}

export function addMonument(draw,zone){
  const {at:[x,y,z],size:[w,d,h],form}=zone;
  const {block,mesh}=draw;
  const r=w/2;
  if(form==='cylinder'){
    lathe(draw,x,y,z,[[r,0],[r,.15*h],[r*.97,.15*h],[r*.97,h*.78],[r,h*.78],[r,h],[0,h]],'stone');
    return;
  }
  if(form==='dome'){
    const dome=mesh(new THREE.SphereGeometry(1,48,20,0,Math.PI*2,0,Math.PI/2),x,y,z,'plaster');
    dome.scale.set(r,h,d/2);
    block(x,y+h-.44,z,r*.31,.51,r*.31,'stone');
    for(const side of [-1,1]){
      block(x+side*r*.15,y+h,z,.15,.75,r*.33,'stone');
      block(x,y+h,z+side*r*.15,r*.33,.75,.15,'stone');
    }
    lathe(draw,x,y+h,z,[[.13,0],[.13,3.05],[0,3.05]],'rail');
    for(let i=0;i<3;i++)lathe(draw,x,y+h+.9+i*.65,z,[[0,.3],[1.56-i*.31,.05],[1.64-i*.31,0],[0,0]],'bronze');
    return;
  }
  const layers=[[0,.09,1],[.09,.08,.86],[.17,.07,.72],[.24,.07,.60]];
  for(const [offset,height,width] of layers)block(x,y+h*offset,z,w*width,h*height,d*width,'brick');
  lathe(draw,x,y,z,[[r*.42,h*.31],[r*.42,h*.35],[r*.33,h*.42],[r*.35,h*.51],[r*.29,h*.56],
    [r*.14,h*.66],[r*.1,h*.77],[r*.09,h*.86],[r*.051,h*.91],[0,h]],'bronze');
  for(let tier=0;tier<3;tier++){
    const radius=r*(.29-tier*.054),height=h*(.58+tier*.061);
    lathe(draw,x,y+height,z,[[radius,0],[radius,.105],[radius*.87,.19]],'gold');
  }
}

export function addTorana(draw,x,y,z,w,depth,height,sideways=false){
  const {block}=draw;
  function facing(u,v,bottom,width,h,d){
    if(sideways)block(x+v,y+bottom,z+u,d,h,width,'stone');
    else block(x+u,y+bottom,z+v,width,h,d,'stone');
  }
  const span=Math.max(2.1,w*.77),thickness=.39;
  for(const side of [-1,1]){
    facing(side*span/2,0,0,.62,.2,.65);
    facing(side*span/2,0,.2,thickness,height*.72,.43);
    facing(side*span/2,0,height*.62,.58,.31,.55);
  }
  for(let row=0;row<3;row++){
    facing(0,0,height*(.67+row*.13),span+.84,.19,Math.min(.49,depth));
    for(const side of [-1,1])facing(side*(span+.86)/2,0,height*(.69+row*.13),.22,.12,.28);
  }
  return {span,thickness};
}

export function addCabinet(draw){
  const {block}=draw;
  block(0,0,-1.96,2.8,1.42,.14,'rail');
  for(const x of [-1.35,1.35])block(x,0,-1.8,.1,1.43,.27,'rail');
  for(const y of [.17,.59,1.02,1.42]){
    block(0,y,-1.8,2.8,.075,.32,'wood');
    if(y===1.42)continue;
    for(let i=0;i<10;i++){
      block(-1.15+i*.25,y+.078,-1.77,.12+i%3*.024,.13+i%4*.036,.2,
        ['fabric','red','gold','whitewash'][i%4]);
    }
  }
}

export function addPieceDetail(draw,piece,style,size){
  const {block,mesh}=draw;
  const [w,d,h]=size;
  switch(piece){
    case 'study':
      addCabinet(draw);
      for(const side of [-1,1]){
        block(side*.97,.01,.51,.6,.09,.52,'fabric');
        for(let i=0;i<5;i++)block(side*2.307,.97+i*.21,-.1,.052,.045,1.18,'wood');
      }
      block(0,.73,-1.2,.49,.045,.27,'gold');
      break;
    case 'meditation':
      for(const x of [-.9,0,.9])block(x,.035,-.3,.61,.10,.62,'fabric');
      break;
    case 'bell':
      lathe(draw,0,1.26,0,[[.40,0],[.40,.1],[.34,.19],[.27,.31],[.25,.67],[.17,.8],[.09,.83]],'bronze');
      block(0,2.02,0,.075,.48,.075,'rail');
      break;
    case 'lotus':
      addWater(draw,0,.16,0,w-.22,d-.22,{pool:true});
      break;
    case 'tree':
      addTree(draw,0,.12,0,h,1);
      break;
    case 'screen':
      for(let i=0;i<11;i++)block(-.75+i*.15,.23,0,.055,1.34,.10,'wood');
      for(const y of [.2,.9,1.54])block(0,y,0,1.77,.075,.14,'rail');
      break;
    case 'lamp':
      block(0,.85,0,.30,.28,.30,'cream');
      for(const x of [-.155,.155])for(const z of [-.155,.155])block(x,.83,z,.045,.32,.045,'rail');
      break;
  }
  if(['study','meditation','pavilion','bell','lamp'].includes(piece)){
    const spring=piece==='lamp'?1.17:piece==='bell'?2.5:2.65;
    addRoof(draw,0,spring,0,w+(piece==='lamp'?.04:.42),d+(piece==='lamp'?.04:.42),h-spring,style);
  }
}

// Bake land geometry into material batches. Editable structures retain independent transforms.
export function batchMeshes(group){
  group.updateMatrixWorld(true);
  const byMaterial=new Map();
  for(const mesh of [...group.children]){
    if(!mesh.isMesh)continue;
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    if(!byMaterial.has(mesh.material))byMaterial.set(mesh.material,[]);
    byMaterial.get(mesh.material).push(geometry);
    mesh.geometry.dispose();
    group.remove(mesh);
  }
  for(const [material,geometries] of byMaterial){
    const merged=mergeGeometries(geometries);
    for(const geometry of geometries)geometry.dispose();
    if(merged)group.add(new THREE.Mesh(merged,material));
  }
}


// Group only nearby triangles for the low-graphics walking view. A camera facing one
// doorway need not submit far scenery solely because it shares the same material.
export function buildYardLowMeshes(source,target,material){
  const cells=new Map();
  for(const mesh of source.children){
    if(mesh.isLine){
      const outline=mesh.clone();
      outline.geometry=mesh.geometry.clone();
      target.add(outline);
      continue;
    }
    if(!mesh.isMesh)continue;
    const {position,normal}=mesh.geometry.attributes,color=mesh.material.color;
    for(let i=0;i<position.count;i+=3){
      const key=Math.floor((position.getX(i)+position.getX(i+1)+position.getX(i+2))/36)+','+
        Math.floor((position.getZ(i)+position.getZ(i+1)+position.getZ(i+2))/36);
      let cell=cells.get(key);
      if(!cell){cell={position:[],normal:[],color:[]};cells.set(key,cell);}
      for(let j=i;j<i+3;j++){
        cell.position.push(position.getX(j),position.getY(j),position.getZ(j));
        cell.normal.push(normal.getX(j),normal.getY(j),normal.getZ(j));
        cell.color.push(color.r,color.g,color.b);
      }
    }
  }
  for(const cell of cells.values()){
    const geometry=new THREE.BufferGeometry();
    for(const name of ['position','normal','color'])
      geometry.setAttribute(name,new THREE.Float32BufferAttribute(cell[name],3));
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    target.add(new THREE.Mesh(geometry,material));
  }
}
