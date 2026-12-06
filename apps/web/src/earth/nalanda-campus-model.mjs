import {eastRouteBlocks,eastStops} from './nalanda-east-route.mjs';
import {publicRouteSigns} from './nalanda-public-route.mjs';
import {campusPlanBuildings,campusPlanTies,campusPositionFromPlan} from './nalanda-plan-registration.mjs';

// Original schematic units. Only the relative positions of monumental groups come from the cited plan.
export const campusPath = '/monastery/earth/sites/DG-28/campus';
// Local plan for the fifth enlargement only. India, Gupta Temples tentative list 6805,
// Site 3. The centre and cardinal alignment register the footprint to the existing
// schematic walk; there are no surveyed site-wide tie points here.
export const temple3Plan={
  phase:5,centre:campusPositionFromPlan(...campusPlanTies.temple3.pixel),feetPerUnit:10,widthFeet:50,depthFeet:50,heightFeet:20,
  northStair:{count:10,tread:.4,width:1.55},approachZ:-.45,
};
const {centre,feetPerUnit,widthFeet,depthFeet,northStair}=temple3Plan;
const halfWidth=widthFeet/(2*feetPerUnit),halfDepth=depthFeet/(2*feetPerUnit);
const northEdge=centre.z-halfDepth;
export const campusStops = [
  {id:'temple-3', building:'T3', name:['三号大塔','Temple 3'], bounds:[-1.6,1.6,5.5,8.3],
    // Retain the original direct-arrival point on the main path. Also recognise visitors on the monument.
    additionalBounds:[[centre.x-halfWidth,centre.x+halfWidth,northEdge,centre.z+halfDepth],
      [centre.x-northStair.width/2,centre.x+northStair.width/2,northEdge-northStair.count*northStair.tread,northEdge]],
    note:['从南入口沿浅色主路向北，左前方的方台与角塔是三号大塔。若要登台，沿主路走过塔身，遇横向浅色支路左转，到阶前再左转向南登阶。原路下阶可回到主路。',
      'From the south entrance, the square terrace and corner towers ahead on your left mark Temple 3. To climb it, walk north past the tower, turn left on the pale cross-path, then left again to ascend the north stair. Retrace the stair to the main path.']},
  {id:'m9-court', building:'M9', name:['M9 讲学与辩经院（推演）','M9 courtyard · teaching interpretation'], bounds:[3,9.7,.15,4.6],
    note:['从西门向东走进露天庭院，向北可见一排廊柱和檐下的两级踏步。院内东南侧的赭色矮台设有讲席。从西门向东南看，再从北廊向东南回望，可比较讲者与听众的位置。',
      'Walk east through the west gate into the open courtyard. Look north for a row of posts and two steps under the eaves. Look across the courtyard toward the ochre teaching dais in its southeast corner. Compare it from the west gate and from the north gallery.']},
  {id:'gallery', building:'M9', name:['僧房回廊','Cell gallery'], bounds:[2.5,10,-2.4,.15],
    note:['走上踏步后，横梁和廊顶从头顶延伸。北墙两处邻室门面以双横木封闭。沿柱廊向东，穿过两侧有浅色门框的开放门洞，跨门槛进入示例僧房。要前往北排，可在两处封闭邻室西边的门洞向北跨过木槛。',
      'At the top of the steps, a beam and roof run overhead. Two adjacent doorways on the north wall are closed with double rails. Follow the gallery east through the open doorway with pale jambs and cross the sill into the example cell. To visit the north row, use the opening west of the two closed bays and step north over its timber sill.']},
  {id:'cell', building:'M9', name:['示例僧房','Example monastic cell'], bounds:[10.3,13,-2.7,.75],
    note:['室内顶板较低，脚下地坪颜色较深。从门内可回望柱廊。可打开本站文字资料，读后沿原门洞向西回廊、向南下阶，再穿西门回到主轴。',
      'Inside, the lower ceiling and darker floor mark the enclosed space. Look back through the doorway to the gallery. Open the observation notes, then retrace the sill west, descend the steps south and leave by the west gate to regain the main axis.']},
  {id:'temple-14', building:'T14', name:['十四号佛殿','Temple 14'], bounds:[-1.7,1.7,-10,-6.5],
    note:['回到主路后向北走，西侧台基标记十四号佛殿。可在此对照考古图上的相对方位。',
      'Turn north on the main path. The plinth to the west marks Temple 14. Compare its position with the archaeological plan.']},
  ...eastStops,
  // Append this optional branch to keep historical numbered notes stable.
  {id:'m9-north-cell',building:'M9',name:['M9 北排示例僧房','M9 north-row example cell'],bounds:[2.68,5.22,-5.78,-3.39],
    source:{url:'https://ignca.gov.in/Asi_data/21777.pdf',label:['ASI 1932–33，印刷第 135–136 页，九号僧院','ASI 1932–33, printed pp. 135–136, Monastery 9']},
    note:['由北廊向北跨过木槛入房。报告记下四边廊前的房列、通常每房一个门洞及木板门槛。此间无编号，门址、净宽、层位与屋高皆为示意。西廊北端的后砌小室另有记录。转身朝南，经原门回廊。','Enter north from the gallery across the wooden sill. The excavation records galleries in front of rooms on all four sides, single door openings and plank sills. This unnumbered example has an interpreted doorway position, clearance, phase and roof height. The later room at the north end of the west gallery is a separate feature. Turn south and return through the same opening.']},
];

