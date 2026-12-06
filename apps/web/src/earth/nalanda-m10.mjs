import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk,visitorRadiusAtScale} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m10Path=campusPath+'/m10';
const sample={area:'m10',shelter:true,script:m10Path+'/walk.js',directNotes:true,stops:[
  {id:'west-gate',name:['M10 中央西门','M10 central west gate'],bounds:[-1.6,1.6,8,13],note:['面向东从中央石门入院，远端与门相对的是东侧主龛的示意位置。','Face east and pass through the central stone doorway. The shrine marker stands opposite it.']},
  {id:'open-court',name:['M10 砖铺庭院','M10 paved court'],bounds:[-4.2,4.6,-5,5],note:['院心露天，铺面向东北角降低。坡度取示意值。','The brick court is open to the sky and falls towards its northeast corner. The gradient is interpretive.']},
  {id:'south-gallery',name:['M10 南侧柱廊','M10 south colonnade'],bounds:[4.6,6.95,-6.7,6.7],note:['由庭院向南进入柱廊，再沿廊向东转到东侧柱廊。考古调查局记录了这两侧廊面的修缮。通廊取同一示意标高，露天砖院保留向东北的排水坡。','Enter the south colonnade from the court and follow it towards the east gallery. ASI records repairs to both verandah floors. They share a modelled walking level, distinct from the northeast fall of the open brick court.']},
  {id:'east-gallery',name:['M10 东廊与主龛','M10 east gallery and shrine'],bounds:[-6.95,6.95,-8.35,-6.7],note:['东侧中央的低台标记主龛位置。向西回望可辨中央入口。','A low marker identifies the shrine at the middle of the eastern side. Look west to locate the entrance.']},
  {id:'north-gallery',name:['M10 北廊','M10 north gallery'],bounds:[-5.58,-4.21,-5.8,5.8],note:['由院心步入北廊，从两根廊柱之间走向朝庭院开的示例房门。','Enter the north gallery from the court and approach the example cell doorway between the columns.']},
  {id:'north-sill',name:['M10 北排示例门槛','M10 example north-row threshold'],bounds:[-5.98,-5.6,.75,1.95],note:['跨过门槛，观察略抬高的房内铺地。门宽与高差均为数字步行示意。','Cross the sill to the raised floor. The opening width and rise are interpreted for the digital walk.']},
  {id:'north-cell',name:['M10 北排示例僧房','M10 example north-row cell'],bounds:[-6.92,-5.99,.18,2.52],note:['北排部分僧房曾在较高处重铺地面。此间是示例，未指认为某个已编号房间或分期。沿同一门槛出房，经北廊走回露天天井。','Some north-row cells were refloored at a higher level. This example has no assigned excavated room number or phase. Retrace the doorway under the gallery roof to reach the open court.']}
]};
const feetPerUnit=12;
const width=173.75/feetPerUnit,depth=209.75/feetPerUnit,hx=width/2,hz=depth/2;
const brick=[.60,.34,.24],floor=[.72,.48,.34],stone=[.57,.57,.50],wood=[.48,.33,.21];
const box=(x,z,w,d,height,color,base=0,solid=true)=>({x,z,width:w,depth:d,height,color,base,solid});
const wall=.32,aperture=2.6,side=(width-aperture)/2;
const northStrip={x:-4.98,width:1.54},southStrip={x:hx-1.14,width:1.94};
const northEdge=northStrip.x+northStrip.width/2,southEdge=southStrip.x-southStrip.width/2;
function sideGallery(sign){
  const strip=sign<0?northStrip:southStrip;
  return galleryStrip(strip.x,0,strip.width,depth-.64);
}
// The excavation describes the fall of the open court. Distinguish its surface
// from the continuous gallery walk. No measured gallery elevation is available.
function galleryStrip(x,z,w,d){
  return [
    {...box(x,z,w,d,.18,stone,0,false),part:'m10-verandah-paving'},
    {...box(x,z,w,d,.17,wood,2.42),space:'gallery'}
  ];
}
// -z is east, -x is north. Only the outer rectangle uses the measured 12 feet / unit scale.
export const m10Blocks=[
  {...box(0,1.5,19,25,.035,[.59,.62,.48],-.05,false),visitorRadius:visitorRadiusAtScale(feetPerUnit),limits:[-9.1,9.1,-10.6,13.4]},
  box(0,10.6,3.2,4.6,.08,stone,0,false),
  {...box(0,0,width,depth,.18,floor,0,false),rise:-.065,leftRise:-.065},
  box(0,-hz+wall/2,width,wall,1.72,brick),
  // The northern example stays inside the measured perimeter. Its floor,
  // threshold and roof occupy the same coordinates used by the walk and shelter labels.
  {...box(-5.79,1.35,.4,1.24,.08,stone,.12,false),space:'threshold'},
  {...box(-6.36,1.35,1.28,2.6,.24,brick,0,false),part:'m10-example-floor'},
  {...box(-6.38,1.35,1.42,2.82,.2,wood,2.38),space:'cell'},
  // Close the room above the low perimeter wall, up to the interpreted soffit.
  // The rest of the outer wall retains its original height.
  box(-hx+wall/2,1.35,wall,2.88,2.38-1.72,brick,1.72),
  ...[.01,2.69].map(z=>box(-6.36,z,1.40,.20,2.38,brick)),
  ...[.34,2.36].map(z=>box(-5.78,z,.22,.78,2.38,brick)),
  box(-5.78,1.35,.26,1.32,.25,brick,2.13),
  {...box(0,hz-.18,aperture+.64,.5,.24,stone,2.45),space:'gateway'},
  ...[-1,1].flatMap(sign=>[
    box(sign*(aperture+side)/2,hz-wall/2,side,wall,1.72,brick),
    box(sign*(hx-wall/2),0,wall,depth,1.72,brick),
    box(sign*(aperture/2+.16),hz-.18,.32,.5,2.45,stone),
    ...sideGallery(sign),
    ...galleryStrip((northEdge+southEdge)/2,sign*(hz-1.22),southEdge-northEdge,2.1),
    ...[-5,-2.5,0,2.5,5].map(z=>box(sign<0?-4.32:hx-2,z,.21,.21,2.42,stone)),
    ...[-4.95,-2.5,2.5,4.95].map(x=>box(x,sign*(hz-2.12),.21,.21,2.42,stone))
  ]),
  box(0,-hz+.72,1.9,.75,.55,stone,.12),
  ...[[1.95,10.6],[-1.4,.12],[6.2,4],[3.55,-8.14]].map(([x,z])=>box(x,z,.14,.14,.8,[.83,.67,.32],.14))
];
export const m10Client=()=>walkClientSource(m10Blocks,sample.stops,visitNavigation);
const details={id:'M10',path:m10Path,sample,
  title:['十号僧院 · 中央西门与柱廊','Monastery 10 · central west gate and colonnade'],
  intro:['十号僧院在 M9 以北。从西门向东穿入院心，右转进南廊，再沿东廊找到与西门相对的主龛位置。由院心向北，也可走入北廊后方的示例僧房并原路返回。','M10 stands north of M9. Enter from the west, cross the open court, turn right into the south gallery and follow the east gallery to the shrine opposite the gate. From the court you can also enter the north-row example cell through its gallery and retrace the doorway.'],
  facts:['1933–34 年考古记录给出 M10 东西 209 英尺 9 英寸、南北 173 英尺 9 英寸。西排中央石门留有石门楣残件。砖铺庭院向东北角排水，四周有柱廊，东侧中央设龛。1964–65 年修缮记录明确指出东、南两侧廊面。','The 1933–34 excavation records M10 at 209 ft 9 in east–west by 173 ft 9 in north–south. Fragments of stone lintels remained at the central west entrance. The brick court drained northeast and had a surrounding colonnade and a central shrine to the east. The 1964–65 conservation record identifies the east and south verandah floors.'],
  scope:['仅外墙周界按每模型单位 12 英尺换算。院门净宽为示意的 2.6 模型单位；0.28 米访客半径按外周平面比例折合约 0.07655 模型单位；柱距、屋面、主龛上部、地面标高与坡度为示意。发掘年报 §§10.48–50、10.52 记载廊后有房、部分房门为砖拱、北排部分地面后期抬高。本示例的坐标、净门宽、平门头、屋盖和高差仅供通行；具体房号、拱形和改建分期待考。','Only the outer perimeter uses 12 feet per model unit. The interpreted gate is 2.6 scene units wide. At the horizontal envelope scale a visitor radius of 0.28 metres is about 0.07655 scene units. Column spacing, roof, shrine marker, floor levels and gradient are interpreted. The excavation report (§§10.48–50, 10.52) places cells behind the galleries and records some arched doors and raised northern floors. This sample uses an interpreted location, opening, plain head, roof and rise. Its individual room, arch profile and phase are unknown.'],
  sources:[
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1930-34.c10','ASI 发掘年报 · 十号僧院，1933–34 年，图版 LXXII、LXXIII','ASI excavation report · Monastery 10, 1933–34, plates LXXII–LXXIII'],
    ['https://ignca.gov.in/Asi_data/21777.pdf','ASI 年报 · 第 29 页，门与西排房间外墙的修缮','ASI annual report · p. 29, entrance and west-row wall repairs'],
    ['https://nmma.nic.in/nmma/NAS1/nmma_doc/IAR/Indian%20Archaeology%201964-65%20A%20Review.pdf','印度考古年度综述 1964–65 · 那烂陀东、南廊面','Indian Archaeology 1964–65 · east and south verandah floors at Nalanda'],
    ['https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg','CA&A 标注总图 · M9 与 M10','CA&A labelled plan · M9 and M10']
  ]
};
export const renderM10=url=>renderMonasteryWalk(url,details);
