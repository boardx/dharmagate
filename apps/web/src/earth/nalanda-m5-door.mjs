import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m5DoorPath=campusPath+'/m5-cells/early-door';
export const m5ExamplePath=m5DoorPath+'/north-example';
const sample={area:'m5-early-door',script:m5DoorPath+'/walk.js',shelter:true,directNotes:true,stops:[
  {id:'m4-side',bounds:[-3.7,3.7,5.65,13.2],name:['M4 东墙门前','M4 side of the east wall'],
   note:['向东穿过门槛，进入早期 M5 的南廊。此处从 M4 一侧起步。','Start on the M4 side and pass east through the threshold into the early M5 south verandah.']},
  {id:'threshold',bounds:[-1,1,4.55,5.65],name:['M4 东墙门槛','M4 east-wall threshold'],
   note:['门洞连接两院。模型中左右门沿有碰撞，中央留有通道。','This opening linked the two monasteries. Walk between the two solid jambs.']},
  {id:'south-verandah',bounds:[-1.6,1.65,-6.5,4.55],name:['M5 南廊','M5 south verandah'],
   note:['由门向东，沿廊下通行。面向东时，院心在左侧。沿原路向西可返回 M4。','Follow the covered verandah east. The court is on your left when facing east. Retrace the route west to return to M4.']},
  {id:'court-edge',bounds:[-3.7,-1.6,-6.5,4.55],name:['M5 天井南缘','Southern edge of the M5 court'],
   note:['廊前为院心。此处标出露天与廊盖的相对位置。','The open court lies in front of the gallery. This stop marks the relative positions of the court and cover.']},
  {id:'open-court',bounds:[-6.35,-3.7,-6.4,4.5],name:['M5 最早期天井','M5 earliest open court'],
   note:['早期内院西面为 M4 东立面，其余三面有廊。步道采用局部示意尺度。','The east frontage of M4 formed the western side of this courtyard. Verandahs lined the other three sides. The walk uses interpretive local dimensions.']},
  {id:'north-verandah',bounds:[-8.6,-6.35,-6.4,4.5],name:['M5 北廊 · 观察北排四室','M5 north verandah · four northern cells'],
   note:['最早期北排四室与东侧前排七室分属两边。各室通邻室或通廊，具体哪间从北廊开门未明。四个房间示意轮廓止于观测，不设推测的门洞。','At the earliest level the four northern cells formed a different row from the seven eastern front cells. Cells opened to a neighbour or a verandah. Individual northern openings remain unidentified. View the four room outlines from this gallery.']}
]};
const masonry=[.58,.32,.23],slab=[.72,.50,.36],timber=[.46,.32,.20],stone=[.55,.52,.46];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
// Facing east decreases z. Negative x is north (toward the courtyard).
// Only the relation M4 east wall -> M5 south verandah is surveyed in the cited description.
export const m5DoorBlocks=[
  {...box(-4,3.4,16,20,.12,slab,0,false),visitorRadius:.28,limits:[-8.6,4,-6.6,13.4]},
  {...box(-7.48,-.95,2.27,10.9,.18,timber,2.42),space:'gallery'},
  ...[-5,-2,1,4].map(z=>box(-6.44,z,.23,.23,2.3,stone,.12)),
  // Cutaway outlines only: the report does not locate any particular north-row doorway.
  ...Array.from({length:4},(_,i)=>box(-10.1,-4.85+i*2.6,2.8,2.48,.12,masonry,.12,false)),
  ...Array.from({length:5},(_,i)=>box(-10.1,-6.15+i*2.6,2.8,.13,.68,masonry,.12)),
  box(-11.5,-.95,.13,10.55,.68,masonry,.12),
  box(-6.32,5.1,4.78,.36,1.85,masonry,.12),
  ...[-1,1].map(sign=>box(sign*2.45,5.1,3.1,.36,1.85,masonry,.12)),
  {...box(0,5.1,1.8,.8,.2,timber,2.42),space:'gateway'},
  {...box(0,-.75,3.2,10.9,.18,timber,2.42),space:'gallery'},
  box(1.7,-.7,.25,11.25,1.7,masonry,.12),
  ...[-5,-2,1,4].map(z=>box(-1.48,z,.23,.23,2.3,stone,.12))
];
export const m5DoorClient=()=>walkClientSource(m5DoorBlocks,sample.stops,visitNavigation);
const details={id:'M5',path:m5DoorPath,sample,
 relatedWalk:{path:m5ExamplePath,label:['进入类型推演：从北廊走入一间示例僧房','Enter a layout hypothesis: walk from the north verandah into a sample cell']},
 title:['M4 东墙门至 M5 南廊','M4 east-wall doorway to the M5 south verandah'],
 intro:['由 M4 一侧向东过门，沿 M5 南廊穿过天井，到北廊观察北排四室，再从原门返回。','Pass east from M4 into the south verandah of M5. Cross the open court to the north verandah, view the four northern cells and return through the same original doorway.'],
 facts:['ASI 年报在 M5 最早期遗构中记载了从 M4 东外墙门进入南廊的通路。此期院心的南、东、北三面有廊。北排四室以平面轮廓提示位置，房门分配未定。另见于 1929–30 年报的 M5 东墙开口由近代发掘者为道路开凿，两处门属于不同墙体与时期。','The earliest M5 remains included a doorway through the east external wall of M4 into the south verandah. Verandahs enclosed the court on the south, east and north. Four schematic room outlines mark the northern row; the individual doorway assignments are unresolved. A separate opening cut by excavators for the approach road in 1929–30 was in the east wall of M5.'],
 scope:['步道在局部示意平面内使用同一铺面。门宽 1.8、访客半径 0.28 均为模型单位。现场门宽、门槛高差、柱距、屋盖尺度和地理角点尚待实测。','A single interpreted paving level serves this local walk. Door width is 1.8 and visitor radius 0.28 in model units. Measured door width, sill levels, column spacing, roof dimensions and georeferenced corners are unavailable.'],
 sources:[['https://ignca.gov.in/Asi_data/21762.pdf','ASI 发掘年报 · 印刷页 105，五号院最早期','ASI excavation report · printed p. 105, earliest M5'],
 ['https://ir.nbu.ac.in/bitstreams/c173363c-2f0f-4fef-aaf9-baeff0e46af2/download','ASI 1929–30 年报 · 印刷页 137，近代东侧通路','ASI Annual Report 1929–30 · printed p. 137, modern approach road']]};
