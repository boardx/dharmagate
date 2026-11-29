import * as THREE from 'three';
import {box,inside,floorAt,partBox,pieceParts,pieces,zoneIsPlatform} from './builder-layout.mjs';
import {integrateWalk,manualWalkSpeed,slideWalk} from './walk-motion.mjs';

import {addColumn,addMonument,addPieceDetail,addRoof,addTorana,addTree,addWater,architectureStyle,
  batchMeshes,modelMaterial,palette,seededRandom} from './builder-models.mjs';

const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);

export function createBuilderScene(view,coordinates,onPlace) {
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.domElement.tabIndex=0;
  renderer.domElement.setAttribute('aria-label','院落三维视图');
  view.prepend(renderer.domElement);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xa1b1a3);
  scene.fog=new THREE.FogExp2(0xa1b1a3,.0018);
  const sky=new THREE.HemisphereLight(0xfff3d4,0x637461,1.72);
  scene.add(sky);
  const sun=new THREE.DirectionalLight(0xffe9bf,2.2);
  sun.position.set(-29,55,30);
  scene.add(sun);
  const land=new THREE.Group(), objects=new THREE.Group(), marker=new THREE.Group(), visitors=new THREE.Group();
  scene.add(land,objects,marker,visitors);
  const avatars=new Map();
  let seated=false;
  const camera=new THREE.PerspectiveCamera(48,1,.10,780);
  camera.rotation.order='YXZ';
  const materials=new Map(),textures=new Map();
  const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const ray=new THREE.Raycaster(), hit=new THREE.Vector3();
  const motion={vx:0,vz:0,dx:0,dz:0};
  const keys=new Set();
  let model,paths,placed=[],solids=[],water=[],walking=false,x=0,z=0,yaw=0,pitch=0,last=0,frame=0,drag;
  let orbit=0,zoom=1;
  const focus=new THREE.Vector3();

  function material(key) {
    if(!materials.has(key))materials.set(key,modelMaterial(key,textures));
    return materials.get(key);
  }
  function mesh(parent,geometry,x,y,z,color) {
    const item=new THREE.Mesh(geometry,material(color));
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  function block(parent,x,y,z,w,h,d,color) {
    return mesh(parent,new THREE.BoxGeometry(w,h,d),x,y+h/2,z,color);
  }
  function drawing(parent){
    return {block:(...args)=>block(parent,...args),mesh:(...args)=>mesh(parent,...args)};
  }
  const terrain=drawing(land);
  function clear(group){
    group.traverse(child=>child.geometry?.dispose());
    group.clear();
  }
  function outline(parent,x,y,z,w,d,color) {
    const points=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>new THREE.Vector3(u+x,y,v+z));
    if(!materials.has('line:'+color))materials.set('line:'+color,new THREE.LineBasicMaterial({color:palette[color]}));
    parent.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),materials.get('line:'+color)));
  }
  function level(x,z){return floorAt(model,paths,x,z);}
  function routeStrip(path){
    const [ax,,az]=path.start,[bx,,bz]=path.end, length=Math.hypot(bx-ax,bz-az);
    if(!length)return;
    const dx=(bx-ax)/length,dz=(bz-az)/length,width=.91;
    const vertices=[],uv=[];
    function point(t,side){
      const x=ax+(bx-ax)*t+dz*side*width,z=az+(bz-az)*t-dx*side*width;
      return [x,level(x,z)+.024+(path.kind==='quiet'?.004:0),z];
    }
    const steps=Math.ceil(length/.7);
    for(let index=0;index<steps;index++){
      const a=point(index/steps,-1),b=point(index/steps,1),c=point((index+1)/steps,1),d=point((index+1)/steps,-1);
      for(const point of [a,b,c,a,c,d]){
        vertices.push(...point);
        uv.push(point[0]/3,point[2]/3);
      }
    }
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    shape.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    shape.computeVertexNormals();
    mesh(land,shape,0,0,0,path.kind);
  }
  function frameAt(x,y,z,height,style,width){
    addColumn(terrain,x,y,z,height,style.frame,width,style.base);
    solids.push(box(x,z,width+.15,width+.15));
  }
  function architecture(zone) {
    const {at:[x,y,z],size:[w,d,h],role,form,id}=zone;
    const style=architectureStyle(model.id);
    if(form==='ring'){
      const radius=w/2;
      const ring=mesh(land,new THREE.RingGeometry(radius-(zone.ringWidth??2),radius,96),x,y+.018,z,'paving');
      ring.rotation.x=-Math.PI/2;
      return;
    }
    if(role==='water'){
      addWater(terrain,x,y+.011,z,w,d);
      water.push(box(x,z,w,d));
      return;
    }
    if(id==='bridge'){
      block(land,x,0,z,w,.039,d,'wood');
      for(const side of [-1,1]){
        const edge=z+side*(d/2-.09);
        for(let offset=-w/2+.1;offset<w/2;offset+=1.45)frameAt(x+offset,0,edge,.88,style,.10);
        block(land,x,.76,edge,w,.10,.11,'rail');
        solids.push(box(x,edge,w,.12));
      }
      return;
    }
    if(['cylinder','tower','dome'].includes(form)){
      addMonument(terrain,zone);
      if(form!=='dome')solids.push({circle:true,x,z,r:w/2});
      return;
    }
    if(model.id==='sanchi-circuit'&&role==='gate'){
      const sideways=Math.abs(x)>Math.abs(z);
      const {span,thickness}=addTorana(terrain,x,y,z,sideways?3.8:w,d,h,sideways);
      for(const side of [-1,1]){
        solids.push(box(x+(sideways?0:side*span/2),z+(sideways?side*span/2:0),thickness+.21,thickness+.21));
      }
      return;
    }
    if(role==='sacred'){
      block(land,x,y-.02,z,w+.27,.25,d+.27,'darkstone');
      block(land,x,y+.23,z,w,h*.81,d,'whitewash');
      block(land,x,y+h*.82,z,w+.54,h*.15,d+.54,style.roof);
      block(land,x,y+h*.96,z,w+.65,.16,d+.65,style.trim);
      for(const end of [-1,1]){
        block(land,x+end*(w/2-.06),y+.48,z,.13,h*.64,d+.04,style.frame);
        const front=z+end*(d/2+.04);
        block(land,x,y+h*.70,front,w+.02,.14,.15,'red');
        for(const offset of [-.29,0,.29]){
          const panelX=x+w*offset;
          block(land,panelX,y+h*.33,front,w*.16,h*.25,.13,'rail');
          block(land,panelX,y+h*.56,front,w*.18,.12,.16,'gold');
          for(const mullion of [-.034,.034])block(land,panelX+w*mullion,y+h*.35,front+end*.07,.055,h*.19,.065,'gold');
        }
      }
      solids.push(box(x,z,w,d));
      return;
    }
    if(zoneIsPlatform(zone)){
      block(land,x,y,z,w,h,d,style.base);
      block(land,x,y+h-.14,z,w+.07,.14,d+.07,'paving');
      for(const side of [-1,1]){
        block(land,x,y+h*.42,z+side*d/2,w,.07,.035,'stone');
        block(land,x+side*w/2,y+h*.42,z,.035,.07,d,'stone');
      }
      return;
    }
    const floor=Math.max(y,0);
    block(land,x,floor-.025,z,w,.039,d,role==='quiet'?'grass':'paving');
    if(h<2)return;
    const top=form==='hip'?h*.69:h-.34;
    const column=Math.min(.34,w*.05);
    const bays=Math.max(2,2*Math.ceil(w/8));
    block(land,x,floor-.054,z,w+.46,.07,d+.46,'shadow');
    block(land,x,floor+.01,z,w,.043,d,style.base);
    for(let index=0;index<bays;index++){
      const px=x+(w-.84)*(index/(bays-1)-.5);
      for(const pz of [z-d/2+.38,z+d/2-.38])frameAt(px,floor+.048,pz,top-.06,style,column);
    }
    for(const side of [-1,1]){
      block(land,x,floor+top-.32,z+side*(d/2-.38),w-.22,.18,.23,style.frame);
      if(role==='quiet'||role==='building'){
        const wallX=x+side*(w/2-.29);
        block(land,wallX,floor+.06,z,.14,.65,d*.66,style.frame);
        for(let i=0;i<Math.ceil(d*.9);i++){
          block(land,wallX,floor+.72,z+(i-(Math.ceil(d*.9)-1)/2)*.65,.09,Math.min(top-.85,1.67),.085,style.frame);
        }
        solids.push(box(wallX,z,.16,d*.69));
      }
    }
    if(model.id==='foguang-terraces'&&id==='hall'){
      for(let axis=0;axis<7;axis++){
        const pz=z+(axis-3)*(d-.8)/6;
        for(const side of [-1,1]){
          if(axis===3)continue; // Keep the east–west entrance axis open.
          const px=x+side*(w/2-.28);
          frameAt(px,floor+.05,pz,top-.06,style,.33);
          for(let tier=0;tier<3;tier++){
            block(land,px,floor+top-.55+tier*.16,pz,.49+tier*.31,.12,.42+tier*.16,'wood');
          }
        }
      }
    }
    addRoof(terrain,x,floor+top,z,w+.64,d+.7,h-top,
      form==='hip'?style:{...style,curve:0},{gable:model.id==='sukhothai-lotus'});
    if(model.id==='sukhothai-lotus'&&id==='vihara'){
      addRoof(terrain,x,floor+top*.73,z,w+1.03,d+1.24,h*.18,style,{gable:true});
    }
  }
  function outsideHeight(x,z){
    const [w,d]=model.plot;
    const outside=Math.max(Math.abs(x)-w/2,Math.abs(z)-d/2);
    const rise=THREE.MathUtils.smoothstep(outside,2,28);
    return -.071+rise*(1.9+1.55*Math.sin(.094*x+.06*z)+.86*Math.cos(.11*z-.06*x));
  }
  function landscape(){
    const [w,d]=model.plot;
    const geometry=new THREE.PlaneGeometry(w+170,d+170,48,48);
    geometry.rotateX(-Math.PI/2);
    const positions=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let index=0;index<positions.count;index++){
      const x=positions.getX(index),z=positions.getZ(index);
      positions.setY(index,outsideHeight(x,z));
      uv.setXY(index,x/12,z/12);
    }
    geometry.computeVertexNormals();
    mesh(land,geometry,0,0,0,'grass');
  }
  function scenery(){
    const [w,d]=model.plot;
    const random=seededRandom(w*16+d);
    const variant=model.id==='eiheiji-corridors'||model.id==='foguang-terraces'?0:1;
    for(const side of [-1,1]){
      for(let index=0;index<Math.floor(d/3.7);index++){
        const z=-d/2+index*3.84+(random()-.5)*2.7;
        const x=side*(w/2+2+random()*4);
        addTree(terrain,x,outsideHeight(x,z)-.08,z,2.6+random()*2.8,variant);
      }
      for(let index=0;index<Math.floor(w/5);index++){
        const x=-w/2+index*5+(random()-.5)*3;
        const z=side*(d/2+4+random()*6);
        addTree(terrain,x,outsideHeight(x,z)-.08,z,3.2+random()*3,variant);
      }
    }
    for(const zone of model.zones.filter(zone=>zone.role==='court'||zone.role==='social')){
      const [x,y,z]=zone.at,[width,depth]=zone.size;
      if(zone.form==='ring')continue;
      for(const side of [-1,1]){
        const vx=x+side*(width/2-.34),vz=z-depth/2+.38;
        block(land,vx,y+.025,vz,.35,.51,.35,'stone');
        block(land,vx,y+.55,vz,.36,.17,.36,'cream');
        block(land,vx,y+.72,vz,.47,.095,.47,'darkstone');
        solids.push(box(vx,vz,.36,.36));
      }
    }
    if(model.id==='eiheiji-corridors'){
      const style=architectureStyle(model.id);
      for(const [start,end,y] of [[5.8,20,2],[20.5,27.9,2]]){
        const centre=(start+end)/2;
        for(const z of [-6.28,-3.72]){
          for(let cx=start+.35;cx<end;cx+=2.8)frameAt(cx,y,z,2.36,style,.15);
        }
        addRoof(terrain,centre,y+2.35,-5,end-start,3.02,.78,style);
      }
    }
  }
  function overview(){
    const size=Math.max(...model.plot)*Math.max(1,.95/camera.aspect);
    const angle=.67+orbit;
    camera.position.set(Math.sin(angle)*size*.88,size*.96,Math.cos(angle)*size*.88);
    camera.lookAt(0,0,0);
    const [w,d]=model.plot;
    for(let pass=0;pass<4;pass++){
      camera.updateMatrixWorld();
      let extent=0;
      for(const x of [-w/2,w/2])for(const z of [-d/2,d/2]){
        const corner=new THREE.Vector3(x,0,z).project(camera);
        extent=Math.max(extent,Math.abs(corner.x),Math.abs(corner.y));
      }
      if(extent<.92)break;
      camera.position.multiplyScalar(1.08);
    }
    camera.position.multiplyScalar(zoom).add(focus);
    camera.lookAt(focus);
    coordinates.textContent='地块 '+model.plot.join(' × ')+' 米';
  }
  function lighting(evening){
    scene.background.set(evening?0x7b8393:0xa1b1a3);
    scene.fog.color.copy(scene.background);
    sky.color.set(evening?0xabc2ea:0xfff3d4);
    sky.intensity=evening?1.25:1.72;
    sun.color.set(evening?0xffbb80:0xffe9bf);
    sun.intensity=evening?1.22:2.2;
    sun.position.set(-29,evening?13:55,30);
    material('cream').emissiveIntensity=evening?.83:.3;
    refresh();
  }
  function refresh(){
    if(!frame)frame=requestAnimationFrame(render);
  }
  function obstruction(fromX,fromZ,toX,toZ){
    if(Math.abs(toX)>model.plot[0]/2-.3||Math.abs(toZ)>model.plot[1]/2-.3)return 'boundary';
    if(Math.abs(level(toX,toZ)-level(fromX,fromZ))>.23)return 'ledge';
    const bridge=model.zones.find(zone=>zone.id==='bridge');
    const onBridge=bridge&&inside(toX,toZ,box(bridge.at[0],bridge.at[2],...bridge.size),-.28);
    if(!onBridge&&water.some(rect=>inside(toX,toZ,rect,.28)))return 'water';
    const hit=rect=>rect.circle?Math.hypot(rect.x-toX,rect.z-toZ)<rect.r+.29:inside(toX,toZ,rect,.29);
    if(solids.some(hit)||placed.some(hit))return 'structure';
    return '';
  }
  function updateAvatar(id,person){
    let avatar=avatars.get(id);
    if(!avatar){
      const body=new THREE.Group();
      const cloth=[0x436e68,0x536482,0x925b48,0x867546][parseInt(id.slice(0,2),16)%4||0];
      block(body,0,.60,0,.45,.57,.27,cloth);
      mesh(body,new THREE.SphereGeometry(.14,12,8),0,1.30,0,0xc19674);
      const arms=[-.3,.3].map(x=>block(body,x,.59,0,.12,.44,.13,cloth));
      block(body,0,.1,0,.41,.49,.23,0x48493c);
      visitors.add(body);
      avatar={body,arms,wave:0};
      avatars.set(id,avatar);
    }
    const {body}=avatar;
    body.position.set(person.x,level(person.x,person.z),person.z);
    body.rotation.y=person.yaw;
    body.scale.y=person.seated?.64:1;
    refresh();
  }
  function removeAvatar(id){
    const avatar=avatars.get(id);
    if(!avatar)return;
    clear(avatar.body);
    avatar.body.removeFromParent();
    avatars.delete(id);
    refresh();
  }
  function render(now){
    frame=0;
    if(!model)return;
    if(walking){
      const step=last?Math.min(.04,(now-last)/1000):0;
      last=now;
      yaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*step*1.65;
      const front=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
      const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      const speed=seated?0:manualWalkSpeed/(Math.hypot(front,side)||1);
      integrateWalk(motion,(side*Math.cos(yaw)-front*Math.sin(yaw))*speed,
        (-front*Math.cos(yaw)-side*Math.sin(yaw))*speed,step);
      ({x,z}=slideWalk(x,z,motion.dx,motion.dz,obstruction));
      camera.position.set(x,level(x,z)+(seated?1.04:1.63),z);
      camera.rotation.set(pitch,yaw,0);
      coordinates.textContent='X '+x.toFixed(1)+' · Z '+z.toFixed(1);
      if(keys.size||Math.abs(motion.vx)+Math.abs(motion.vz)>.001)refresh();
      else last=0;
    }
    for(const avatar of avatars.values()){
      const waving=avatar.wave>now;
      avatar.arms[1].rotation.z=waving?1.2+Math.sin(now*.018)*.51:0;
      if(waving)refresh();
    }
    renderer.render(scene,camera);
  }
  function setView(next){
    walking=next;
    scene.fog.density=walking?.008:.0018;
    marker.visible=!walking;
    keys.clear();
    Object.assign(motion,{vx:0,vz:0,dx:0,dz:0});
    last=0;
    if(!walking)overview();
    refresh();
  }
  function reset(){
    if(seated)return;
    const [sx,,sz]=model.spawn;
    x=sx;z=sz;pitch=0;orbit=0;zoom=1;focus.set(0,0,0);
    const toward=paths.find(path=>path.start[0]===sx&&path.start[2]===sz)?.end??[0,0,0];
    yaw=Math.atan2(sx-toward[0],sz-toward[2]);
    if(!walking)overview();
    refresh();
  }
  function layout(template,segments){
    model=template;paths=segments;water=[];solids=[];
    clear(land);
    const [w,d]=model.plot;
    block(land,0,-.2,0,w,.19,d,'ground');
    landscape();
    outline(land,0,.035,0,w,d,'edge');
    for(const zone of model.zones)architecture(zone);
    for(const route of paths)routeStrip(route);
    for(const {at:[x,y,z]} of model.seating){
      const mat=mesh(land,new THREE.CylinderGeometry(.35,.37,.11,14),x,y+.081,z,'fabric');
      mat.scale.z=.86;
    }
    scenery();
    const [sx,,sz]=model.spawn;
    const arrival=mesh(land,new THREE.RingGeometry(.62,.86,32),sx,.041,sz,'edge');
    arrival.rotation.x=-Math.PI/2;
    batchMeshes(land);
    reset();
  }
  function updateItems(items){
    clear(objects);
    placed=[];
    for(const piece of items){
      const group=new THREE.Group();
      objects.add(group);
      group.position.set(piece.x,level(piece.x,piece.z),piece.z);
      group.rotation.y=-piece.turn*Math.PI/2;
      const draw=drawing(group);
      for(const [index,part] of pieceParts(piece.kind).entries()){
        const [x,y,z,w,h,d,color,solid]=part;
        if(piece.kind!=='screen'||index!==0)draw.block(x,y,z,w,h,d,color);
        if(solid)placed.push(partBox(piece,part));
      }
      addPieceDetail(draw,piece.kind,architectureStyle(model.id),pieces[piece.kind].size);

    }
    refresh();
  }
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    drag={x:event.clientX,y:event.clientY,travel:0};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(!drag||!event.isPrimary)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    drag={x:event.clientX,y:event.clientY,travel:drag.travel+Math.hypot(dx,dy)};
    if(walking){
      yaw-=dx*.006;
      pitch=THREE.MathUtils.clamp(pitch-dy*.006,-1.15,1.15);
    }else if(model&&drag.travel>6){
      orbit-=dx*.009;
      overview();
    }
    refresh();
  });
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=undefined;});
  canvas.addEventListener('pointerup',event=>{
    if(model&&!walking&&event.isPrimary&&drag&&drag.travel<7){
      const rect=canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,
        1-(event.clientY-rect.top)/rect.height*2),camera);
      groundPlane.constant=0;
      if(ray.ray.intersectPlane(groundPlane,hit)){
        groundPlane.constant=-level(hit.x,hit.z);
        ray.ray.intersectPlane(groundPlane,hit);
        onPlace(Math.round(hit.x),Math.round(hit.z));
      }
    }
    drag=undefined;
  });
  function zoomBy(factor,rect){
    if(walking||!model)return;
    if(rect)focus.set(rect.x,level(rect.x,rect.z),rect.z);
    zoom=THREE.MathUtils.clamp(zoom*factor,.13,1.8);
    if(zoom>=.99)focus.set(0,0,0);
    overview();
    refresh();
  }
  const move=(code,active)=>{
    if(!walking||!movementKeys.has(code))return false;
    if(active)keys.add(code);else keys.delete(code);
    refresh();
    return true;
  };
  canvas.addEventListener('keydown',event=>{if(move(event.code,true))event.preventDefault();});
  canvas.addEventListener('keyup',event=>{if(move(event.code,false))event.preventDefault();});
  function stop(){keys.clear();refresh();}
  window.addEventListener('blur',stop);
  canvas.addEventListener('blur',stop);
  new ResizeObserver(()=>{
    const {clientWidth,clientHeight}=view;
    if(!clientWidth||!clientHeight)return;
    renderer.setSize(clientWidth,clientHeight,false);
    camera.aspect=clientWidth/clientHeight;
    camera.updateProjectionMatrix();
    if(model&&!walking)overview();
    refresh();
  }).observe(view);
  return {
    layout, updateItems, setView, reset, move, lighting, zoomBy, updateAvatar, removeAvatar,
    pose:()=>({x,z,yaw}),
    setSeated(value){
      seated=value;
      if(seated)Object.assign(motion,{vx:0,vz:0,dx:0,dz:0});
      refresh();
    },
    waveAvatar(id){
      const avatar=avatars.get(id);
      if(avatar){avatar.wave=performance.now()+1400;refresh();}
    },
    focus:()=>canvas.focus({preventScroll:true}),
    preview(rect,valid){
      clear(marker);
      if(rect)outline(marker,rect.x,level(rect.x,rect.z)+.055,rect.z,rect.w+.15,rect.d+.15,valid?'edge':'invalid');
      refresh();
    },
  };
}
