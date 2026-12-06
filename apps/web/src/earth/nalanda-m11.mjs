import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk,visitorRadiusAtScale} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m11Path=campusPath+'/m11';
const sample={area:'m11',shelter:true,script:m11Path+'/walk.js',directNotes:true,stops:[
  {id:'west-portico',name:['M11 西门廊','M11 west portico'],bounds:[-1.6,1.6,7.3,13],note:['从门廊中央石门向东进入，回望可看见门楣。','Face east and enter through the central stone doorway. Look back to see the lintel.']},
  {id:'court',name:['M11 天井','M11 open court'],bounds:[-4.374,4.6,-5.9,5.9],additionalBounds:[[-5,-4.374,-5.9,-1.651],[-5,-4.374,1.651,5.9]],note:['院心露天，面向东时，右侧是石柱保存较好的南廊。','The central court is open to the sky. Facing east, find the better-preserved southern line of columns on your right.']},
  {id:'southwest',name:['M11 西南转角','M11 southwest corner'],bounds:[3.5,6.85,5.9,8.45],note:['西南壁曾见梁孔。由西门内侧向南，再沿石柱列转向东。','Beam sockets were reported in the southwest wall. Follow the inner west gallery south and turn east along the columns.']},
  {id:'south-gallery',name:['M11 南廊石柱','M11 south stone colonnade'],bounds:[4.7,6.95,-7.8,5.9],note:['报告记载南廊近一整排石柱立于环院廊台的柱础上。场景中可循相接的南廊与两端折廊台面观察柱础。台面标高和宽度为示意。由柱列回到西南角，再穿西门出院。','The excavation recorded an almost complete row of southern stone pillars on bases on the verandah platform. Follow the connected south platform and its two returns to see the bases. Platform elevation and width are interpretive. Retrace the gallery to the southwest corner and leave by the west doorway.']},
  {id:'east-gallery',name:['M11 东廊南段','M11 southern part of the east gallery'],bounds:[2.4,4.55,-7.13,-5.93],note:['面向东，沿两柱之间的通道走向门槛。发掘时东廊南半保留柱列；门的位置为示例。','Face east between the columns and approach the sill. Columns survived on the southern half of the east side. This doorway is illustrative.']},
  {id:'cell-sill',name:['M11 小室门槛','M11 cell threshold'],bounds:[2.97,4.06,-7.51,-7.14],note:['两次报告均提及僧房门槛处的炭化木件。转身可从同一门回廊。','Both excavation seasons recorded charred wood at cell thresholds. Turn back here to return to the gallery.']},
  {id:'east-cell',name:['M11 朝廊示例僧房','M11 example cell facing the gallery'],bounds:[2.45,4.52,-8.47,-7.52],note:['由此向西看，门外是柱廊与露天院心。此间展示面廊小室的类型；确切房号、门位和室内陈设未考定。','Look west through the door to the colonnade and open court. The room illustrates a gallery-facing cell. Its excavated number, precise opening and furnishings are unknown.']},
  {id:'north-gallery',name:['M11 北侧回廊示意','M11 interpreted north gallery'],bounds:[-5.49,-4.375,-1.65,1.65],note:['院心北侧的灰蓝框架标出推演的廊下通道。低矮的外围砖线标出遗址北边界。','On the north side of the court the blue-grey frame marks an interpreted covered passage. The low brick perimeter marks the northern limit.']},
  {id:'north-threshold',name:['M11 北房示意门槛','M11 interpreted north sill'],bounds:[-5.9,-5.49,-.67,.67],note:['从灰蓝门框中央入室。档案支持北排留有房间轮廓，未给这处门址。','Enter between the blue-grey jambs. The dossier records northern room profiles. This doorway has an interpreted position.']},
  {id:'north-cell',name:['M11 北排轮廓与示例僧房','M11 north-row outline and example cell'],bounds:[-6.96,-5.91,-1.05,1.05],note:['低矮砖线标出房间示意轮廓，其上的灰蓝屋盖与立柱标示数字推演。转身向南，跨过原门槛、经过廊下即可回到露天院心。','The blue-grey cover and posts mark the digital interpretation above the low outline. Turn south through the same sill and gallery to reach the open court.']}
]};
const feetPerUnit=12;
const width=176/feetPerUnit,depth=212/feetPerUnit,hx=width/2,hz=depth/2;
const brick=[.57,.34,.23],court=[.77,.57,.39],stone=[.62,.59,.54],baseStone=[.50,.49,.46],roof=[.43,.32,.23];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
const interpretation=[.51,.64,.66],outline=[.63,.41,.28];
const halfGate=1.4,wall=.32,wing=hx-halfGate;
// Local -z is east and -x is north. The report records most of the south row and
// the southern half of each side return. Leave the damaged north half as a low trace.
const platformLevel=.19,baseWidth=.48,baseHeight=.12,soffit=2.40;
const innerSouth=hx-2.12-baseWidth/2,outerSouth=hx-wall;
function platform(x0,x1,z0,z1){
  return {...box((x0+x1)/2,(z0+z1)/2,x1-x0,z1-z0,platformLevel,court,0,false),part:'m11-verandah-platform'};
}
function pillar(x,z){
  const shaftBase=platformLevel+baseHeight;
  return [box(x,z,baseWidth,baseWidth,baseHeight,baseStone,platformLevel),
    box(x,z,.26,.26,soffit-shaftBase,stone,shaftBase)];
}
export const m11Blocks=[
  {...box(0,1.6,19,25,.04,[.52,.58,.44],-.06,false),visitorRadius:visitorRadiusAtScale(feetPerUnit),limits:[-9.1,9.1,-10.7,13.4]},
  {...box(0,0,width,depth,.19,court,0,false),rise:-.055,leftRise:-.055},
  // Carry the excavated line of stone bases on the verandah platform.
  // Continue only the exposed portions of the east and west returns.
  platform(innerSouth,outerSouth,-hz+wall,hz-wall),
  platform(-1.74-baseWidth/2,innerSouth,hz-2.31-baseWidth/2,hz-wall),
  platform(1.72,innerSouth,-7.16,-6.04),
  box(0,10.72,3.65,4.5,.13,stone,0,false),
  box(0,hz-1.1,2*halfGate,2.2,.15,stone,0,false),
  box(-hx+wall/2,0,wall,depth,.22,brick),
  box(hx-wall/2,0,wall,depth,2.42,brick),
  box(0,-hz+wall/2,width,wall,.45,brick),
  box(-halfGate-wing/2,hz-wall/2,wing,wall,.58,brick),
  box(halfGate+wing/2,hz-wall/2,wing,wall,2.42,brick),
  ...[-1,1].map(s=>box(s*(halfGate+.19),hz-.18,.38,.5,2.48,stone)),
  box(0,hz-.18,2*halfGate+.76,.5,.25,stone,2.48),
  {...box(0,hz-1.24,3.95,2.5,.18,roof,2.4),space:'gateway'},
  ...[-1.74,1.74].flatMap(x=>pillar(x,hz-2.31)),
  {...box(hx-1.23,0,2.25,depth-.32,.18,roof,2.4),space:'gallery'},
  ...[-5.7,-3.4,-1.1,1.2,3.5,5.8].flatMap(z=>pillar(hx-2.12,z)),
  ...[-1,1].flatMap(side=>[
    side<0 ? {...box(3.52,-6.6,3.6,1.12,.18,roof,2.4),space:'gallery'} :
      {...box(3.52,hz-1.18,3.6,2.05,.18,roof,2.4),space:'gallery'},
    ...[2.13,4.75].flatMap(x=>pillar(x,side*(hz-2.04)))
  ]),
  // A gallery-facing cell type is documented. All dimensions of this example are interpreted.
  {...box(3.52,-7.33,1.24,.4,.17,stone,0,false),space:'threshold'},
  box(3.52,-8.0,2.44,1.59,.16,brick,0,false),
  {...box(3.52,-8.07,2.65,1.52,.17,roof,2.35),space:'cell'},
  ...[2.26,4.78].map(x=>box(x,-8.04,.2,1.56,2.35,brick)),
  box(3.52,-8.66,2.68,.32,2.35,brick),
  ...[2.59,4.45].map(x=>box(x,-7.32,.62,.22,2.35,brick)),
  box(3.52,-7.32,1.3,.24,.25,brick,2.1),
  // The durable low perimeter above stays intact. Muted blue-grey marks the
  // walkable typological overlay; its door, cover and placement are not surveyed.
  {...box(-5.69,0,.4,1.24,.18,stone,0,false),space:'threshold'},
  {...box(-5.0,0,1.25,3.3,.16,interpretation,2.43),space:'gallery'},
  {...box(-6.39,0,1.48,2.72,.16,interpretation,2.34),space:'cell'},
  box(-6.42,0,1.46,2.52,.15,outline,0,false),
  ...[-1,1].flatMap(sign=>[
    box(-4.52,sign*1.5,.18,.18,2.43,interpretation),
    box(-6.42,sign*1.24,1.47,.17,.60,outline),
    box(-5.69,sign*.93,.20,.62,.6,outline),
    box(-5.69,sign*.7,.16,.16,2.34,interpretation),
    box(-6.99,sign*1.17,.14,.14,2.34,interpretation)
  ]),
  box(-6.98,0,.17,2.6,.60,outline),
  box(-5.69,0,.22,1.52,.17,interpretation,2.17),
  ...[[-2.55,10.5],[-2.35,3.3],[4.6,7.9],[6.65,-4.4]].map(([x,z])=>box(x,z,.13,.13,.75,[.83,.67,.32],.18))
];
export const m11Client=()=>walkClientSource(m11Blocks,sample.stops,visitNavigation);
const details={id:'M11',path:m11Path,sample,
  title:['十一号僧院 · 西门廊与南廊石柱','Monastery 11 · west portico and southern stone colonnade'],
  intro:['从西向门廊穿入院心，向南走进柱廊，再经过西南转角返回原门。从南廊可绕到东廊南半，跨门槛进出一间朝廊的示例僧房。另可由天井向北穿过灰蓝廊架，进出北排示例僧房。M11 在 M10 以北，由校园登记打开独立放大步道。','Enter from the west portico, cross the court to the southern colonnade, then retrace the route through the southwest corner to the gate. Follow the south colonnade to the southern half of the east gallery to enter an example cell and retrace its doorway. You can also cross the court northwards and enter an example cell through the blue-grey gallery frame. M11 lies north of M10 and opens as an enlarged local walk.'],
  facts:['Chandra 的 1934–35 年发掘报告记载院落外周约 212 × 176 英尺，西向门廊中央留有石门楣残件。南侧近一整排石柱和东、西侧南半段的石柱立于石基之上；西南壁留有梁孔。北半因耕作受损。','Chandra’s 1934–35 excavation report gives an outer envelope of about 212 by 176 feet. Stone lintel fragments identified the central west doorway. Most of the southern column row and columns along the southern halves of both returns remained on stone bases. Beam sockets survived in the southwest wall. Cultivation had damaged the northern half.'],
  scope:['外周按约 12 英尺折合一个模型单位。西门净宽为示意的 2.8 模型单位；0.28 米访客半径按外周平面比例折合约 0.07655 模型单位；柱列数量、柱距、廊顶高度、色彩与地面坡度为示意。1933–34 年记录东、西廊部分、整条南廊及朝廊小室出土。东廊南半展示一间类型示例，门址、墙位与尺寸均为推演。申遗档案记载北、东、西三侧合有 32 间房只存轮廓，未标明本示例的确切门位。原有北侧低轮廓保留；其内灰蓝色廊架、门框和屋盖为单间类型示例，具体房线、位置、高度和门宽均属推演。报告记载无井，并仅辨识一个使用期；屋面形状及绝对年代待核。','The outer envelope uses about 12 feet per model unit. The interpreted gate is 2.8 scene units wide. At the horizontal envelope scale a visitor radius of 0.28 metres is about 0.07655 scene units. Column count, spacing, roof height, colours and floor gradient are interpreted. The 1933–34 report records cubicles facing the exposed verandahs. This east-gallery example has an interpreted doorway, walls and dimensions. The nomination records the outlines of 32 rooms across the north, east and west arms without locating this example’s opening. The low northern perimeter remains visible. Within it the blue-grey gallery frame, jambs and cover mark one interpreted room type. Its footprint, position, height and opening are illustrative. The excavator reported no well and identified a single occupation period. The roof form and absolute date remain uncertain.'],
  sources:[
    ['https://whc.unesco.org/uploads/nominations/1502.pdf','申遗档案第 2 章 k 节 · M11 环廊与北、东、西三侧房间轮廓','ASI nomination dossier, chapter 2, section k · M11 continuous verandah and room profiles on the north, east and west arms'],
    ['https://ignca.gov.in/Asi_data/21785.pdf','ASI 年报 1934–35 · M11 发掘正文及图版 XVI','ASI Annual Report 1934–35 · M11 excavation, plate XVI'],
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1934-35.c19','Chandra 发掘报告 · 第十九章第 3–6 节','Chandra’s excavation report · chapter XIX, sections 3–6'],
    ['https://indike.org/pramana/inp.archaeology.asi-ar.1930-34.c10.56','1933–34 年发掘记录 · 原位石柱与南廊','1933–34 excavation record · in-situ stone pillars and the southern gallery'],
    ['https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg','CA&A 校园标注平面 · M10 与 M11','CA&A labelled site plan · M10 and M11']
  ]
};
export const renderM11=url=>renderMonasteryWalk(url,details);
