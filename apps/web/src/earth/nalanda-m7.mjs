import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m7Path=campusPath+'/m7';
const sample={area:'m7',shelter:true,script:m7Path+'/walk.js',directNotes:true,stops:[
  {id:'entrance-hall',name:['M7 西侧入口大厅','M7 western entrance hall'],bounds:[-1.35,1.35,5.5,12.7],note:['沿西立面开口向东，穿过入口大厅，进入浅色庭院。','Face east at the opening in the western frontage and pass through the entrance hall to the pale court.']},
  {id:'upper-court',name:['M7 上层院面','M7 upper courtyard pavement'],bounds:[-3.53,3.5,-3.7,5.5],note:['上层院面为混凝土铺装。向东看低台标示的东侧中央主龛。向西返回门厅内侧，转向南廊。','The excavators recorded concrete paving in the upper courtyard. A low marker ahead indicates the central eastern shrine. Retrace your steps towards the entrance, then turn towards the south verandah.']},
  {id:'south-verandah',name:['M7 南廊与护墙','M7 southern verandah and parapet'],bounds:[4,6.3,-5.2,6],note:['沿院缘护墙内侧向东。考古人员在南廊探至基础，发现多期墙体；今日看到的发掘面并非同一时期的可用层。原路可回西门。','Follow the parapet east along the southern verandah. Excavation here exposed foundations of successive walls. The exposed levels do not represent a single occupied floor. Retrace the route to the west hall.']},
  {id:'north-gallery',name:['M7 北侧示意过廊','M7 interpreted northern passage'],bounds:[-4.76,-3.55,-1.54,1.94],note:['由院内向北进入有顶过廊。考古报告能定位四边房列；此段与北房相连的门位、廊顶和宽度为示意。','Walk north out of the court into the covered passage. Excavation identifies rows of rooms on four sides. This doorway position, gallery cover and passage width are interpreted.']},
  {id:'north-sill',name:['M7 示意门槛','M7 interpreted threshold'],bounds:[-5.18,-4.77,-.45,.95],note:['此门槛连接示意北房与过廊。净宽 1.4 模型单位，高差是步行设计值。','This threshold joins the example room and passage. The 1.4-unit opening and change in floor level are model dimensions.']},
  {id:'north-cell',name:['M7 北排示例僧房','M7 example north-row cell'],bounds:[-6.18,-5.19,-1.37,1.77],note:['北半十六间房曾下掘并回填。此处是依据北排存在所设的一间无编号示例；房内无陈设。转身由原门返回院内。','Sixteen rooms in the northern half were excavated and refilled. This unfurnished example represents the documented north row without assigning an excavated room number. Turn around and retrace the doorway to the court.']},
  {id:'east-shrine',name:['M7 东侧主龛前','M7 eastern shrine approach'],bounds:[-2.8,2.8,-5.8,-3.7],note:['考古记录确认上层主龛位于东侧中央，其南半曾被下掘至较早基础。低台只标识所在方位。','Excavation places the upper shrine at the centre of the eastern side. Its southern half was cut through to earlier foundations. The low platform marks its position.']}
]};
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
const earth=[.59,.56,.46],concrete=[.77,.72,.62],clay=[.62,.35,.25],cap=[.63,.51,.40];
// The plan locates the parts; dimensions here are illustrative. -z faces east, +x south.
export const m7Blocks=[
  {...box(0,2,18,24,.04,earth,-.06,false),visitorRadius:.28,limits:[-8.5,8.5,-9.4,13.4]},
  box(0,9.2,3.3,7.3,.06,cap,-.01,false),
  box(0,.2,12.8,13,.12,concrete,0,false),
  box(5.18,.4,2.1,11.9,.04,cap,.12,false),
  box(-3.8,6.35,5.2,.34,1.55,clay,.12),box(3.8,6.35,5.2,.34,1.55,clay,.12),
  ...[-1,1].map(s=>box(s*1.35,7.15,.3,1.9,1.48,clay,.06)),
  box(6.35,0,.3,12.8,1,clay,.12),
  box(-6.35,0,.3,12.8,.52,clay,.12),box(0,-6.25,12.8,.3,.77,clay,.12),
  // A separate interpreted northern bay. The excavated cells were refilled; these
  // coordinates locate the example only, without identifying a surviving room or phase.
  {...box(-4.975,.25,.42,1.4,.035,cap,.12,false),space:'threshold'},
  {...box(-5.64,.20,1.36,3.25,.16,concrete,0,false),part:'m7-example-floor'},
  {...box(-5.64,.20,1.38,3.55,.19,cap,2.30),space:'cell'},
  ...[-1.52,1.92].map(z=>box(-5.64,z,1.65,.18,2.18,clay,.12)),
  box(-6.35,.2,.30,3.62,2.18,clay,.12),
  ...[-1.02,1.52].map(z=>box(-4.975,z,.23,1.14,2.18,clay,.12)),
  box(-4.975,.20,.25,1.42,.25,clay,2.05),
  {...box(-4.25,.20,1.42,3.58,.16,cap,2.30),space:'gallery'},
  ...[-1.46,1.86].map(z=>box(-3.63,z,.18,.18,2.18,clay,.12)),
  // Broken-height parapet traces at the courtyard / verandah edge.
  box(3.92,-.65,.34,8.9,.48,clay,.12),box(3.92,1.85,.35,2.4,.11,cap,.60),
  box(4.24,3.68,.95,.33,.4,clay,.12),
  box(0,-5.98,2.15,.68,.48,clay,.12),
  ...[[-2,10.4],[-2.4,2.4],[5.98,-2.9],[2.2,-4.95]].map(([x,z])=>box(x,z,.13,.13,.68,[.80,.63,.31],.12))
];
export const m7Client=()=>walkClientSource(m7Blocks,sample.stops,visitNavigation);
const details={id:'M7',path:m7Path,sample,
  title:['七号僧院 · 西侧门厅、上层庭院与南廊','Monastery 7 · west entrance hall, upper court and south verandah'],
  intro:['M7 位于 M6 与 M8 之间。穿过西侧门厅，沿浅色上层院面看东侧主龛；回到门内，绕过南廊护墙端部，可沿廊往返。院内向北也可通过示意过廊，进入一间北排示例房。','M7 lies between M6 and M8. Enter through the west hall, cross the pale upper court towards the eastern shrine, then return towards the entrance and round the end of the south parapet to follow the verandah. A separate turn north from the court leads through an interpreted passage to an example cell.'],
  facts:['Page 的 1928–29 年发掘报告把上层平面列为图版 XXXIV，记载混凝土院面、东边中央主龛、门厅和南廊探沟。南廊墙基提示三座前后相叠的建筑，庭院铺面可能有四或五层。后续报告记录西立面被清出，M7、M8 之间通道另行发掘。','Page’s 1928–29 report identifies the upper plan as plate XXXIV and describes a concrete court, central eastern shrine, entrance hall and a trench in the south verandah. Wall foundations suggest three successive structures. The court may have had four or five pavement levels. A later report records clearance of the west frontage and the separate passage between M7 and M8.'],
  scope:['这里把有记录的观察位置连成可走示意。西南护墙属于第二期院廊分界，后曾加固；它与上层院面的同屏出现用于对读。门净宽 2.4、访客半径 0.28 均为模型单位。整体尺幅、古代门高、柱位和屋顶待核。1929–30 年报告明确中层四侧均有房，1931–32 年报告记录北半十六间房发掘后回填。北房可走示意未对应具体遗迹或房号，其门址、层位衔接、廊顶高度均为推演。','The walk links documented observation positions. The southwest parapet separated the court and verandah of the second monastery and was later supported during conservation. It is shown alongside the upper pavement for comparison. Door clearance is 2.4 model units and the visitor radius is 0.28. The 1929–30 report records middle-level cells on all four sides. In 1931–32 sixteen cells in the northern half were excavated and backfilled. This walk uses a hypothetical north-row doorway, junction of levels and roof height. The example has no excavated room number or verified individual footprint.'],
  sources:[
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1929-30.c25','Kuraishi 1929–30 发掘报告 · M7 四侧房列与分层开挖，第 4、7 节','Kuraishi’s 1929–30 excavation report · M7 cell rows and excavation levels, sections 4 and 7'],
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1930-34.c10.33','ASI 1931–32 · M7 北半十六房的发掘与回填','ASI 1931–32 · excavation and backfilling of sixteen northern M7 cells'],
    ['https://ignca.gov.in/Asi_data/21769.pdf','ASI 1928–29 年报 · M7，第 87 页，所引图版 XXXIV–XXXV','ASI Annual Report 1928–29 · M7, p. 87 and cited plates XXXIV–XXXV'],
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1928-29.c20','J. A. Page 发掘报告转录 · Monastery Site No. 7','J. A. Page excavation report transcription · Monastery Site No. 7'],
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1930-34.c10','ASI 1930–34 年报 · M7 西立面、侧向通道及十六间回填房','ASI Annual Report 1930–34 · western frontage, passage and sixteen backfilled cells'],
    ['https://ignca.gov.in/Asi_data/21792.pdf','ASI 保护记录 · 第 23 页，M7 西南护墙','ASI conservation record · p. 23, M7 southwest parapet'],
    ['https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg','CA&A 校园标注总图 · M6、M7、M8','CA&A labelled site plan · M6, M7 and M8']
  ]
};
export const renderM7=url=>renderMonasteryWalk(url,details);
