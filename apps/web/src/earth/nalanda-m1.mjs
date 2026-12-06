import {campusPath} from './nalanda-campus-model.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
export const m1Path=campusPath+'/m1';
const sample={area:'m1',shelter:true,directNotes:true,script:m1Path+'/walk.js',stops:[
  {id:'approach',name:['M1 西面阶前','M1 west approach'],bounds:[-2,2,7,12.7],note:['沿浅色三级踏步向东，穿过西墙中央的门洞。','Face east and follow the pale approach over three low steps through the centre of the west wall.']},
  {id:'court',name:['M1 露天庭院','M1 open court'],bounds:[-4,4,-4,1.5],note:['从西门穿入浅色天井，面向院内时向左朝北廊走。返程经过天井与西廊回到原门。','From the west gate, cross the light open court. Facing into the court, turn left toward the north gallery. Retrace the route across the court and west gallery to leave.']},
  {id:'west-gallery',name:['M1 西廊','M1 west gallery'],bounds:[-5,5,1.5,4.7],note:['沿西墙内侧横向走，经过柱间再回到中央门洞。屋檐和柱距为原创辨识构件。','Walk parallel to the inner west wall between the posts, then return through the central doorway. The eaves and column spacing are interpretive cues.']},
  {id:'north-gallery',name:['M1 北廊','M1 north gallery'],bounds:[-5.67,-4.1,-4.7,1.45],note:['从天井朝北进入廊檐，沿廊找到朝南的示例房门。','Cross the open court to its north gallery and find the south-facing entrance to the example cell.']},
  {id:'north-cell',name:['M1 北排示例僧房','M1 north-row example cell'],bounds:[-8.2,-6.12,-2.30,.30],note:['走进房内，转身向南穿过同一门槛。经过廊下，再回露天天井与西门。','Enter the cell and turn south to cross the same sill. Return under the gallery roof to the open court and west gate.']}
]};
const brick=[.62,.36,.25],paving=[.81,.72,.55],gallery=[.56,.48,.39],wood=[.47,.32,.22];
const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});

