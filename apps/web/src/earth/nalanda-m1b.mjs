import {renderM1bDimensions} from './nalanda-m1b-dimensions.mjs';
import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk,visitorRadiusAtScale} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m1bPath=campusPath+'/m1b';
const sample={area:'m1b',script:m1bPath+'/walk.js',directNotes:true,shelter:true,stops:[
  {id:'north-gate',name:['M1B 北门','M1B north gate'],bounds:[-1.2,1.2,5.2,12.5],note:['从北侧向南入门，前方院落的长轴为南北向。','Enter from the north facing south, along the long axis of the court.']},
  {id:'court',name:['M1B 长方形院心','M1B oblong court'],bounds:[-2.48,2.48,-4.3,4.3],note:['院心露天，南北 26 英尺、东西 15 英尺。','The open court measures 26 feet north–south by 15 feet east–west.']},
  {id:'west-gallery',name:['M1B 西廊','M1B west gallery'],bounds:[2.55,4.1,-4.32,4.32],note:['面朝南时，右侧是西廊。沿廊向南转至南侧。','Facing south, turn right into the west gallery and follow it to the south side.']},
  {id:'south-gallery',name:['M1B 南廊与圣所方位','M1B south gallery and sanctuary direction'],bounds:[-4.14,4.14,-6.1,-4.35],note:['圣所在院南，正对北门。沿原路回到北门。','The sanctuary stood south of the court opposite the north gate. The ASI guide describes small cells on all four sides of 1A and 1B, with doors facing the paved verandahs. Retrace the route to the entrance.']},
  {id:'north-gallery',name:['M1B 北廊','M1B north verandah'],bounds:[-1.1,3.7,4.34,5.9],note:['从院心向北入廊，面向独立的示例房门。院落北门在旁，两个开口分别通向院外和室内。','Cross from the court into the north verandah. The separate sample doorway opens into a cell. The central gateway alongside it leads outside the monastery.']},
  {id:'north-sill',name:['M1B 北排房门槛','M1B north-row cell sill'],bounds:[1.65,2.95,5.9,6.37],note:['向北越过内向房门。原报告没有给该房编号、实测门位或门槛高度。','Pass north through the inward-facing cell door. Its individual number, surveyed position and sill height are unknown.']},
  {id:'north-cell',name:['M1B 北排示例僧房','M1B example northern cell'],bounds:[1.15,3.45,6.37,8.55],note:['房门向南朝廊，根据文献所述的北排类型制作。转身经同一门返回北廊与院心，再从中央北门退出。','The doorway opens south towards the verandah, illustrating the recorded northern row. Return through the same sill to the verandah and court, then leave by the central north gateway.']}
]};
const brick=[.57,.34,.25],floor=[.73,.54,.40],wood=[.47,.33,.21];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
const feetPerUnit=3;
const halfEW=15/feetPerUnit/2,halfNS=26/feetPerUnit/2,gallery=1.8;
const outerX=halfEW+gallery,outerZ=halfNS+gallery;
// The public walk depicts a level approach rather than either excavated stair phase.
const courtLevel=.16,approachEnd=12.5;
export const m1bBlocks=[
  {...box(0,2,13,22,.025,[.61,.63,.50],-.03,false),visitorRadius:visitorRadiusAtScale(feetPerUnit),limits:[-6.1,6.1,-8.5,12.5]},
  box(0,0,2*outerX,2*outerZ,courtLevel,floor,0,false),
  box(0,(outerZ+approachEnd)/2,2.1,approachEnd-outerZ,courtLevel,floor,0,false),
  box(0,-outerZ,2*outerX,.24,1.65,brick),
  {...box(2.3,outerZ,1.3,.48,.16,floor,0,false),space:'threshold'},
  // The north wall has two distinct openings: central gateway and interpreted cell door.
  box(-(outerX+1)/2,outerZ,outerX-1,.24,1.65,brick),
  box(1.325,outerZ,.65,.24,1.65,brick),
  box((2.95+outerX)/2,outerZ,outerX-2.95,.24,1.65,brick),
  ...[-1,1].flatMap(sign=>[
    box(sign*outerX,0,.24,2*outerZ,1.65,brick),
    {...box(sign*(halfEW+gallery/2),0,gallery,2*halfNS,.18,wood,2.45),space:'gallery'},
    {...box(0,sign*(halfNS+gallery/2),2*outerX,gallery,.18,wood,2.45),space:'gallery'},
    ...[-3.6,0,3.6].map(z=>box(sign*halfEW,z,.20,.20,2.45,wood,.16)),
    ...[-1.8,1.8].map(x=>box(x,sign*halfNS,.20,.20,2.45,wood,.16))
  ]),
  box(2.3,outerZ+1.31,2.5,2.62,.16,floor,0,false),
  ...[1.14,3.55].map(x=>box(x,outerZ+1.29,.18,2.58,2.3,brick,.16)),
  box(2.3,outerZ+2.57,2.68,.18,2.3,brick,.16),
  {...box(2.3,outerZ+1.44,2.68,2.42,.18,wood,2.46),space:'cell'},
  box(0,-outerZ+.25,1.15,.33,.42,brick,.16)
];
export const m1bClient=()=>walkClientSource(m1bBlocks,sample.stops,visitNavigation);
export const renderM1B=url=>renderMonasteryWalk(url,{id:'M1B',path:m1bPath,sample,measurementNotes:renderM1bDimensions,
  title:['M1B · 北门、环廊与北排僧房','M1B · north gate, verandahs and northern cell'],
  intro:['从北门向南穿过长方形小院，转到西廊，再沿南廊辨认圣所方位。也可从院心向北入廊，探访一间面廊示例僧房。','Enter from the north, cross the small oblong court and follow the west gallery to the sanctuary side. From the court you can also visit a north-row cell facing its verandah.'],
  facts:['1922–23 年发掘报告记载，M1B 位于大塔与 M1A 之间，早于相邻的 M1A。院心南北 26 英尺、东西 15 英尺，环廊矮墙留有柱础。北门与南侧圣所相对。ASI 指南的 1A、1B 专节记载四面均有小僧房，各房门面向铺有地面的回廊。','The 1922–23 excavation report places M1B between Stupa 3 and M1A and records that M1B preceded its neighbour. The open court measured 26 feet north–south and 15 feet east–west. Column bases survived on the surrounding verandah parapet. The north entrance faced the southern sanctuary.'],
  scope:['院心按每模型单位 3 英尺换算，0.28 米访客半径在此平面折合约 0.3062 模型单位。北排示例房的位置、门宽、屋面、柱距与廊宽均为示意，具体房号及其分期待核。北门下方有早期层位，晚期外阶曾抬高入院，此步道采用简化平地通行。','The court uses three feet per scene unit. At this horizontal scale a visitor radius of 0.28 metres is about 0.3062 scene units. The northern cell position, door and gallery widths, roof and column spacing are interpreted. The individual cell number and its phase remain unknown. An earlier level lay below the north entrance and a later stair rose from outside. The walk simplifies the approach to level access.'],
  sources:[['https://ignca.gov.in/Asi_data/14484.pdf','ASI《那烂陀指南》· 1A、1B 专节，第 4–5 页','ASI guide to Nālandā · Monastery Sites 1A and 1B, pp. 4–5'],['https://indike.org/pramana/inp.archaeology.asi-ar.1922-23.c4.s5.t1','印度考古调查局 1922–23 年报，第 17 段 · M1B 门、庭院和环廊','ASI Annual Report 1922–23, paragraph 17 · M1B gate, court and verandah'],['https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg','CA&A 标注总平面 · M1B','CA&A labelled site plan · M1B']]
});