const block = (x, z, width, depth, height, finish, solid = true, base = 0) =>
  ({x,z,width,depth,height,...(Array.isArray(finish)?{color:finish}:finish),solid,base});
const brick=color=>({material:'brick',color}),stone=color=>({material:'stone',color}),wood=color=>({material:'wood',color});
const clay=brick([.61,.35,.22]),coping=brick([.75,.47,.30]),paving=stone([.78,.67,.49]),grass=[.49,.55,.36];
function temple3Blocks(){
  const {centre:{x,z},feetPerUnit,widthFeet,depthFeet,heightFeet,northStair,approachZ}=temple3Plan;
  const width=widthFeet/feetPerUnit,depth=depthFeet/feetPerUnit,height=heightFeet/feetPerUnit;
  const north=z-depth/2;
  const parts=[
    {...block(x,z,width,depth,height,clay,false),part:'temple-3-plinth'},
    block(x/2,approachZ,-x+1.55,1.55,.035,paving,false,-.035),
    block(x,(north+approachZ)/2,northStair.width,north-approachZ,.035,paving,false,-.035),
  ];
  // Setbacks, courses, stair dimensions and tower profiles are original walking geometry.
  for(let i=0;i<northStair.count;i++){
    const stepZ=north-(northStair.count-i-.5)*northStair.tread;
    parts.push({...block(x,stepZ,northStair.width,northStair.tread+.001,height*(i+1)/northStair.count,
      i%2?coping:clay,false),part:'temple-3-north-stair'});
  }
  for(const dx of [-1,1])for(const dz of [-1,1]){
    const tx=x+dx*(width/2-.56),tz=z+dz*(depth/2-.56);
    parts.push({...block(tx,tz,.88,.88,.72,clay,true,height),part:'temple-3-corner'},
      block(tx,tz,.74,.74,.21,coping,true,height+.72),
      {...block(tx,tz,.58,.58,.52,clay,true,height+.93),part:'temple-3-drum',shape:'drum'});
  }
  return parts;
}
export const campusBlocks = [
  {...block(3,1,25,29,.05,grass,false,-.08),visitorRadius:.28},
  block(0,1,2.7,25,.04,paving,false,-.03),
  // Original earth bank beside the southern approach; its exposed face is steeper than the walkable route.
  {...block(-3.4,10.6,2.4,1.2,.05,[.58,.47,.33],false,-.06),rise:1.2},
  ...temple3Blocks().map(b=>({...b,chunk:'temple-3'})),
  block(-4.5,-8,5.8,5.3,.7,clay), block(-4.5,-8,4.7,4.1,2.4,coping,true,.7),
  block(-4.5,-8,3.7,3.1,.45,clay,true,3.1),
  ...m9Blocks().map(b=>({...b,chunk:'m9'})),
  ...publicRouteSigns(),
  ...distantOutlines(),
  ...eastRouteBlocks(),

];
function distantOutlines(){
  // A non-walkable ground strip supports the two distant outlines beyond the east rim.
  const parts=[{...block(16.12,.7,3.76,24,.04,grass,true,-.07),backdrop:true}];
  for(const [id,pixel] of campusPlanBuildings){
    if(!['M1','M4','T12','T13'].includes(id))continue;
    const {x,z}=campusPositionFromPlan(...pixel);
    // Four plan centres can be shown without overlapping the walkable M9 model.
    // Each silhouette is a scale-compressed orientation aid; dimensions are authored.
    const add=(dx,dz,w,d,h,finish,base=0)=>parts.push({
      ...block(x+dx,z+dz,w,d,h,finish,true,base),part:'campus-outline',building:id,backdrop:id.startsWith('M')
    });
    if(id.startsWith('M')){
      for(const sign of [-1,1]){
        add(0,sign*.52,1.65,.13,.68,clay);
        add(sign*.76,0,.13,1.04,.68,clay);
      }
    }else{
      add(0,0,2.05,.95,.42,clay);
      add(0,0,1.67,.7,.22,coping,.42);
    }
  }
  return parts;
}
function m9Blocks(){
  // Local material values for the existing morning-light model. The shaded
  // gallery floor meets two lighter exposed treads at the courtyard exit.
  const tread=stone([.84,.74,.57]),galleryFloor=stone([.63,.55,.44]);
  return [
    block(4,2,8,1.9,.04,paving,false,-.02),
    block(7.6,.8,10.8,7.7,.05,stone([.69,.53,.37]),false,-.05),
    // Two approach treads, the gallery, the doorway sill and the cell floor.
    block(6.1,.51,7.4,.38,.06,tread,false),
    block(6.1,.14,7.4,.36,.115,tread,false),
    block(6.1,-1.18,7.4,2.28,.17,galleryFloor,false),
    {...block(10,-.9,.42,1.95,.25,coping,false),space:'threshold'},
    block(11.65,-1.05,2.9,3.94,.16,stone([.52,.42,.33]),false),
    // M9 excavation records plank sills. This north opening is illustrative.
    {...block(3.95,-3.15,1.4,.48,.21,wood([.59,.40,.25]),false),space:'threshold'},
    block(3.95,-4.58,2.86,2.9,.16,stone([.52,.42,.33]),false),
    block(3.95,-5.95,2.96,.22,2.30,clay),
    ...[2.53,5.37].map(x=>block(x,-4.55,.20,2.8,2.30,clay)),
    {...block(3.95,-4.60,3.04,2.92,.19,wood([.43,.32,.23]),true,2.30),space:'cell'},
    block(3.95,-3.15,1.4,.45,.24,wood([.46,.32,.21]),true,2.06),
    // M9 west wall has a wide opening at z=2. The eastern cell opens onto the gallery at z=-1.
    block(2.2,-.95,.48,4.1,1.9,clay), block(2.2,4.15,.48,2.0,1.9,clay),
    block(7.65,5.0,11.35,.45,2.0,clay), block(2.6125,-3.15,1.275,.45,2.3,clay), block(8.9875,-3.15,8.675,.45,2.3,clay),
    block(13.15,.9,.45,8.3,2.1,clay), block(11.55,1.05,3.3,.42,2.2,coping),
    block(10,-2.55,.4,1.2,2.1,clay), block(10,.65,.4,.8,2.1,clay),
    block(10.0,-.9,.45,1.95,.27,coping,true,2.05),
    // The nomination records the gate and continuous galleries. The roof spans,
    // beams and colours below are original cues for this north-gallery route.
    block(2.2,.97,.48,.26,.15,clay,true,1.90),
    block(2.2,3.28,.48,.26,.15,clay,true,1.90),
    block(6.2,-3.15,7.8,.45,.15,clay,true,2.30),
    {...block(2.2,2.125,.55,2.5,.24,brick([.83,.61,.40]),true,2.05),part:'m9-gate-head',space:'gateway'},
    {...block(6.2,-1.38,7.8,3.48,.22,wood([.45,.30,.20]),true,2.45),part:'m9-gallery-roof',space:'gallery'},
    {...block(6.2,.05,7.8,.32,.19,wood([.39,.29,.21]),true,2.27),part:'m9-gallery-beam'},
    {...block(11.65,-1.05,3.55,4.5,.24,wood([.39,.32,.26]),true,2.10),part:'m9-cell-roof',space:'cell'},
    ...[3.2,5.5,7.8,9.4].map(x => block(x,.05,.22,.22,2.46,wood([.59,.39,.25]))),
    // Original closed bay fronts stop at the north wall. The new north opening is west of both closed fronts.
    ...[5.9,8.55].flatMap(x=>[
      {...block(x,-2.87,1.35,.12,1.85,wood([.36,.26,.20])),part:'m9-closed-bay'},
      ...[.64,1.20].map(base=>({...block(x,-2.76,1.50,.12,.15,wood([.78,.62,.41]),true,base),part:'m9-closed-rail'}))
    ]),
    ...[-1.95,.15].map(z=>({...block(9.76,z,.10,.13,2.05,stone([.80,.70,.51])),part:'m9-open-jamb'})),
    // Teaching arrangement for the virtual lesson. Keep the west gate and gallery approaches open.
    {...block(8.85,3.48,2.1,1.38,.27,brick([.80,.48,.28])),part:'m9-teaching-dais'},
    {...block(9.08,3.5,.80,.75,.27,wood([.37,.25,.17]),true,.27),part:'m9-teaching-seat'},
    {...block(9.43,3.5,.12,.76,.46,wood([.78,.59,.38]),true,.54),part:'m9-teaching-seat-back'},
    ...[4.75,5.9].map(x=>({...block(x,3.65,.72,.58,.03,[.70,.54,.30],false),part:'m9-listening-mat'})),
    block(12.35,-2.45,.85,.65,.4,paving),
  ];
}