// Local coordinates enlarge M1 separately from the scale-compressed campus backdrop.
// Decreasing z points east. Sankalia §17.20 gives the exterior stair's width
// and approximate projection. This local horizontal scale applies to that stair.
const stairWidth=32/10,stairRun=38/10,westWallFace=4.95+.32/2;
const treads=3,treadDepth=stairRun/treads,courtLevel=.18;
export const m1Blocks=[
  {...box(0,2,19,24,.04,[.58,.62,.46],-.05,false),visitorRadius:.28,limits:[-9,9,-9,13.4]},
  box(0,8.55,3,8,.03,paving,-.02,false),
  ...Array.from({length:treads},(_,i)=>({
    ...box(0,westWallFace+(i+.5)*treadDepth,stairWidth,treadDepth,courtLevel*(treads-i)/treads,paving,0,false),
    part:'m1-west-stair'
  })),
  box(0,4.95,2.4,.34,courtLevel,paving,0,false),
  box(0,-.2,12,10.1,courtLevel,paving,0,false),
  box(0,3.45,12,2.8,.03,gallery,courtLevel-.03,false),
  box(-3.6,4.95,4.8,.32,1.75,brick,.18),box(3.6,4.95,4.8,.32,1.75,brick,.18),
  // The north row lies at negative x. Leave the south-facing opening centred on z=-1.
  box(-5.9,-3.5625,.28,3.525,1.75,brick,.18),box(-5.9,2.4125,.28,5.225,1.75,brick,.18),
  box(5.9,-.15,.28,10.35,1.75,brick,.18),
  box(0,-5.2,12,.28,1.75,brick,.18),
  {...box(-5.9,-1,.42,1.58,.05,paving,.18,false),space:'threshold'},
  {...box(0,3.55,12,2.8,.22,wood,2.48),space:'gallery'},
  {...box(-4.98,-1.38,1.84,7.14,.18,wood,2.48),space:'gallery'},
  box(-4.98,-1.38,1.84,7.14,.03,gallery,courtLevel-.03,false),
  ...[-4.5,.95].map(z=>box(-4.15,z,.22,.22,2.30,wood,courtLevel)),
  box(-5.9,-1,.28,1.65,.24,brick,2.1),
  box(-7.13,-1,2.46,3.1,.18,gallery,0,false),
  box(-8.39,-1,.22,3.26,2.12,brick,.18),
  ...[-2.57,.57].map(z=>box(-7.14,z,2.52,.18,2.12,brick,.18)),
  {...box(-7.2,-1,2.6,3.32,.2,wood,2.3),space:'cell'},
  ...[-5.2,-2,2,5.2].flatMap(x=>[2.28,4.7].map(z=>box(x,z,.23,.23,2.3,wood,.18))),
  // The original navigation markers stand clear of the door and lateral walking space.
  ...[[1.98,8],[3,-1],[-4.8,3.25]].map(([x,z])=>box(x,z,.14,.14,1.1,[.76,.61,.28],.18))
];
export const m1Client=()=>walkClientSource(m1Blocks,sample.stops,visitNavigation);
const sources=[
  ['https://indike.org/pramana/inp.archaeology.asi-ar.1918-19.c1','印度考古调查局 1918–19 年报 · M1 北廊与最上层北排僧房','ASI Annual Report 1918–19 · M1 north verandah and uppermost north-row cells'],
  ['https://searcharchives.bl.uk/catalog/040-003100617','印度考古调查局影像目录 678(209) · 主入口与外阶','ASI photograph catalogue 678(209) · main entrance and external stair'],
  ['https://searcharchives.bl.uk/catalog/040-003100622','印度考古调查局影像目录 678(214) · 西侧下层廊','ASI photograph catalogue 678(214) · lower west verandah'],
  ['https://indike.org/pramana/ins.science.sankalia-1934.c17','Sankalia《那烂陀大学》第十一章 · 西门、外阶与内廊','Sankalia, The University of Nalanda, chapter XI · west entrance, stair and inner walk'],
  ['https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg','CA&A 总平面 · M1、M1A 与 M1B','CA&A site plan · M1, M1A and M1B']
];
const details={id:'M1',path:m1Path,sample,sources,
  title:['一号僧院 · 从西门到北排僧房','Monastery 1 · west gate to north-row cell'],
  intro:['由西门进入天井，再穿北廊进示例僧房。原路返回天井与西门。此处为从校园登记打开的独立放大模型。','Walk east into the court, then north under the gallery roof into the example cell. Retrace the route through the court to the west entrance. This enlarged local model opens from the campus register.'],
  facts:['Sankalia 记载中央西门的外阶宽 32 英尺、向外伸出约 38 英尺，并记有庭院四周的廊道。英国图书馆分别登记了主入口外阶和西侧下层廊的考古照片。1918–19 年度印度考古调查报告记有 M1 北廊及最上层北排僧房的维修。Sankalia 第 17.20 节记有 M1 四边的房列与房前步道，第 17.26 节说明那烂陀僧房朝内廊开门的常见布局。','Sankalia describes a central west entrance, an external stair 32 feet wide projecting about 38 feet, and a walk around the court. British Library records distinguish the entrance stair from the lower west verandah. The 1918–19 ASI report records repairs to the north verandah and cells in the uppermost north row of M1. Sankalia §17.20 describes the four rows of rooms and their walk in M1; §17.26 describes doors onto the inner verandah as a general Nalanda arrangement.'],
  scope:['西门净宽 2.4、北排示例房门净宽 1.6、访客半径 0.28，均为模型单位。西门外阶按水平每模型单位 10 英尺呈现，阶宽 32 英尺，外挑约 38 英尺；阶数与高差为推演。此比例只用于外阶，未配准地理角点。院落比例、门宽、柱距和廊顶高度是步行示意；示例房朝南向院，具体房号、门位和屋盖未经同一期单房测绘核准；西侧下层廊与北侧上层遗存之间的行走连接为示意。','The model west entrance is 2.4 units wide and the example cell doorway is 1.6 units wide. The visitor radius is 0.28 units. The exterior stair uses 10 feet per horizontal model unit for its 32-foot width and roughly 38-foot projection. Its three treads and rise are interpretive. This local scale applies only to the stair; geographic corner ties are unavailable. Court proportions, doorway width, column spacing and roof height are authored. The example north-row cell opens south toward the court. Its individual number, exact opening and roof are unverified. The route between the lower west and upper north remains is an interpretation.']
};
export const renderM1=url=>renderMonasteryWalk(url,details);
