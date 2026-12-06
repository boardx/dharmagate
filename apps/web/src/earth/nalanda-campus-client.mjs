import {createGateParticleChoice} from './gate-particle-choice.mjs';
import {mountCampusPair} from './nalanda-pair.mjs';
import {walkSeatPoints} from './walk-seat-points.mjs';
import {mountWalkSeats} from './walk-seat-client.mjs';
import {streamCampusDetails} from './nalanda-stream.mjs';
import {mountJunctionMap} from './nalanda-junction-map.mjs';
import {publicRouteCue} from './nalanda-public-route.mjs';
import {mountComparison} from './nalanda-comparison.mjs';
import {createCampusSound} from './nalanda-sound.mjs';
import {importWalkChunks,walkDetail} from './walk-chunks.mjs';
import {campusMaterialTile,campusSurface,campusMorningShadow} from './nalanda-materials.mjs';
import {visitNavigation} from './walk-navigation.mjs';
import {routeToSafeStop} from './walk-recovery.mjs';
import {walkInterruptions} from './walk-interruptions.mjs';
import {campusBlocks, campusStops, walkTerrain} from './nalanda-campus-model.mjs';
import {integrateWalk, slideWalk, manualWalkSpeed} from './walk-motion.mjs';

function mountCampus(blocks, stops, makeTerrain, integrate, slide, speed, navigation, interruptions, safeRoute, makeTile, surfaceAt, makeShadow, importChunks, chooseDetail, lighting, seatPoints, mountSeats, mountPair) {
  const terrain=makeTerrain(blocks),obstruct=terrain.obstruction;
  const canvas = document.getElementById('campus-canvas');
  const start = document.getElementById('campus-start');
  let walkOpener=start;
  start.hidden=false;
  const controls = document.getElementById('campus-controls');
  const optionsToggle=document.getElementById('campus-options-toggle');
  function setOptionsFolded(folded){
    if(!optionsToggle)return;
    controls.toggleAttribute('data-folded',folded);
    optionsToggle.setAttribute('aria-expanded',String(!folded));
    optionsToggle.textContent=folded?text('展开步行设置','Show walk settings'):text('收起步行设置','Hide walk settings');
  }
  optionsToggle?.addEventListener('click',()=>{
    rest();
    const folding=!controls.hasAttribute('data-folded');
    setOptionsFolded(folding);
    if(folding){canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'nearest'});}
  });
  const status = document.getElementById('campus-status');
  const publicCue=document.getElementById('campus-public-cue'),compass=document.getElementById('campus-compass');
  const cueText=document.getElementById('campus-landmark-cue'),teachingEvidence=document.getElementById('m9-teaching-evidence');
  const buildingLink=document.getElementById('campus-current-building'),birdLink=document.getElementById('campus-bird-origin');
  let birdOrigin=null;
  function rememberBird(id,top){
    const point=document.getElementById('bird-point-'+id);
    if(!birdLink||!point)return;
    birdOrigin={id,top:Number.isFinite(top)?top:null};
    birdLink.href='#'+point.id;
    birdLink.textContent=(lang?'Return to the bird’s-eye map':'返回校园鸟瞰')+' · '+id;
    birdLink.hidden=false;
  }
  const comparePanel=document.getElementById('campus-compare-panel'),compareButton=document.getElementById('campus-compare');
  const lang = document.documentElement.lang === 'en' ? 1 : 0;
  const easternRoute=canvas.hasAttribute('data-east-route');
  const updateJunctionMap=publicCue&&!easternRoute?mountJunctionMap(cueText,lang):null;
  const text = (zh, en) => lang ? en : zh;
  let gl, program, frame = 0, last = 0, x = 0, z = 12, yaw = 0, pitch = 0;
  const quality=document.getElementById('campus-quality');
  quality?.addEventListener('change',()=>{if(gl && !gl.isContextLost())wake();});
  let exposureLocation;
  let drag=null,eyeLocation,pitchLocation,clipLocation;
  let stepPhase=0,stepOffset=0,renderedEyeOffset=0;
  const cameraMotion=document.getElementById('walk-camera-motion');
  const preference=document.getElementById('walk-motion-preference');
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const gateStatic=document.getElementById('summit-static-particles');
  const gateChoice=gateStatic?createGateParticleChoice():null;
  let requestedStill=false,gatePhase=0,gatePhaseLocation=null;
  gateStatic?.addEventListener('change',()=>{requestedStill=gateStatic.checked;gateChoice.set(requestedStill);updateMotionPreference();});
  let requestedMotion=false;
  function readMotionPreference(){
    if(gateChoice)requestedStill=gateChoice.read();
    try {requestedMotion=sessionStorage.getItem('earth-walk-camera-motion')==='on';} catch {}
  }
  function updateMotionPreference(){
    if(gateStatic){
      gateStatic.checked=requestedStill||reduceMotion.matches;
      gateStatic.disabled=reduceMotion.matches;
      if(gateStatic.checked)gatePhase=0;
    }
    cameraMotion.disabled=reduceMotion.matches;
    cameraMotion.checked=requestedMotion&&!reduceMotion.matches;
    preference.hidden=!reduceMotion.matches;
    stepPhase=0;stepOffset=0;
    if(gl)wake();
  }
  cameraMotion.addEventListener('change',()=>{
    requestedMotion=cameraMotion.checked;
    try {sessionStorage.setItem('earth-walk-camera-motion',requestedMotion?'on':'off');} catch {}
    updateMotionPreference();
  });
  reduceMotion.addEventListener('change',updateMotionPreference);
  readMotionPreference();
  updateMotionPreference();
  let current = '', obstruction = '', cameraLocation, viewportRatio;
  const keys = new Set(), visited = new Set(), heldButtons=new Map();
  let moveTouch=null;
  const motion = {vx:0,vz:0,dx:0,dz:0};
  const actions = {
    KeyW:'forward', ArrowUp:'forward', KeyS:'back', ArrowDown:'back',
    KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right', KeyQ:'turn-left', KeyE:'turn-right',
  };
  const tutorial=document.getElementById('walk-tutorial'),step=document.getElementById('walk-step');
  const help=document.getElementById('walk-help'),landmark=document.getElementById('walk-landmark');
  const instructions=[
    text('前进：按住 W、↑ 或「前进」。','Move forward: hold W, ↑ or Forward.'),
    text('转身：按 Q、E 或转向按钮，或拖动鼠标或触屏视角区。','Turn: use Q, E, a turn control, the mouse or the touch look pad.'),
    text('停下：松开移动和转向控制。','Stop: release the movement and turn controls.'),
  ];
  let stage=0,advance=0,angle=0,released=false,started=false;
  function tutorialOpen(open){
    stage=0;advance=0;angle=0;released=false;
    tutorial.hidden=!open;help.hidden=open;help.setAttribute('aria-expanded',String(open));
    const controlsHint=document.getElementById(canvas.getAttribute('aria-describedby'));
    if(controlsHint)controlsHint.hidden=!open;
    if(open)step.textContent=instructions[0];
  }
  help.addEventListener('click',()=>{if(landmark)landmark.hidden=true;tutorialOpen(true);canvas.focus();});
  document.getElementById('walk-skip').addEventListener('click',()=>{tutorialOpen(false);canvas.focus();});
  function advanceTutorial(forward,distance,rotation){
    if(tutorial.hidden)return;
    if(stage===0&&forward>0)advance+=distance;
    if(stage===1)angle+=Math.abs(rotation);
    if(stage===2&&released&&!drag&&!moveTouch&&!heldButtons.size&&!keys.size&&!motion.vx&&!motion.vz){tutorialOpen(false);return;}
    if((stage===0&&advance>=.15)||(stage===1&&angle>=.08)){
      stage++;step.textContent=instructions[stage];released=false;
    }
  }
  function release(key){
    if(keys.delete(key)&&!keys.size){released=true;wake();}
  }
  function stopCapture(target,id){
    target.removeAttribute('data-held');
    if(target.hasPointerCapture(id))target.releasePointerCapture(id);
  }
  function endDrag(){
    if(!drag)return;
    const {target,id}=drag;drag=null;stopCapture(target,id);
  }
  function endMove(){
    if(!moveTouch)return;
    const {target,id}=moveTouch;moveTouch=null;stopCapture(target,id);
  }
  const shelterLabel=document.getElementById('campus-shelter');
  const spaces=shelterLabel?{
    open:text('露天','Open sky'),gateway:text('院门下','Under the courtyard gate'),
    gallery:text('廊下','Under the gallery roof'),threshold:text('僧房门槛','At the cell threshold'),
    cell:text('僧房内','Inside the cell')
  }:null;
  const soundButton=document.getElementById('campus-sound');
  const sound=soundButton?createCampusSound(soundButton,document.getElementById('campus-sound-status'),
    ()=>({sheltered:terrain.spaceAt(x,z)!=='open',active:!canvas.hidden&&!document.hidden&&!away&&!comparePanel?.open&&!reading.blocked()&&!guide?.paused()}),
    lang===1,window.AudioContext||window.webkitAudioContext):null;
  function rest(){
    sound?.quiet();
    endDrag();endMove();
    for(const [id,target] of heldButtons){heldButtons.delete(id);stopCapture(target,id);}
    released=false;keys.clear();motion.vx=0;motion.vz=0;last=0;stepPhase=0;stepOffset=0;
  }
  function pressed(action){
    return [...keys].some(key=>actions[key]===action)||
      [...heldButtons.values()].some(button=>button.dataset.action===action);
  }
  function stopIfReleased(){
    if(!moveTouch&&!['forward','back','left','right'].some(pressed))motion.vx=motion.vz=0;
    wake();
  }
  const seatSite=canvas.dataset.entrance,points=seatPoints?.[seatSite];
  const seats=mountSeats?.(points,seatSite,controls,lang,()=>({x,z}),reset=>{
    if(reset)rest();
    if(gl){releaseChunk('walk-seats');wake();}
  });
  const pair=mountPair?.(controls,lang,stops,()=>({x,z,stop:current}));
  const guide=navigation?.(stops,canvas,lang,(nextX,nextZ,nextYaw)=>{seats?.close();x=nextX;z=nextZ;yaw=nextYaw;pitch=0;obstruction='';draw();},rest);
  const reading=interruptions(canvas,rest,()=>({x,z,yaw,pitch,birdOrigin,optionsFolded:controls.hasAttribute('data-folded'),quality:quality?.value,navigation:guide?.snapshot(),paused:guide?.paused()||false,visited:[...visited]}),pose=>{
    if(!pose||![pose.x,pose.z,pose.yaw,pose.pitch].every(Number.isFinite)||
      Math.abs(pose.pitch)>1.12||obstruct(pose.x,pose.z,pose.x,pose.z))return false;
    seats?.close();x=pose.x;z=pose.z;yaw=pose.yaw;pitch=pose.pitch;
    for(const stop of stops)if(Array.isArray(pose.visited)&&pose.visited.includes(stop.id)){
      visited.add(stop.id);document.getElementById('stop-'+stop.id).dataset.visited='true';
    }
    setOptionsFolded(pose.optionsFolded===true);
    if(pose.birdOrigin)rememberBird(pose.birdOrigin.id,pose.birdOrigin.top);
    if(quality&&['normal','low'].includes(pose.quality))quality.value=pose.quality;
    guide?.restore(pose.navigation);
    if(pose.paused&&!guide?.paused())document.getElementById('visit-pause')?.click();
    return true;
  },()=>started&&(x!==entryPose.x||z!==entryPose.z||yaw!==entryPose.yaw||pitch!==entryPose.pitch));
  if(comparePanel){
    mountComparison(comparePanel,compareButton,()=>({x,z,yaw,stop:current}),()=>{
      // Preserve the last rendered eye height even if a held key or touch is released.
      rest();stepOffset=renderedEyeOffset;cancelAnimationFrame(frame);frame=0;
    },()=>{
      if(canvas.hidden||away||document.hidden||!gl||gl.isContextLost())return;
      draw();canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'nearest'});
    });
  }
  const recoveryStatus=document.getElementById('walk-recovery-status');
  let reportedPose;
  function recover(move){
    if(!gl || gl.isContextLost() || reading.blocked() || away || document.hidden)return;
    rest();
    const nearest=safeRoute(x,z,stops,terrain,stops[0].canyonPath);
    if(!nearest){recoveryStatus.textContent=text('此处未找到通往站点的步道，可阅读文字路线。','No walkable route to a stop was found here. Read the text route.');return;}
    const index=stops.findIndex(s=>s.id===(move?nearest.site.stop.id:current));
    const here=index>=0?stops[index]:null;
    const onward=here && (stops[index+1] || stops[index-1]);
    if(move){seats?.close();x=nearest.site.x;z=nearest.site.z;}
    const route=onward?safeRoute(x,z,[onward],terrain,stops[0].canyonPath):nearest;
    if(route && Math.hypot(route.aim.x-x,route.aim.z-z)>.001)yaw=Math.atan2(route.aim.x-x,z-route.aim.z);
    pitch=0;obstruction='';
    draw();
    const reached=stops.find(s=>s.id===current);
    const arrived=move && reached?text('已回到：','Returned to: ')+reached.name[lang]+text('。','.')+' ':'';
    recoveryStatus.textContent=arrived+(route?text('已平视，面向通往「','Level view. Facing the path to ')+route.site.stop.name[lang]+text('」的步道。','.'):
      text('视线已恢复水平。','Level view restored.'));
    reportedPose=[x,z,yaw,pitch];
    canvas.focus({preventScroll:true});
  }
  document.getElementById('visit-return').onclick=()=>recover(true);
  document.getElementById('visit-face').onclick=()=>recover(false);
  const chunks=importChunks?importChunks(blocks):[{id:'grounds',near:blocks}],live=new Map();
  const streaming=canvas.dataset.entrance==='nalanda'?streamCampusDetails(canvas,()=>{if(gl&&!away&&!document.hidden&&!gl.isContextLost())draw();}):null;
  let shadowTexture,atlas,atlasSize,attributes=[];
  const compactView=()=>!streaming&&quality?.value==='low';
  function releaseChunk(id){
    const asset=live.get(id);
    if(!asset)return;
    gl.deleteBuffer(asset.buffer);gl.deleteTexture(asset.texture);
    live.delete(id);
  }
  function dispose(){
    sizeObserver?.disconnect();
    pair?.close();
    seats?.close();
    streaming?.reset();
    if(publicCue)publicCue.hidden=true;
    sound?.mute();
    cancelAnimationFrame(frame);frame=0;
    if(!gl){
      if(canvas.width!==1)canvas.width=1;
      if(canvas.height!==1)canvas.height=1;
      return;
    }
    for(const id of live.keys())releaseChunk(id);
    if(shadowTexture)gl.deleteTexture(shadowTexture);
    if(program){gl.useProgram(null);gl.deleteProgram(program);}
    // Keep the context reusable while releasing its screen-sized drawing buffer.
    canvas.width=1;canvas.height=1;
    cameraLocation=null;viewportRatio=null;eyeLocation=null;pitchLocation=null;
    clipLocation=null;exposureLocation=null;gatePhaseLocation=null;
    shadowTexture=null;atlas=null;atlasSize=null;program=null;gl=null;attributes=[];
  }
  // Motion changes the guides and status text each frame. Cache the CSS viewport
  // so drawing a stationary-size canvas does not synchronously lay them out.
  let cssWidth=0,cssHeight=0;
  const sizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(()=>{
    if(canvas.hidden)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(cssWidth===width&&cssHeight===height)return;
    cssWidth=width;cssHeight=height;
    wake();
  }):null;
  function resizeDrawingBuffer(measure=false){
    if(measure||!sizeObserver){
      cssWidth=canvas.clientWidth;cssHeight=canvas.clientHeight;
    }
    const ratio=quality?.value==='low' ? .75 : Math.min(window.devicePixelRatio || 1, 1.5);
    const width=Math.max(1,Math.round(cssWidth*ratio)), height=Math.max(1,Math.round(cssHeight*ratio));
    // Each canvas size assignment reallocates its WebGL drawing buffer. Keep the
    // smaller intermediate allocation and leave unchanged dimensions alone.
    if(canvas.width!==width && canvas.height!==height && width*canvas.height>canvas.width*height)canvas.height=height;
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
  }
  function initialize() {
    sizeObserver?.observe(canvas);
    gl = canvas.getContext('webgl', {antialias:true,alpha:false,powerPreference:'low-power'});
    if (!gl) throw new Error('no-webgl');
    function shader(kind, source) {
      const obj = gl.createShader(kind);
      if(!obj)throw Error('shader-allocation');
      try{
        gl.shaderSource(obj,source);gl.compileShader(obj);
        // A compilation error also fails the link. Query once after both shaders are submitted.
        gl.attachShader(program,obj);
      }finally{gl.deleteShader(obj);}
    }
    program = gl.createProgram();
    if(!program)throw Error('program-allocation');
    const sky=lighting?.sky||(makeShadow?[.79,.85,.88]:[.81,.84,.76]);
    shader(gl.VERTEX_SHADER,`attribute vec3 p;attribute vec3 color;attribute vec3 surface;varying mediump vec3 sampleAt;uniform vec3 camera;uniform float pitch;uniform float eye;uniform float aspect;uniform vec2 clipDepth;varying vec3 shade;varying vec2 worldXZ;varying mediump float elevation;
      void main(){elevation=p.y;sampleAt=surface;worldXZ=p.xz;vec2 delta=p.xz-camera.xy;float s=sin(camera.z),c=cos(camera.z);
      float depth=delta.x*s-delta.y*c;float right=delta.x*c+delta.y*s;
      float dy=p.y-eye;float viewDepth=depth*cos(pitch)+dy*sin(pitch);
      float viewY=dy*cos(pitch)-depth*sin(pitch);
      gl_Position=vec4(right*1.46/aspect,viewY*1.46,viewDepth*clipDepth.x-clipDepth.y,viewDepth);
      shade=mix(color,vec3(${sky.join(',')}),clamp(depth*.012,0.,.55));}`);
    shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 shade;varying vec2 worldXZ;varying mediump float elevation;uniform vec4 limits;uniform sampler2D tile;uniform sampler2D sunlight;uniform float exposure;varying mediump vec3 sampleAt;
      ${gateStatic?'uniform float gatePhase;':''}
      void main(){vec4 edges=vec4(worldXZ.x-limits.x,limits.y-worldXZ.x,worldXZ.y-limits.z,limits.w-worldXZ.y);
      float edge=min(min(edges.x,edges.y),min(edges.z,edges.w));bool backdrop=sampleAt.z<-.5;
      if(edge<0.&&!backdrop)discard;
      float material=backdrop?-sampleAt.z-1.:sampleAt.z;
      vec3 finish=shade;
      if(material>.5){
        vec4 sampleColor=texture2D(tile,sampleAt.xy);
        if(material<1.5){
          finish*=1.+.50*(sampleColor.r-.5);
          finish=mix(finish,shade*.70+vec3(.20,.19,.16),sampleColor.g);
        }else if(material<2.5){finish*=1.+.64*(sampleColor.b-.5);}
        else{finish*=1.+.68*(sampleColor.a-.5);}
      }
      ${gateStatic?`if(material>3.5){
        // Small constant-colour beads confined to the solid gate beams. Dampen
        // the pattern in the distance, where individual spots are subpixel.
        vec2 cell=fract(sampleAt.xy+vec2(.5,.5))-vec2(.5);
        cell.x+=.055*sin(floor(sampleAt.y+.5)*1.2+gatePhase);
        float bead=1.-smoothstep(.12,.20,length(cell));
        float visibility=smoothstep(.035,.15,gl_FragCoord.w);
        finish=mix(shade,vec3(.91,.77,.49),bead*(.28+.58*visibility));
      }`:''}
      ${makeShadow?`vec2 mapUV=(worldXZ-limits.xz)/(limits.yw-limits.xz);
      float sun=texture2D(sunlight,mapUV).r;
      float nearGround=1.-smoothstep(.26,.75,elevation);
      finish*=mix(vec3(.73,.78,.83),vec3(1.04,1.01,.95),sun)*nearGround+vec3(1.-nearGround);
      finish*=exposure;`:''}
      gl_FragColor=vec4(edge<.16&&!backdrop?vec3(.55,.35,.12):finish,1.);}`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('program');
    gl.useProgram(program);
    if(gateStatic)gatePhaseLocation=gl.getUniformLocation(program,'gatePhase');
    gl.uniform4fv(gl.getUniformLocation(program,'limits'),terrain.limits);
    if(streaming)atlas=makeTile();
    if(makeShadow){
      const shadow=makeShadow(blocks,terrain.limits);
      gl.activeTexture(gl.TEXTURE1);
      shadowTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,shadow.size,shadow.size,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,shadow.texels);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program,'sunlight'),1);
      gl.activeTexture(gl.TEXTURE0);
      exposureLocation=gl.getUniformLocation(program,'exposure');
    }
    attributes=[['p',0],['color',12],['surface',24]].map(([key,offset])=>[gl.getAttribLocation(program,key),offset]);
    for(const [location] of attributes)gl.enableVertexAttribArray(location);
    eyeLocation=gl.getUniformLocation(program,'eye');clipLocation=gl.getUniformLocation(program,'clipDepth');
    pitchLocation=gl.getUniformLocation(program,'pitch');cameraLocation=gl.getUniformLocation(program,'camera'); viewportRatio=gl.getUniformLocation(program,'aspect');
    gl.enable(gl.DEPTH_TEST); gl.clearColor(...sky,1);
  }
  function uploadChunk(chunk,detail,parts=chunk[detail],compact=false){
    const sides=compact?6:8;
    const angle=2*Math.PI/sides;
    const ring=Array.from({length:sides+1},(_,i)=>[Math.cos(i*angle),Math.sin(i*angle)]);
    const drumLight=Array.from({length:sides},(_,i)=>.8+.13*Math.cos((i+.5)*angle));
    const drumDepth=compact?Math.sqrt(3):2;
    const omitBottom=b=>compact&&!b.solid&&b.base<=0;
    const vertices=parts.reduce((sum,b)=>sum+(b.shape==='drum'?sides*9:omitBottom(b)?30:36),0);
    const data=new Float32Array(vertices*9);
    let cursor=0;
    function emit(b,face,vertex,color,arc=0){
      const [u,v,material]=surfaceAt?surfaceAt(b,face,vertex,arc):[0,0,0];
      // Backdrop vertices may render beyond the painted walk boundary.
      data[cursor]=vertex[0];data[cursor+1]=vertex[1];data[cursor+2]=vertex[2];
      data[cursor+3]=color[0];data[cursor+4]=color[1];data[cursor+5]=color[2];
      data[cursor+6]=u;data[cursor+7]=v;data[cursor+8]=b.backdrop?-(material+1):material;
      cursor+=9;
    }
    function quad(b,face,a,c,d,e,shade,arc=0){
      const begin=cursor;
      emit(b,face,a,shade,arc);emit(b,face,c,shade,arc);emit(b,face,d,shade,arc);
      // Both triangles use the same face-specific coordinates and colour.
      data.copyWithin(cursor,begin,begin+9);cursor+=9;
      data.copyWithin(cursor,begin+18,begin+27);cursor+=9;
      emit(b,face,e,shade,arc);
    }
    const faces = [[0,1,2,3,.87],[5,4,7,6,.78],[4,0,3,7,.7],[1,5,6,2,.9],[3,2,6,7,1],[0,4,5,1,.64]];
    for (const b of parts) {
      const left=b.x-b.width/2,right=b.x+b.width/2,near=b.z+b.depth/2,far=b.z-b.depth/2;
      const y=b.base,nearTop=terrain.top(b,near),farTop=terrain.top(b,far);
      if(b.shape==='drum'){
        // Preserve the silhouette and footprint at both detail levels.
        const point=(i,h)=>[b.x+ring[i][0]*b.width/2,h,b.z+ring[i][1]*b.depth/drumDepth];
        let arc=0;
        for(let i=0;i<sides;i++){
          const a=point(i,y),c=point(i+1,y),d=point(i+1,nearTop),e=point(i,nearTop);
          const shade=b.color.map(v=>v*drumLight[i]);
          quad(b,[a,c],a,c,d,e,shade,arc);
          for(const vertex of [[b.x,nearTop,b.z],e,d])emit(b,4,vertex,b.color);
          arc+=Math.hypot(c[0]-a[0],c[2]-a[2]);
        }
        continue;
      }
      const offset=b.farOffsetX||0;
      const leftNear=b.leftRise?terrain.top(b,near,left):nearTop,rightNear=b.leftRise?terrain.top(b,near,right):nearTop;
      const leftFar=b.leftRise?terrain.top(b,far,left+offset):farTop,rightFar=b.leftRise?terrain.top(b,far,right+offset):farTop;
      const corners=[[left,y,near],[right,y,near],[right,rightNear,near],[left,leftNear,near],
                     [left+offset,y,far],[right+offset,y,far],[right+offset,rightFar,far],[left+offset,leftFar,far]];
      for(const [face,[a,c,d,e,light]] of faces.entries()){
        // Keep roof soffits and raised landings; omit only concealed bottoms.
        if(face===5&&omitBottom(b))continue;
        const shade=b.color.map(v=>v*(lighting?.faces[face]??light));
        quad(b,face,corners[a],corners[c],corners[d],corners[e],shade);
      }
    }
    const asset={detail,compact,buffer:gl.createBuffer(),texture:gl.createTexture(),vertices};
    try{
      if(!asset.buffer||!asset.texture)throw Error('chunk-allocation');
      gl.bindBuffer(gl.ARRAY_BUFFER,asset.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D,asset.texture);
      const tile=detail==='near'?atlas:{size:1,texels:new Uint8Array([128,0,128,128])};
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tile.size,tile.size,0,gl.RGBA,gl.UNSIGNED_BYTE,tile.texels);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(gl.getError()!==gl.NO_ERROR)throw Error('chunk-upload');
    }catch(error){gl.deleteBuffer(asset.buffer);gl.deleteTexture(asset.texture);throw error;}
    return asset;
  }
  const warning=document.createElement('p');
  warning.setAttribute('role','status');
  warning.hidden=true;
  controls.append(warning);
  const blocked={
    wall:text('前方有障碍；可沿边侧移或后退。','Obstacle ahead. Move sideways along it or step back.'),
    slope:text('此坡面过陡。请沿坡脚绕行。','This bank is too steep. Follow its base.'),
    ledge:text('前方有高差。请沿边缘寻找缓坡或台阶。','There is a ledge here. Follow the edge to a ramp or steps.'),
    boundary:text('已到场景边线。可沿线移动或转身。','You have reached the marked scene edge. Follow the line or turn back.')
  };
  function draw(preparedSize=false) {
    if(!preparedSize)resizeDrawingBuffer();
    const compact=compactView();
    if(!streaming){
      const size=compact?16:64;
      if(size!==atlasSize){
        atlas=makeTile?makeTile(size):{size:1,texels:new Uint8Array([128,0,128,128])};
        atlasSize=size;
      }
    }
    const width=canvas.width,height=canvas.height;
    gl.viewport(0,0,width,height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    seats?.frame();
    const ground=terrain.ground(x,z),eye=ground+(seats?.mine()? .77 : terrain.eyeHeight)+stepOffset;
    renderedEyeOffset=stepOffset;
    // Keep all four near-plane corners inside the camera clearance, even in a wide canvas.
    const aspect=width/height,far=80;
    const near=Math.min(.08,.18/Math.sqrt(1+(1+aspect*aspect)/(1.46*1.46)));
    gl.uniform2f(clipLocation,(far+near)/(far-near),2*far*near/(far-near));
    canvas.dataset.ground=ground.toFixed(4);canvas.dataset.eye=eye.toFixed(4);
    if(makeShadow){
      // Fill rises gradually across the doorway. The adjoining open gallery
      // stays bright enough to be legible when looking out from the cell.
      const cellDepth=Math.min(1,Math.max(0,(x-9.75)/1.7));
      const inside=cellDepth*Math.max(0,Math.min(1,(13.5-x)*3,(z+3.2)*3,(1.2-z)*3));
      gl.uniform1f(exposureLocation,1+.13*inside*inside*(3-2*inside));
    }
    if(gateStatic)gl.uniform1f(gatePhaseLocation,gatePhase);
    gl.uniform1f(eyeLocation,eye);gl.uniform1f(pitchLocation,pitch);gl.uniform3f(cameraLocation,x,z,yaw); gl.uniform1f(viewportRatio,width/height);
    try{
      const scene=seats?[...chunks,{id:'walk-seats'}]:chunks;
      for(const chunk of scene){
        if(chunk.id==='walk-seats'&&live.get(chunk.id)?.compact!==compact){
          chunk.near=[];
          for(const point of points){
            const base=terrain.ground(0,point.z);
            const part=(y,width,height,depth,color)=>chunk.near.push({x:0,z:point.z,base:base+y,width,height,depth,color,shape:'drum'});
            part(.015,.8,.09,.64,[.47,.38,.22]);
            if(seats.occupied().includes(point.id)&&seats.mine()!==point.id){
              part(.1,.58,.19,.42,[.5,.32,.21]);part(.28,.35,.37,.26,[.56,.37,.24]);
              part(.65,.23,.23,.21,[.72,.54,.39]);
            }
          }
        }
        let asset=live.get(chunk.id);
        const lazy=streaming&&Boolean(chunk.bounds);
        const rendered=asset?.detail||'off';
        const previous=lazy?streaming.previous(chunk.id,rendered):rendered;
        const wanted=chooseDetail?chooseDetail(chunk,x,z,previous):'near';
        const detail=lazy?streaming.select(chunk,wanted):wanted;
        if(detail==='off'){if(asset)releaseChunk(chunk.id);continue;}
        if((detail!==asset?.detail||asset.compact!==compact)&&!(lazy&&streaming.blocked(chunk.id,detail))){
          try{
            // Ranked walks replace their whole mesh when quality changes. Free
            // it before uploading the replacement to avoid a two-mesh peak.
            // Streaming chunks retain their drawable fallback until the new one is ready.
            if(!streaming&&asset)releaseChunk(chunk.id);
            const next=uploadChunk(chunk,detail,detail==='near'&&lazy?streaming.parts(chunk.id):chunk[detail],compact);
            releaseChunk(chunk.id);live.set(chunk.id,next);asset=next;
          }catch(error){
            if(!lazy||gl.isContextLost())throw error;
            streaming.failed(chunk.id,detail);
          }
        }
        if(!asset)continue;
        gl.bindBuffer(gl.ARRAY_BUFFER,asset.buffer);
        for(const [location,offset] of attributes)gl.vertexAttribPointer(location,3,gl.FLOAT,false,36,offset);
        gl.bindTexture(gl.TEXTURE_2D,asset.texture);
        gl.drawArrays(gl.TRIANGLES,0,asset.vertices);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,null);
    }catch{failed();return;}
    const inside=([west,east,north,south])=>x>=west && x<=east && z>=north && z<=south;
    const stop=stops.find(s=>inside(s.bounds)||s.additionalBounds?.some(inside));
    const id=stop?.id || 'path';
    canvas.dataset.pitch=pitch.toFixed(3);canvas.dataset.yaw=yaw.toFixed(3); canvas.dataset.x=x.toFixed(2); canvas.dataset.z=z.toFixed(2);
    if(shelterLabel){
      const space=terrain.spaceAt(x,z);
      if(canvas.dataset.space!==space){
        canvas.dataset.space=space;
        shelterLabel.textContent=spaces[space];
      }
      sound?.place(space!=='open');
    }
    if (id!==current) {
      current=id; canvas.dataset.stop=id;
      const roomLink=document.getElementById('campus-current-room');
      if(roomLink){
        const source=stop&&document.getElementById('stop-'+id)?.querySelector('[data-segment-room]');
        roomLink.hidden=!source;
        if(source){roomLink.href=source.href;roomLink.textContent=source.textContent;}
        else roomLink.removeAttribute('href');
      }
      if(buildingLink){
        buildingLink.hidden=!stop?.building;
        if(stop?.building){
          canvas.dataset.buildingId=stop.building;buildingLink.href='#nalanda-building-'+stop.building;
          buildingLink.textContent=text('当前建物登记','Current building record')+' · '+stop.building;
        }else{
          delete canvas.dataset.buildingId;buildingLink.removeAttribute('href');
        }
      }
      if(compareButton)compareButton.disabled=!stop;
      const prior=document.querySelector('#campus-stops [aria-current]');
      prior?.removeAttribute('aria-current');
      if (stop) {
        visited.add(id);
        const row=document.getElementById('stop-'+id);
        row.setAttribute('aria-current','location'); row.dataset.visited='true';
        selectNotes(row);
      }
      status.textContent=(stop ? stop.name[lang] : text('校园主路','Campus path'))+' · '+visited.size+' / '+stops.length;
    }
    if(publicCue){
      publicCue.hidden=false;
      const atTeachingCourt=id==='m9-court'||id==='gallery'||(x>=1.7&&x<=3&&z>=1.15&&z<=3.1);
      teachingEvidence.hidden=!atTeachingCourt;
      if(!atTeachingCourt)teachingEvidence.open=false;
      const octant=(Math.round(yaw/(Math.PI/4))%8+8)%8;
      const name=lang?['north','northeast','east','southeast','south','southwest','west','northwest'][octant]:
        ['北','东北','东','东南','南','西南','西','西北'][octant];
      const heading=text('面向','Facing ')+name;
      if(compass.textContent!==heading)compass.textContent=heading;
      const cue=updateJunctionMap?.(x,z,id,visited)??publicRouteCue(x,z,id,visited,lang,easternRoute);
      if(cueText.textContent!==cue)cueText.textContent=cue;
    }
    if(canvas.dataset.obstruction!==obstruction){
      canvas.dataset.obstruction=obstruction;
      warning.hidden=!obstruction;
      warning.textContent=blocked[obstruction]||'';
    }
    guide?.update(x,z,yaw,obstruction);
    if(reportedPose && (x!==reportedPose[0] || z!==reportedPose[1] || yaw!==reportedPose[2] || pitch!==reportedPose[3])){
      recoveryStatus.textContent='';reportedPose=null;
    }
  }
  let lastFrameTime=0;
  function tick(time) {
    // A frame queued by an input draw can carry an earlier compositor timestamp.
    // Keep the integration clock monotonic so the following frame cannot count time twice.
    time=Math.max(time,lastFrameTime);
    lastFrameTime=time;
    frame=0;
    if (away || document.hidden || comparePanel?.open || !gl || gl.isContextLost()) return;
    if(guide?.paused()||reading.blocked()||seats?.busy()){draw();return;}
    const dt=last ? Math.max(0,Math.min((time-last)/1000,.06)) : 0; last=time;
    const rotation=(Number(pressed('turn-right'))-Number(pressed('turn-left')))*dt*1.6;
    yaw+=rotation;
    const forward=Number(pressed('forward'))-Number(pressed('back'))+(moveTouch?.forward||0);
    const side=Number(pressed('right'))-Number(pressed('left'))+(moveTouch?.side||0);
    const factor=speed/Math.max(1,Math.hypot(forward,side));
    integrate(motion,(side*Math.cos(yaw)+forward*Math.sin(yaw))*factor,
      (side*Math.sin(yaw)-forward*Math.cos(yaw))*factor,dt);
    const next=slide(x,z,motion.dx,motion.dz,(a,b,c,d)=>obstruct(a,b,c,d)); if(next.obstruction)obstruction=next.obstruction;
    else if(next.x!==x||next.z!==z)obstruction='';
    advanceTutorial(forward,Math.max(0,(next.x-x)*Math.sin(yaw)-(next.z-z)*Math.cos(yaw)),rotation);
    // Distance actually travelled drives the opt-in effect. Turning in place and pushing a wall keep the eye still.
    const distance=Math.hypot(next.x-x,next.z-z);
    if(gateStatic&&!gateStatic.checked)gatePhase=(gatePhase+distance*.65)%(2*Math.PI);
    if(distance||rotation)guide?.manual();
    if(cameraMotion.checked && !reduceMotion.matches && distance && dt && (motion.vx || motion.vz)){
      stepPhase=(stepPhase+distance*7)%(2*Math.PI);
      stepOffset=.014*Math.sin(stepPhase)*Math.min(1,distance/(dt*speed));
    }else {stepOffset=0;}
    x=next.x; z=next.z;
    draw();
    sound?.move(distance,canvas.dataset.space!=='open');
    if (keys.size || heldButtons.size || moveTouch?.forward || moveTouch?.side || motion.vx || motion.vz) wake(); else last=0;
  }
  let away=false;
  function visibility(){
    if(away||document.hidden){sound?.mute();rest();cancelAnimationFrame(frame);frame=0;}
    else wake();
  }
  window.addEventListener('pagehide',()=>{away=true;visibility();dispose();});
  window.addEventListener('pageshow',event=>{
    if(event.persisted){readMotionPreference();updateMotionPreference();}
    away=false;
    if(!canvas.hidden&&!gl){try{initialize();}catch{failed();}}
    visibility();
  });
  function wake() { if (!away && !document.hidden && !comparePanel?.open && !frame && gl) frame=requestAnimationFrame(tick); }
  function wakeForInput(event){
    if(!gl||away||document.hidden||comparePanel?.open)return;
    if(!last){
      // A native event may already have waited in the input queue. Integrate
      // that real held time, bounded by the same physics cap as any frame.
      const now=performance.now(),arrival=event.timeStamp;
      if(now<lastFrameTime){wake();return;}
      last=arrival>0&&arrival<=now?Math.max(lastFrameTime,arrival):now;
      if(!frame&&now-last>=1000/120){
        tick(now);return;
      }
    }
    wake();
  }
  const sensitivity=document.getElementById('walk-sensitivity');
  const movePad=document.getElementById('touch-walk'),lookPad=document.getElementById('touch-look');
  function bindLook(target,touch){
    target.addEventListener('pointerdown',event=>{
      if(drag||!gl||away||document.hidden||reading.blocked()||guide?.paused()||event.button!==0)return;
      if(touch?event.pointerType!=='touch':event.pointerType!=='mouse'||!event.isPrimary)return;
      event.preventDefault();
      if(!touch)canvas.focus({preventScroll:true});
      drag={target,id:event.pointerId,x:event.clientX,y:event.clientY};
      target.setPointerCapture(event.pointerId);target.dataset.held='';
    });
    target.addEventListener('pointermove',event=>{
      if(drag?.target!==target||event.pointerId!==drag.id)return;
      if(!touch&&!(event.buttons&1)){endDrag();return;}
      const scale=touch ? .006 : Number(sensitivity?.value||.006);
      const turn=(event.clientX-drag.x)*scale;
      if(turn||event.clientY!==drag.y)guide?.manual();
      pitch=Math.max(-1.12,Math.min(1.12,pitch-(event.clientY-drag.y)*scale));
      yaw+=turn;drag.x=event.clientX;drag.y=event.clientY;
      advanceTutorial(0,0,turn);wake();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      target.addEventListener(type,event=>{
        if(drag?.target!==target||drag.id!==event.pointerId)return;
        endDrag();released=type==='pointerup';wake();
      });
    }
  }
  bindLook(canvas,false);bindLook(lookPad,true);
  // These two pads own their gestures. A browser fling after a drag can otherwise
  // consume the next tap on an ordinary link outside the pad.
  for(const pad of [movePad,lookPad])pad.addEventListener('touchstart',event=>{
    if(event.cancelable&&(pad===moveTouch?.target||pad===drag?.target))event.preventDefault();
  },{passive:false});
  movePad.addEventListener('pointerdown',event=>{
    if(moveTouch||event.pointerType!=='touch'||!gl||away||document.hidden||reading.blocked()||guide?.paused())return;
    event.preventDefault();
    moveTouch={target:movePad,id:event.pointerId,x:event.clientX,y:event.clientY,side:0,forward:0};
    movePad.setPointerCapture(event.pointerId);movePad.dataset.held='';
  });
  movePad.addEventListener('pointermove',event=>{
    if(moveTouch?.id!==event.pointerId)return;
    const dx=event.clientX-moveTouch.x,dy=moveTouch.y-event.clientY,length=Math.hypot(dx,dy);
    const factor=length>5?Math.min(1,(length-5)/24)/length:0;
    moveTouch.side=dx*factor;moveTouch.forward=dy*factor;wakeForInput(event);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    movePad.addEventListener(type,event=>{
      if(moveTouch?.id!==event.pointerId)return;
      endMove();released=type==='pointerup';stopIfReleased();
    });
  }
  canvas.addEventListener('keydown',event=>{
    if (event.isComposing || !actions[event.code] || reading.blocked() || guide?.paused() || away || document.hidden) return;
    event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    wakeForInput(event);
  });
  window.addEventListener('keyup',event=>release(event.code));
  for (const button of controls.querySelectorAll('[data-action]')) {
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0||away||document.hidden||reading.blocked()||guide?.paused()||heldButtons.has(event.pointerId))return;
      event.preventDefault();button.dataset.held='';heldButtons.set(event.pointerId,button);button.setPointerCapture(event.pointerId);wakeForInput(event);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      button.addEventListener(type,event=>{
        if(heldButtons.get(event.pointerId)!==button)return;
        heldButtons.delete(event.pointerId);stopCapture(button,event.pointerId);
        released=type==='pointerup';stopIfReleased();
      });
    }
  }
  window.screen?.orientation?.addEventListener('change',rest);
  window.addEventListener('blur',()=>{sound?.mute();rest();});
  canvas.addEventListener('blur',rest);
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('resize',wake);
  const routeNotes=document.getElementById('route-text-link');
  function selectNotes(row){
    const entry=row.querySelector('a');
    if(!routeNotes||!entry)return;
    const target=new URL(entry.href);
    if(entry.hasAttribute('data-direct-observation')){
      for(const link of document.querySelectorAll('#visit-note,[data-walk-text-mode]'))link.href=target.href;
    }else if(!row.querySelector('[data-stop-notes]')){
      target.pathname+='/route-notes';
      target.searchParams.set('view','text');
      target.hash='route-observation';
    }
    routeNotes.href=target.href;
  }
  function failed(openerFocused=false) {
    const active=document.activeElement;
    const wasWalking=openerFocused||active===canvas || active===start || controls.contains(active)||comparePanel?.open;
    if(comparePanel?.open)comparePanel.close();
    rest();
    cancelAnimationFrame(frame);
    frame=0;
    dispose();
    current='';
    controls.hidden=true;if(optionsToggle)optionsToggle.hidden=true;
    canvas.hidden=true;
    start.textContent=text('重试三维步行','Retry 3D walk');
    start.hidden=false;
    status.hidden=false;
    status.textContent=text('三维暂不可用。可打开本站文字观察点，稍后重试。',
      '3D is unavailable. Read this stop in text or retry the walk.');
    if (wasWalking && !document.hidden) {
      const local=document.getElementById('walk-offline-stop');
      (local&&!local.hidden?local:routeNotes)?.focus();
    }
  }
  document.getElementById('campus-close')?.addEventListener('click',()=>{
    rest();dispose();controls.hidden=true;if(optionsToggle)optionsToggle.hidden=true;canvas.hidden=true;start.hidden=false;
    start.textContent=text('继续三维步行','Resume 3D walk');
    current='';
    status.textContent=text('已退出三维步行，可从原位置继续。','3D walk closed. You can resume from this position.');
    walkOpener.focus();
  });
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failed();});
  canvas.addEventListener('webglcontextrestored',()=>{
    start.hidden=false;
    status.textContent=text('三维已恢复，可从原位置继续。','3D is available again. Continue from your position.');
    start.textContent=text('继续三维步行','Resume 3D walk');
  });
  // The return link contains only a named, authored observation; arbitrary coordinates are never read.
  const restored=pair?.arrivalStop||stops.find(stop=>location.hash==='#stop-'+stop.id);
  if(!restored){
    // From the entrance aim at the walkable approach between the first marker and the path centre.
    if(canvas.dataset.entrance==='nalanda'){x=.22;yaw=Math.atan2(-.22,5);}
    if(canvas.dataset.entrance==='foothill')yaw=Math.atan2(.24,6);
  }else if(landmark)landmark.hidden=true;
  let directArrival=false;
  if (restored) {
    selectNotes(document.getElementById('stop-'+restored.id));
    const [west,east,north,south]=restored.bounds;
    const rx=(west+east)/2, rz=(north+south)/2;
    if (!obstruct(rx,rz,rx,rz)) {
      x=rx;z=rz;
      const params=new URL(location.href).searchParams;
      directArrival=params.get('from')==='map'&&params.get('arrival')==='stop';
      if(directArrival)guide?.setMode('map');
    }
  }
  const entryPose={x,z,yaw,pitch};
  const resuming=reading.resume();
  start.addEventListener('click',()=>{
    walkOpener=start;
    const openerFocused=document.activeElement===start;
    try {
      status.hidden=false;canvas.hidden=false;controls.hidden=false;start.hidden=true;
      if(optionsToggle)optionsToggle.hidden=false;
      if(!started)tutorialOpen(!restored&&!resuming);
      // Resolve the actual visible viewport before allocating the WebGL backing store.
      resizeDrawingBuffer(true);
      initialize();
      started=true;
      draw(true);
      canvas.focus({preventScroll:true});
      canvas.scrollIntoView({block:'start',behavior:'instant'});
    }catch{failed(openerFocused);}
  });
  const observationButton=document.querySelector('[data-observation-walk]');
  if(observationButton && guide){
    const index=Number(observationButton.dataset.observationWalk);
    const row=stops[index] && document.getElementById('stop-'+stops[index].id);
    if(row?.dataset.textNotes && new URL(row.dataset.textNotes,location.href).searchParams.get('area')===observationButton.dataset.walkArea){
      observationButton.hidden=false;
      observationButton.addEventListener('click',()=>{
        if(canvas.hidden)start.click();
        if(canvas.hidden)return;
        walkOpener=observationButton;
        guide.goTo(index);
        tutorialOpen(false);
        canvas.focus({preventScroll:true});
        canvas.scrollIntoView({block:'nearest'});
      });
    }
  }
  if(buildingLink){
    for(const point of document.querySelectorAll('[data-map-building]')){
      point.addEventListener('click',event=>{
        if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)
          rememberBird(point.dataset.mapBuilding,point.getBoundingClientRect().top);
      });
    }
    for(const back of [birdLink,...document.querySelectorAll('[data-bird-back]')]){
      back.addEventListener('click',event=>{
        if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        const id=back.dataset.birdBack||birdOrigin?.id;
        const point=document.getElementById('bird-point-'+id);
        if(!point)return;
        event.preventDefault();rest();reading.dismissMaterial();
        history.pushState(null,'','#'+point.id);
        point.focus({preventScroll:true});
        const offset=birdOrigin?.id===id?birdOrigin.top:null;
        if(Number.isFinite(offset)&&offset>=0&&offset<innerHeight){
          window.scrollBy(0,point.getBoundingClientRect().top-offset);
        }else point.scrollIntoView({block:'center'});
      });
    }
    for(const button of document.querySelectorAll('[data-building-stop],[data-building-entry]')){
      const entry=button.dataset.buildingEntry;
      const index=stops.findIndex(stop=>entry?stop.building===entry:stop.id===button.dataset.buildingStop);
      if(index<0)continue;
      button.hidden=false;
      button.onclick=()=>{
        const building=stops[index].building;
        if(birdOrigin?.id!==building)rememberBird(building,null);
        if(canvas.hidden)start.click();
        if(!gl||canvas.hidden){
          selectNotes(document.getElementById('stop-'+stops[index].id));routeNotes?.focus();return;
        }
        guide.goTo(index);
        if(entry){
          // Both entrances are on the authored approach, facing inward before the first step.
          if(entry==='T3'){const flight=blocks.find(b=>b.part==='temple-3-north-stair');x=flight.x;z=flight.z-flight.depth/2-.4;yaw=Math.PI;}
          if(entry==='M9'){const gate=blocks.find(b=>b.part==='m9-gate-head');x=gate.x-.52;z=gate.z;yaw=Math.PI/2;}
          pitch=0;draw();
        }
        canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'nearest'});
      };
    }
  }
  if((resuming&&!location.hash.startsWith('#nalanda-building-'))||directArrival){
    start.click();
    // Native fragment positioning runs after deferred geometry on a fresh document.
    const refocus=()=>requestAnimationFrame(()=>{
      const active=document.activeElement;
      if(canvas.hidden||document.hidden||active!==document.body&&active!==canvas&&
        !active?.closest('#campus-stops,#site-title,#observation-title'))return;
      canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'start'});
    });
    if(document.readyState==='complete')refocus();
    else window.addEventListener('pageshow',refocus,{once:true});
  }
}
const campusBootBlocks=campusBlocks.map(b=>{
    if(!b.chunk)return b;
    const {material,color,...core}=b;
    return {...core,color:[.62,.39,.27]};
  });
export function unmarkedCampusTerrain(){
  return 'export default '+JSON.stringify(campusBootBlocks.filter(block=>block.part!=='route-sign'))+';';
}
export const campusTerrainSource='export default '+JSON.stringify(campusBootBlocks)+';';
export function walkClientSource(blocks,stops,navigation,environment){
  const bootBlocks=environment?.separateTerrain?'terrainBlocks':JSON.stringify(blocks===campusBlocks?campusBootBlocks:blocks);
  const materials=blocks.some(b=>b.material),chunked=blocks.some(b=>b.chunk);
  const tile=environment?.tile||(materials?campusMaterialTile:null);
  const surface=environment?.surface||(materials?campusSurface:null);
  const seatSite=blocks===campusBlocks?'nalanda':environment?.seatSite;
  const seats=walkSeatPoints[seatSite];
  // A delayed module may arrive after a timeout, retry, or restored navigation.
  const gateChoiceSource=blocks.some(block=>block.finish==='gate-particles')?createGateParticleChoice.toString()+'\n':'';
  return gateChoiceSource+(blocks===campusBlocks?streamCampusDetails.toString()+'\n'+createCampusSound.toString()+'\n'+publicRouteCue.toString()+'\n'+mountJunctionMap.toString()+'\n'+mountComparison.toString()+'\n':'')+`const geometry=document.getElementById('walk-geometry');
const attempt=new URL(import.meta.url).searchParams.get('walkAttempt') || '1';
if(document.getElementById('campus-start') && !geometry?.dataset.ready && attempt===(geometry?.dataset.revision || '1')){
`+'('+mountCampus.toString()+')('+[bootBlocks,JSON.stringify(stops),walkTerrain.toString(),
    integrateWalk.toString(),slideWalk.toString(),String(manualWalkSpeed),navigation?.toString()||'null',walkInterruptions.toString(),routeToSafeStop.toString(),tile?.toString()||'null',surface?.toString()||'null',materials?campusMorningShadow.toString():'null',chunked?importWalkChunks.toString():'null',chunked?walkDetail.toString():'null',JSON.stringify(environment?.lighting||null),JSON.stringify(seats?{[seatSite]:seats}:null),seats?mountWalkSeats.toString():'null',blocks===campusBlocks||environment?.meetingSite==='DG-23'?mountCampusPair.toString():'null'].join(',')+');\nif(geometry){geometry.dataset.ready="true";geometry.dispatchEvent(new Event("walk-ready"));}}';
}
export const campusClientSource=walkClientSource(campusBlocks,campusStops,visitNavigation);

const teachingClient=walkClientSource(campusBlocks,campusStops,visitNavigation,{separateTerrain:true});
export function campusTeachingWalkSource(revision){
  const suffix=revision&&/^\d{1,12}$/.test(revision)?'?walkAttempt='+revision:'';
  return 'import terrainBlocks from "./terrain.js'+suffix+'";\n'+teachingClient;
}