// Non-solid blocks are supporting surfaces. A rise raises their far (-Z) edge.
export function walkTerrain(blocks) {
  const radius=blocks.find(part=>part.visitorRadius)?.visitorRadius??.24;
  const bodyHeight=1.72,maxStep=.22,eyeHeight=1.50;
  // Outer visible limits. Stop the circular body one radius inside their painted rim.
  const limits=blocks.find(part=>part.limits)?.limits ?? [-7.94,14.24,-11.94,13.34],maxGrade=.6;
  const floors=blocks.filter(part=>!part.solid);
  function top(part,z,x=part.x){
    const fraction=Math.max(0,Math.min(1,(part.z+part.depth/2-z)/part.depth));
    const centre=part.x+(part.farOffsetX||0)*fraction;
    const across=part.leftRise?part.leftRise*Math.max(0,Math.min(1,.5-(x-centre)/part.width)):0;
    return part.base+part.height+(part.rise||0)*fraction+across;
  }
  function covers(part,x,z,padding=0){
    const skew=part.farOffsetX||0;
    const centre=part.x+(skew?skew*Math.max(0,Math.min(1,(part.z+part.depth/2-z)/part.depth)):0);
    const dx=Math.max(0,Math.abs(x-centre)-part.width/2);
    const dz=Math.max(0,Math.abs(z-part.z)-part.depth/2);
    // Arithmetic on shared slice endpoints can differ by a few floating-point ulps.
    if(dx*dx+dz*dz<=(padding+1e-9)**2)return true;
    if(!padding || !skew || dz>padding || dx>padding*Math.hypot(1,skew/part.depth))return false;
    // The closest point on an angled side can be ahead or behind the body's centre.
    const sideX=part.x+(x<centre?-part.width:part.width)/2,nearZ=part.z+part.depth/2;
    const t=Math.max(0,Math.min(1,((x-sideX)*skew-(z-nearZ)*part.depth)/(skew*skew+part.depth*part.depth)));
    return (x-sideX-skew*t)**2+(z-nearZ+part.depth*t)**2<=padding*padding;
  }
  const spaceParts=blocks.filter(part=>part.space);
  function spaceAt(x,z){
    // The sill overlaps both eaves; on either side the matching cover defines the transition.
    return spaceParts.find(part=>covers(part,x,z))?.space || 'open';
  }
  function ground(x,z){
    if(x<limits[0] || x>limits[1] || z<limits[2] || z>limits[3])return -Infinity;
    let highest=-Infinity;
    for(const floor of floors)if(covers(floor,x,z))highest=Math.max(highest,top(floor,z,x));
    return highest;
  }
  // Sample the full circular footprint, including the side facing a drop while sliding.
  // Measure overlap only near a ledge so a restored pose there can move back onto support.
  const diag=Math.SQRT1_2;
  const rim=[[1,0],[-1,0],[0,1],[0,-1],[diag,diag],[diag,-diag],[-diag,diag],[-diag,-diag]];
  function exposure(x,z,floor){
    let worst=0;
    for(const [dx,dz] of rim){
      const at=distance=>ground(x+dx*distance,z+dz*distance);
      const tip=at(radius);
      if(!Number.isFinite(tip) || floor-tip<=maxStep)continue;
      let lo=0,hi=radius;
      for(let i=0;i<9;i++){
        const middle=(lo+hi)/2;
        if(floor-at(middle)>maxStep)hi=middle;else lo=middle;
      }
      worst=Math.max(worst,radius-lo);
    }
    return worst;
  }
  function obstruction(fromX,fromZ,toX,toZ){
    let previous=ground(fromX,fromZ);
    const length=Math.hypot(toX-fromX,toZ-fromZ);
    let priorExposure;
    const steps=Math.max(1,Math.ceil(length/.10));
    for(let i=1;i<=steps;i++){
      const x=fromX+(toX-fromX)*i/steps,z=fromZ+(toZ-fromZ)*i/steps;
      if(x-radius<limits[0] || x+radius>limits[1] || z-radius<limits[2] || z+radius>limits[3])return 'boundary';
      const floor=ground(x,z);
      if(!Number.isFinite(floor)||Math.abs(floor-previous)>maxStep)return 'ledge';
      const overhang=exposure(x,z,floor);
      if(overhang>0 && overhang>(priorExposure??exposure(fromX,fromZ,ground(fromX,fromZ))))return 'ledge';
      priorExposure=overhang;
      for(const part of blocks){
        if(!covers(part,x,z,radius))continue;
        const ceiling=top(part,z,x);
        if(part.solid){
          if(part.base<floor+bodyHeight && ceiling>floor+.001)return 'wall';
        }else if(Math.abs(part.rise||0)>maxGrade*part.depth && covers(part,x,z) && ceiling>=floor){
          return 'slope';
        }else if(ceiling>floor+maxStep && !covers(part,x,z))return 'ledge';
      }
      previous=floor;
    }
    return '';
  }
  return {ground,top,obstruction,eyeHeight,limits,spaceAt};
}

export function campusObstruction(fromX,fromZ,toX,toZ,blocks){
  return walkTerrain(blocks).obstruction(fromX,fromZ,toX,toZ);
}
