import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m6Path=campusPath+'/m6';
const sample={area:'m6',shelter:true,script:m6Path+'/walk.js',directNotes:true,stops:[
  {id:'west-gate',name:['M6 西侧院门','M6 west gateway'],bounds:[-1.8,1.8,7.1,13.6],note:['由西门向东，经西廊进入砖院。1928–29 年发掘在西侧门厅和前室北半露出较早建筑，南半保留 Devapāla 层。这里的通行面作同高处理，两层的实际高差待核。','Head east through the west gate and gallery into the brick court. In 1928–29, excavation exposed an earlier structure in the north half of the west entrance hall and vestibule and retained the Devapāla level in the south half. The level walking surface is schematic; the difference in historical elevations is unverified.']},
  {id:'northwest-well',name:['M6 西北院角井','M6 northwest courtyard well'],bounds:[-2.24,-1.62,3.85,4.65],note:['面向北，低头可见院角的八角井口。1926–27 年发掘报告记井上段呈八角、下段为圆。这里只显示地面轮廓；沿井口朝院内的一侧绕行，可回到北廊或西门。','Face north and look down at the octagonal well mouth in the corner. The 1926–27 report describes an octagonal upper section and a circular shaft below. Only the surface outline is shown. Pass on the courtyard side of the rim to reach the north gallery or return to the west gate.']},
  {id:'brick-court',name:['M6 砖铺庭院与灶址','M6 brick court and hearths'],bounds:[-4.85,4.85,-4.8,5.3],note:['院心附近发现两处嵌入砖铺面的长方形烹饪灶。南北两边各有低矮附属龛的遗迹。','Two long rectangular cooking hearths were inset near the middle of the brick pavement. Low subsidiary shrines stood along the north and south sides.']},
  {id:'north-gallery',name:['M6 北廊','M6 north verandah'],bounds:[-6.70,-4.96,-5.2,5.2],note:['1926–27 年报告记载北廊及沿廊僧房已清出。从砖院向北穿过柱列，在示意门前转身可沿廊观察。','The 1926–27 excavation cleared the north verandah and its adjoining cells. Walk north from the brick court between the posts and look along the gallery from the example doorway.']},
  {id:'north-sill',name:['M6 示意房门槛','M6 example cell threshold'],bounds:[-7.16,-6.71,2.28,3.72],note:['门设在模型北廊的一个开间内，净宽 1.4 模型单位。原文未定位此门。','This opening occupies one bay of the model verandah. Its 1.4-unit clearance and exact position are interpretive.']},
  {id:'north-cell',name:['M6 北排示例僧房','M6 example north-row cell'],bounds:[-8.9,-7.17,1.48,4.52],note:['沿北廊有房的依据来自六号僧院发掘记录。这里展示无编号、无陈设的示例。转身可看见同一扇门，经廊回到砖院。','The M6 excavation records rooms along the north gallery. This unnumbered example is unfurnished. Turn around to see the doorway and return through it to the brick court.']},
  {id:'east-verandah',name:['M6 东廊','M6 east verandah'],bounds:[-6.8,6.8,-8,-4.8],note:['1927–28 年继续清理了东边的回廊和僧房。请沿廊向北走，再返回院心。','The 1927–28 excavations cleared the east verandah and cells along it. Walk north along the gallery and return through the court.']},
  {id:'west-verandah',name:['M6 西廊','M6 west verandah'],bounds:[-4.95,4.95,5.40,7.09],note:['从西门跨过门槛即入西廊。1926–27 年报告记载已清出西廊和沿廊房间。面向院内为东，身后为西门。','The west gateway leads into this gallery. The 1926–27 report records the clearance of the west verandah and adjoining cells. Face east into the court or turn back to the west gateway.']},
  {id:'south-verandah',name:['M6 南廊','M6 south verandah'],bounds:[4.96,6.70,-4.79,5.2],note:['从院内向南穿过柱列即到南廊。1926–27 年发掘清出了南廊和沿廊房间。向北可循来路回到砖院。此处只示意廊道，南排房门的位置和开间未核定。','Cross the posts on the south side of the court to reach the south verandah. Excavators cleared this gallery and its adjoining cells in 1926–27. Return north into the court the same way. The positions and spacing of the southern doorways are unverified.']}
]};
const brick=[.62,.36,.28],paving=[.73,.48,.36],stone=[.62,.59,.51],dark=[.35,.29,.24];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
// West is +z and north is -x. Geometry illustrates relative positions without imposing measured dimensions.
// Only the upper opening is documented here; its placement within the northwest
// corner, width and curb height are schematic. The eight blocks share the paths'
// collision geometry, including the four slanted sides.
function wellRim(){
  const x=-3.15,z=4.25,radius=.61,halfFlat=radius/(1+Math.SQRT2),thickness=.14;
  const rim=(dx,dz,w,d)=>({...box(x+dx,z+dz,w,d,.32,brick,.12),part:'m6-well-rim'});
  const parts=[];
  for(const side of [-1,1]){
    parts.push(rim(0,side*radius,2*halfFlat+thickness,thickness),
      rim(side*radius,0,thickness,2*halfFlat));
    for(const end of [-1,1]){
      const nearX=side*(end>0?halfFlat:radius),farX=side*(end>0?radius:halfFlat);
      parts.push({...rim(nearX,end*(radius+halfFlat)/2,thickness,radius-halfFlat),farOffsetX:farX-nearX});
    }
  }
  return parts;
}
export const m6Blocks=[
  {...box(0,1,19,28,.04,[.59,.61,.48],-.06,false),visitorRadius:.28,limits:[-9.3,8.4,-9,13.6]},
  // Join at z=8 without overlapping coplanar surfaces; .12 is a model level.
  box(0,0,14,16,.12,paving,0,false),box(0,10.7,3.4,5.4,.12,stone,0,false),
  {...box(0,7.9,3.6,.65,.19,stone,2),space:'gateway'},
  box(0,-8,14,.38,1.56,brick),
  ...wellRim(),
  // North-row cell and gallery were excavated together. Only their relative position is documented.
  {...box(-6.95,3,.42,1.4,.15,stone,0,false),space:'threshold'},
  {...box(-7.98,3,2.0,3.3,.16,paving,0,false),part:'m6-example-floor'},
  {...box(-7.98,3,2.2,3.5,.16,stone,2.46),space:'cell'},
  box(-9.0,3,.24,3.55,2.46,brick),
  ...[1.35,4.65].map(z=>box(-7.98,z,2.1,.20,2.46,brick)),
  // Split the existing north wall around the new 1.4-unit opening at z=3.
  box(-6.95,-2.85,.38,10.30,1.56,brick),box(-6.95,5.85,.38,4.30,1.56,brick),
  ...[1.65,4.35].map(z=>box(-6.95,z,.38,1.3,2.46,brick)),
  box(-6.95,3,.38,1.4,.35,stone,2.11),box(6.95,0,.38,16,1.56,brick),
  ...[-1,1].flatMap(side=>[
    box(side*4.3,7.9,5.5,.44,1.55,brick),box(side*1.6,7.9,.34,.65,2.0,stone),
    {...box(side*5.9,0,1.9,15.3,.13,brick,2.46),space:'gallery'},{...box(0,side*6.55,10,2.35,.13,brick,2.46),space:'gallery'},
    ...[-4,-2,0,2,4].map(z=>box(side*5.05,z,.22,.22,2.46,stone)),
    ...[-3.75,-1.85,1.85,3.75].map(x=>box(x,side*5.4,.22,.22,2.46,stone)),
    box(side*4.1,0,.95,1.65,.53,brick),
    box(side*1.65,0,.66,2.6,.14,dark,.12),
    ...[-1,1].map(edge=>box(side*1.65+edge*.32,0,.12,2.6,.29,brick,.12))
  ])
];
export const m6Client=()=>walkClientSource(m6Blocks,sample.stops,visitNavigation);
export const renderM6=url=>renderMonasteryWalk(url,{id:'M6',path:m6Path,sample,
  title:['六号僧院 · 西门、砖院与东廊','Monastery 6 · west gate, brick court and east verandah'],
  intro:['从西院门向东，在两处长方灶之间穿过露天砖院，进入东廊。也可在灶前向北，经北廊进入示例僧房，再循原路返回。','Enter the west gateway, walk across the open brick court between the two hearths and continue to the east verandah. For the example room, turn north before the hearths and return through the same gallery.'],
  facts:['J. A. Page 记录了西侧院门、环院廊墙与原位柱基。1927–28 年报告记录清理出的东廊、院心附近两处长方灶，以及南北两侧居中的低矮附属龛。1926–27 年记录了西北院角井的八角上段及圆形下段。井口的确切位置、广度和地面突出高度为示意，未复原井深或水位。此层被发掘者推定与一号僧院的 Devapāla 层同期。','J. A. Page recorded the west gateway, enclosing verandah walls and an in-situ column base. The 1927–28 report describes the east gallery, two oblong hearths near the middle and low shrines centred on the north and south sides. The 1926–27 report describes an octagonal upper well and a circular lower shaft in the northwest corner. The precise placement, span and curb height are interpreted. Shaft depth and water level are unknown. The excavators tentatively correlated the exposed level with the Devapāla level at Monastery 1.'],
  scope:['院内方位据发掘记录。两灶间距与朝向、门宽、柱距、色彩与廊顶高度为示意。早期地层和后续清理的西北角龛保留在模型范围之外。北廊与沿廊僧房见于 1926–27 年发掘记录；示例房的房号、具体门址及分期未核定，房间尺幅、门槛及屋面为示意。','Relative positions follow the accounts. Hearth spacing and orientation, doorway clearance, column spacing, colours and roof height are interpretive. Earlier levels and the northwest shrine cleared later are outside this model. The 1926–27 report locates the north gallery and adjoining cells. The individual room, door position and phase are unidentified. The room dimensions, sill and roof are interpreted.'],
  sources:[
    ['https://ignca.gov.in/Asi_data/21769.pdf','ASI 1928–29 年报，第 86 页，M6 西门厅与前室的分层发掘','ASI annual report 1928–29, p. 86, excavation levels in the M6 west entrance hall and vestibule'],
    ['https://ignca.gov.in/Asi_data/21765.pdf','ASI 1926–27 年报，第 134 页，六号僧院北、西、南廊、沿廊僧房与西北井','ASI annual report 1926–27, p. 134, M6 north, west and south verandahs, adjoining cells and northwest well'],
    ['https://ignca.gov.in/Asi_data/21762.pdf','ASI 1925–26 年报，第 106 页，六号僧院西门与环廊','ASI annual report 1925–26, p. 106, west gateway and verandah at M6'],
    ['https://upload.wikimedia.org/wikipedia/commons/6/69/Annual_Report_of_the_Archaeological_Survey_of_India_1927-28.pdf','ASI 1927–28 年报，第 98–99 页，图版 X、XI','ASI annual report 1927–28, pp. 98–99, plates X and XI']
  ]
});