export const renderM5Door=url=>renderMonasteryWalk(url,details);

// This separate, opt-in layout illustrates just one of Page's two access patterns.
// The four outlines and the limits of the evidence remain available in the observation walk.
const exampleStops=sample.stops.map(stop=>stop.id==='north-verandah'?{...stop,
  name:['M5 北廊 · 类型推演','M5 north verandah · layout hypothesis'],
  note:['向北经示意门洞入室。所选的是报告所述通廊型。具体哪一室采用此门位仍未确定。','Go north through the illustrative doorway. This walk selects the gallery-entry pattern described in the report. A door at this particular room and position has not been established.']}:stop);
exampleStops.push({id:'north-cell-example',bounds:[-11.2,-8.72,-.87,1.60],
  name:['M5 北排示例僧房 · 类型推演','M5 north-row sample cell · layout hypothesis'],
  note:['从同一门洞向南返回北廊，再过院心返回 M4。年报也记载可通向相邻房间；无法给眼前的示例房分配考古编号或确定真实门位。','Return south through the same opening to the north gallery, then cross the court to M4. The report also records connections between adjacent rooms. No excavated room number or actual door position can be assigned to this example.']});
const exampleSample={...sample,area:'m5-north-example',script:m5ExamplePath+'/walk.js',stops:exampleStops};
export const m5ExampleBlocks=[
  {...m5DoorBlocks[0],limits:[-11.20,4,-6.6,13.4]},...m5DoorBlocks.slice(1),
  box(-8.7,-3.30,.22,5.70,1.70,masonry,.12),box(-8.7,2.70,.22,3.10,1.70,masonry,.12),
  box(-8.7,.35,.36,1.60,.19,timber,2.24),
  {...box(-10.1,.35,2.85,2.6,.16,timber,2.43),space:'cell'},
  box(-10.1,-.95,2.8,.13,1.70,masonry,.12),box(-10.1,1.65,2.8,.13,1.70,masonry,.12),
  box(-11.5,.35,.13,2.6,1.70,masonry,.12)
];
export const m5ExampleClient=()=>walkClientSource(m5ExampleBlocks,exampleStops,visitNavigation);
export const renderM5Example=url=>renderMonasteryWalk(url,{...details,path:m5ExamplePath,sample:exampleSample,
  title:['M5 北廊与僧房 · 类型推演','M5 north gallery and cell · layout hypothesis'],
  intro:['从 M4 门进入 M5 南廊，向北穿过天井，在北廊走进一间示例房，再经同一门返回。田野报告记录通邻室或通廊两种关系；本路线演示通廊型。','Enter the south gallery from M4, cross the courtyard and enter a sample cell from the north gallery. Return through its doorway. The field report records entry from an adjoining cell or a verandah; this walk illustrates the verandah-entry pattern.'],
  scope:['四间北房为报告记载。此处选择的一间、门位、宽度、净高及陈设范围均为通行示意，未测定原门。可随时返回只有四室轮廓的观测步道。','Four northern rooms are documented. The selected room, opening position, clearance, height and enclosure are authored for walking. The original doorway has not been located. Return to the observation walk to see the four outlines alone.'],
  relatedWalk:{path:m5DoorPath,label:['返回北排四室观测步道','Return to the northern-row observation walk']}
});
