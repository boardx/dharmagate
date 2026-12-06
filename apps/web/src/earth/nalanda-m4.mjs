import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m4Path=campusPath+'/m4';
const sample={area:'m4',shelter:true,script:m4Path+'/walk.js',directNotes:true,stops:[
  {id:'west-approach',name:['M4 西门外','Outside the M4 west gate'],bounds:[-5.8,5.8,6.2,13],
   note:['面向东，经过西墙中央门洞。后期曾在门外筑阶，本步道从示意门槛层开始。','Face east towards the opening in the middle of the west wall. A later exterior stair is recorded. This walk starts at an interpreted threshold level.']},
  {id:'west-verandah',name:['M4 西廊','M4 west verandah'],bounds:[-5.8,5.8,3.8,6.2],
   note:['穿门后进入廊下，由中央通行带来到天井。','After the doorway, cross the covered west verandah towards the open court.']},
  {id:'court',name:['M4 露天方院','M4 open court'],bounds:[-3.8,3.8,-3.8,3.8],
   note:['四周柱廊围合院心，东侧主龛与西门相对。继续向东走至廊下。','The verandahs enclose the court. The east shrine faced the west entrance. Continue east to the covered gallery.']},
  {id:'east-verandah',name:['M4 东侧柱廊','M4 east verandah'],bounds:[-5.8,5.8,-5.9,-3.8],
   note:['沿东廊向北观察廊线。发掘记录区分了不同层位的东廊；原路向西可出院。','Follow the east verandah north. Excavators distinguished earlier and later verandah floors. Retrace the route to the west entrance.']},
  {id:'north-verandah',name:['M4 北廊 · Devapāla 层','M4 north verandah · Devapāla level'],bounds:[-6.2,-3.8,-3.75,3.75],
   note:['1927–28 年报图版 VIII(c) 记录发掘至 Devapāla 层的北廊。面对西门入院的前进方向，此廊在左；房门在廊外侧。','Plate VIII(c) shows the north verandah excavated to the Devapāla level. As you enter facing east, this gallery lies to your left. The rooms open along its outer side.']},
  {id:'north-cell',name:['M4 北排僧房 · 门内','M4 north-row cell · interior'],bounds:[-9.4,-6.2,-1.1,3.3],
   note:['图版 VIII(d) 记录北廊房墙与门的修整。年报记载加设混凝土过梁托住门头。此处示范同门进出；房号、精确位置和门高均未定。','Plate VIII(d) documents repairs to the north-gallery cell walls and doorways. The report records concrete lintels inserted above door heads. Return through the same opening. The room number, exact position and original door height are undetermined.']}
]};
const brick=[.61,.36,.26],paving=[.7,.48,.32],wood=[.47,.34,.22],stone=[.55,.54,.47];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
// One interpreted floor datum for navigation. No measured outline or elevations are implied.
export const m4Blocks=[
  {...box(-1.6,3.5,18.2,21,.04,[.57,.62,.46],-.05,false),visitorRadius:.28,limits:[-9.8,7.2,-6.9,13.2]},
  box(0,3.55,11.8,19.1,.12,paving,0,false),
  box(0,-6,12.3,.32,1.7,brick,.12),
  // An opening in the north wall connects the gallery to one unnumbered sample cell.
  box(6,0,.32,12,1.7,brick,.12),
  box(-6,-2.95,.32,6.1,1.7,brick,.12),box(-6,3.9,.32,4.2,1.7,brick,.12),
  box(-6,.95,.32,1.7,.24,stone,2.02),
  box(-7.62,1.1,3.3,4.55,.12,paving,0,false),box(-9.32,1.1,.34,4.55,1.7,brick,.12),
  box(-7.65,-1.07,3.65,.3,1.7,brick,.12),box(-7.65,3.27,3.65,.3,1.7,brick,.12),
  {...box(-7.65,1.1,3.7,4.65,.17,wood,2.42),space:'cell'},
  ...[-1,1].flatMap(sign=>[
    box(sign*3.55,6,4.9,.32,1.7,brick,.12),
    {...box(0,sign*4.9,11.9,2.2,.18,wood,2.52),space:'gallery'},
    {...box(sign*4.9,0,2.2,7.6,.18,wood,2.52),space:'gallery'},
    ...[-3,0,3].map(z=>box(sign*3.85,z,.22,.22,2.4,stone,.12)),
    ...[-2.6,2.6].map(x=>box(x,sign*3.85,.22,.22,2.4,stone,.12))
  ]),
  box(0,6,2.2,.32,.2,wood,2.52),
  box(0,-5.65,1.3,.32,.38,stone,.12)
];
export const m4Client=()=>walkClientSource(m4Blocks,sample.stops,visitNavigation);
const details={id:'M4',path:m4Path,sample,
 title:['四号僧院 · 西门与东廊','Monastery 4 · west entrance and east verandah'],
 intro:['从中央西门入院，穿过天井抵达东廊，或由院心向北，经北廊穿门进入一间北排僧房，再原路退出。','Enter through the central west doorway, cross the court to the east gallery, or turn north from the court and enter a cell through the north verandah. Return through the same doorway.'],
 facts:['ASI 在 M1 紧北发掘出 M4 的矩形外墙。中央西门与东侧主龛相对，方院四周为柱廊。发掘者在西门与廊下保留不同层位的遗迹，南北两半的展示高度有别。','M4 lies immediately north of M1. Excavation revealed its rectangular perimeter, west gateway opposite the east shrine, and a quadrangular court ringed by verandahs. The excavators exposed different periods at the entrance and galleries, with different levels visible across the site.'],
 scope:['门廊与天井的方位依据发掘记录。步道采用一个示意铺面以便连续通行。门宽 2.2、访客半径 0.28 均为本地模型单位。北廊示例房取 Devapāla 层关系；行走铺面衔接仅为示意。外墙角点、真实门宽、廊高、柱距、古代铺面高差及其精确地理配准仍待测绘。','The arrangement follows excavation records. The walk uses one interpreted floor level. The model doorway is 2.2 units wide and the visitor radius is 0.28 units. The north cell illustrates the Devapāla-level relationship. The continuous walking floor is interpretive. Surveyed corners, doorway width, gallery height, bay spacing, historic floor levels and precise georeferencing remain unresolved.'],
 sources:[
  ['https://ignca.gov.in/Asi_data/21768.pdf','ASI 1927–28 年报 · M4 北廊与僧房门，图版 VIII(c,d)','ASI annual report 1927–28 · M4 north verandah and doorways, plates VIII(c,d)'],
  ['https://ignca.gov.in/Asi_data/21765.pdf','ASI 1926–27 年报 · 第 133 页，北廊与相邻僧房','ASI annual report 1926–27 · p. 133, north verandah and contiguous cells'],
  ['https://indike.org/pramana/inp.archaeology.asi-ar.1922-23.c4.s5.t1','ASI 1922–23 年报 · 第 20–23 段','ASI Annual Report 1922–23 · paragraphs 20–23'],
  ['https://ignca.gov.in/Asi_data/21769.pdf','ASI 1928–29 年报 · M4 分层发掘与展示','ASI Annual Report 1928–29 · M4 excavation and display levels'],
  ['https://ignca.gov.in/Asi_data/14484.pdf','ASI 那烂陀指南 · 第 9–10 页','ASI guide to Nālandā · pp. 9–10']
 ]};
export const renderM4=url=>renderMonasteryWalk(url,details);
