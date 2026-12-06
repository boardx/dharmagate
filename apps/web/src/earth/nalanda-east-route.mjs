import {campusPlanBuildings,campusPositionFromPlan} from './nalanda-plan-registration.mjs';

const point=id=>campusPositionFromPlan(...campusPlanBuildings.find(([key])=>key===id)[1]);
const m1=point('M1'),t2=point('T2'),sarai=point('T-SARAI');
// The 1929–30 report, printed p. 137, places the approach opening at M1's
// north wall and M5's east wall. This is a schematic offset, not an M5 survey tie.
const gate={x:m1.x+.95,z:m1.z-.65};
const crossZ=t2.z+1.25,spineX=gate.x+.86,entryZ=10.65;
export const eastStops=[
  {id:'m5-east',building:'M5',name:['M5 东墙通路','M5 east-wall approach'],
    bounds:[gate.x-.25,gate.x+1.15,gate.z-.45,gate.z+.48],
    note:['由南入口沿横向浅色步道向东，到转角向北。从转角沿支路向西穿过低墙间的开口，再沿原路回到南北步道。两段低墙间是 M5 东墙通路的示意位置。1929–30 年度发掘报告记载，考古工作为连接新路，在 M5 东墙与 M1 北墙交接处开门。门址按相邻关系示意，古代院门位置仍待核。','From the south entrance take the pale cross-path east, then north. Follow the short spur west through the opening, then retrace your steps to the northbound path. The gap between the low wall ends represents the excavators’ approach. The 1929–30 report places the opening cut for the new access road where the east wall of M5 met the north wall of M1. Its scene position follows that relationship; the ancient gate position is unconfirmed.']},
  {id:'east-t2',building:'T2',name:['东段 · 二号寺殿外部','Eastern route · Temple 2 exterior'],
    bounds:[t2.x-.85,t2.x+.85,crossZ-.55,crossZ+.55],
    note:['从 M5 示意通路沿浅色道向北，到东西向短路后向西。这里可看二号寺殿的总图位置标记；继续向东可到萨赖祠丘。','Continue north from M5 to the cross-path and turn west. This marker locates Temple 2 on the registered plan. The eastern arm leads to the Sarai shrine mound.']},
  {id:'east-sarai',building:'T-SARAI',name:['东侧萨赖祠丘','Eastern Sarai shrine mound'],
    bounds:[sarai.x-.75,sarai.x+.85,crossZ-.55,crossZ+.55],
    note:['从二号寺殿观察点沿短路向东，到低土色标记前。遗产提名资料称其为 Shrine Mound，图集亦用 Sarai Temple。此处为外部观察；步道路面、间距与标记均按数字导览简化。','From Temple 2 follow the short path east to the low earth-coloured marker. The nomination uses Shrine Mound and the atlas also uses Sarai Temple. This is an exterior observation; the digital paths, spacing and markers are simplified.']}
];

export function eastRouteBlocks(){
  const pave=(x,z,width,depth)=>({x,z,width,depth,height:.035,base:-.02,solid:false,color:[.78,.68,.52],material:'stone',part:'east-path'});
  const mark=(x,z,width,depth,height,color)=>({x,z,width,depth,height,base:0,solid:true,color,part:'east-marker'});
  // Leave walking clearance beside the schematic north outline of M1.
  const openingZ=gate.z-.4;
  return [
    {...pave(spineX/2,entryZ,spineX+1.4,1.55),limits:[-7.94,20.2,-11.94,13.34]},
    pave(spineX,(crossZ+entryZ)/2,1.65,entryZ-crossZ+1.55),
    pave(gate.x-.14,openingZ,2.7,.8),
    pave((sarai.x+t2.x)/2,crossZ,sarai.x-t2.x+1.7,1.55),
    mark(gate.x,openingZ-.68,.17,.48,.58,[.67,.44,.33]),mark(gate.x,openingZ+.68,.17,.48,.58,[.67,.44,.33]),
    mark(t2.x,t2.z,1.55,.85,.40,[.73,.56,.39]),mark(sarai.x,sarai.z,1.65,1.05,.52,[.61,.51,.31])
  ];
}
