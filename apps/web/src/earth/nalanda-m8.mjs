import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m8Path=campusPath+'/m8';
const sample={area:'m8',shelter:true,script:m8Path+'/walk.js',directNotes:true,stops:[
  {id:'front-porch',name:['M8 西侧前门廊','M8 west front porch'],bounds:[-1.65,1.65,8.3,13.5],note:['从西侧两片突出门翼之间向东进入。','Walk east between the projecting entrance wings.']},
  {id:'rear-porch',name:['M8 后门廊','M8 rear porch'],bounds:[-2,2,4.5,8.3],note:['前门廊之后是后门廊，沿同一轴线可望见院心及对面的龛位。','Behind the front porch the rear porch opens towards the court and the shrine opposite.']},
  {id:'courtyard',name:['M8 庭院','M8 courtyard'],bounds:[-4.8,4.8,-4.5,4.5],note:['井在院内靠入门一侧，图示位于门轴以北。','The plan places a well on the entrance side of the court, north of the doorway axis.']},
  {id:'south-verandah',name:['M8 南侧环廊','M8 south verandah'],bounds:[4.8,7,-6,6],note:['柱基围绕院心，通道介于院心与外围僧房之间。','Pillar bases mark the edge of the court. The verandah runs between the courtyard and the surrounding cells.']},
  {id:'north-verandah',name:['M8 北廊','M8 north verandah'],bounds:[-7.45,-4.8,-2.2,2.2],note:['面向西门入院的前进方向，北侧在左。沿北廊可从靠院的一侧进入房间。','Facing east from the entrance, north lies on your left. The north gallery gives access to the courtyard-facing side of the cells.']},
  {id:'north-cell',name:['M8 北排示例僧房','M8 north-row sample cell'],bounds:[-10.5,-7.45,-.8,3.2],note:['图 9 左侧为北排僧房，向内廊开门。此处选一间表现从廊入室的关系；门宽、房深、屋面为步行示意。原路经同一门回院。','The north row lies on the left of fig. 9, with doors opening onto the inner verandah. This sample illustrates that approach. Door width, room depth and roof are interpretive. Return through the same doorway.']}
]};
const brick=[.59,.33,.24],stone=[.61,.56,.47],clay=[.74,.49,.34],wood=[.49,.35,.24];
const block=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
// -z points east and -x north. The plan fixes adjacency; dimensions are authored for walking.
const cellRoofHeight=2.42;
export const m8Blocks=[
  {...block(-1.6,.8,22.2,28,.05,[.60,.63,.49],-.06,false),visitorRadius:.28,limits:[-10.95,8.2,-8.8,13.5]},
  block(0,0,14.4,15,.1,clay,0,false),
  block(0,9,3.2,6,.1,stone,0,false),
  block(0,-7.5,14.4,.45,1.85,brick),
  block(0,-6.95,1.8,.7,.65,stone),
  // The north row opens south onto the verandah. One unnumbered sample is navigable.
  block(7.15,0,.45,15,1.85,brick),
  block(-7.15,-3.65,.45,7.7,cellRoofHeight,brick),block(-7.15,4.65,.45,5.7,cellRoofHeight,brick),
  {...block(-7.15,1,.45,1.6,cellRoofHeight-2.12,brick,2.12),space:'threshold'},
  block(-8.92,1.1,3.55,4.4,.1,clay,0,false),block(-10.65,1.1,.38,4.4,cellRoofHeight,brick),
  block(-8.92,-.98,3.7,.32,cellRoofHeight,brick),block(-8.92,3.18,3.7,.32,cellRoofHeight,brick),
  {...block(-8.92,1.1,3.9,4.5,.15,wood,cellRoofHeight),space:'cell'},
  {...block(0,9.1,4,4,.2,wood,2.5),space:'gateway'},
  {...block(0,6,4,2.5,.2,wood,2.5),space:'gateway'},
  ...[-1,1].flatMap(sign=>[
    block(sign*4.45,7.45,5.7,.45,1.85,brick),
    block(sign*1.82,9.35,.44,3.9,2.1,brick),block(sign*2.0,11.05,.8,.85,2.2,brick),
    block(sign*1.82,6.2,.44,2.2,1.95,brick),
    {...block(sign*6,0,2.1,14.4,.18,wood,2.5),space:'gallery'},
    {...block(0,sign*6.15,9.9,2.1,.18,wood,2.5),space:'gallery'},
    ...[-4.8,-2.4,0,2.4,4.8].map(z=>block(sign*4.9,z,.22,.22,2.5,stone)),
    ...[-2.5,2.5].map(x=>block(x,sign*5,.22,.22,2.5,stone))
  ]),
  // A low hollow curb marks the recorded well, without implying a measured depth.
  ...Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return block(-2.8+.52*Math.cos(a),2.7+.52*Math.sin(a),.25,.25,.52,stone);})
];
export const m8Client=()=>walkClientSource(m8Blocks,sample.stops,visitNavigation);
export const renderM8=url=>renderMonasteryWalk(url,{id:'M8',path:m8Path,sample,
  title:['八号僧院 · 双门廊与院落','Monastery 8 · entrance porches and courtyard'],
  intro:['穿过西侧前、后门廊进入露天庭院，向右走入南廊，或从院中向左经过北廊，穿门进入北排示例僧房。','Pass through the two west entrance porches, cross the open court and turn right for the south verandah or left to reach a north-row cell through the north gallery.'],
  facts:['《Buddhist Monuments》第 38 页图 9 按 M. H. Kuraishi 的八号僧院平面绘制。前后门廊同轴，院心与外围僧房之间有环廊，井位于院内，东侧中部为龛。','Figure 9 on p. 38 of Buddhist Monuments follows M. H. Kuraishi’s plan of Monastery 8. It shows two aligned porches, a verandah between court and cells, a well in the court and a central shrine on the east side.'],
  scope:['路线采用图上的相对位置。门宽、间距、屋面、材料色及上部高度为步行示意，北侧示例房未赋考古房号，施工分期待考。','The walk uses relative positions from the plan. Clearances, spacing, roof forms, colours and heights are interpretive. The sample north cell has no assigned archaeological room number. Building phases remain unmodelled.'],
  sources:[['https://ignca.gov.in/Asi_data/50352.pdf','八号僧院平面 · 第 38 页图 9','Monastery 8 plan · p. 38, fig. 9']]
});
