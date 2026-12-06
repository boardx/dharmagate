import {supportsFirstVisit} from './first-visit.mjs';
// The stop descriptions come from the recovered station guides. References provide context;
// the original local walk geometry is separate from any measured alignment or elevation.
const entries = {
  'DG-52': ['koyasan-highlights','由寺院中轴看向塔前庭，朱色根本大塔是塔前停点的方向提示。','Follow the temple axis across the Garan plaza to the forecourt. The red Konpon Daito marks the end of the approach.'],
  'DG-23': ['ddm-fayin','园方记载法印路沿园区东侧法印溪上行，通往教育行政大楼、图书资讯馆和法鼓文理学院。步行样段呈现从山坡抵达教育区的相对顺序。','The campus describes Fayin Road leading upstream along the eastern stream toward the education administration building, library and Dharma Drum Institute of Liberal Arts. The walk follows this sequence from hillside to education area.'],
  'DG-61': ['plum-village-hamlets','本条步道取下村田缘为主题。上村和新村另有资料，应分别确认到访地点。','This path interprets a field edge near Lower Hamlet. Upper and New Hamlets have distinct visitor locations.'],
  'DG-71': ['deer-park-visit','从开阔地沿谷地小径观察经行歇脚处；实地路线应另查寺院访客资料。','Follow the valley path in the notes from open ground to a walking meditation pause. Consult the monastery for the actual visitor route.'],
  'DG-01': ['UNESCO-WHC-779-maps','区分山麓林缘、万年寺附近的林道与金顶山脊。示意山门只作数字导向。','Distinguish the foothill forest edge, the wooded approach around Wannian and the summit ridge. The schematic gate serves as a digital landmark.'],
  'DG-57': ['kto-110711','溪畔与桥是入寺小径的方向提示，过渡到寺院前庭后再观察空间的展开。','Use the stream and bridge as cues on the approach, then consider how the space opens at the forecourt.'],
  'DG-59': ['UNESCO-WHC-1562-maps','沿文字路线依次辨认山门与前庭，再阅读佛塔观察点。机构地图中的地点编号为 1562-001。','Read the sequence of gates and forecourts before the stupa observation. The institutional map identifies Tongdosa as component 1562-001.'],
  'DG-24': ['fgsbmc-visit-route','沿大道两侧的重复形态辨认中轴，在尽端眺望点查看博物馆访客路线。','Repeated forms on the two sides identify the avenue axis. At the outlook, compare the museum’s visitor routes.'],
  'DG-30': ['tushita-travel','林间坡道通向研习与静修区的观察点。中心的交通资料描述抵达地点。','The hillside approach in the notes leads to the study and retreat observation. The centre’s travel information describes the arrival location.'],
  'DG-25': ['gaya-whc','从花园小径观察主塔轮廓，再到菩提树眺望点阅读遗产档案。','Look for the main tower on the garden approach, then consult the heritage record at the Bodhi Tree observation.'],
  'DG-28': ['vmis-nalanda-labelled-plan','平面标记西南的三号大塔、东列 M9 及西北方向的十四号佛殿。回廊、示例僧房的门洞和墙高为原创推演。','The plan identifies Temple 3 to the southwest, M9 in the eastern row and Temple 14 to the northwest. The gallery, cell threshold and wall heights are interpretations.'],
};

export function routeEvidence(id) {
  const record=entries[id];
  if (!record) return null;
  const campus=id==='DG-28', walk=campus||supportsFirstVisit(id);
  return {sourceId:record[0],orientation:record.slice(1),
    stopSource:campus?'nalanda-campus-model.mjs':'featured-guides-en.mjs',
    localGeometry:campus?'nalanda-campus-model.mjs':id==='DG-25'?'bodh-gaya-garden.mjs':id==='DG-30'?'tushita-forest.mjs':id==='DG-24'?'buddha-museum-axis.mjs':id==='DG-59'?'tongdosa-courts.mjs':id==='DG-57'?'songgwangsa-valley.mjs':id==='DG-52'?'koyasan-garan.mjs':id==='DG-23'?'dharma-drum-fayin.mjs':id==='DG-61'?'plum-village-hamlets.mjs':id==='DG-71'?'deer-park-canyon.mjs':walk?'first-visit.mjs':null,
    planSource:campus?'vmis-nalanda-labelled-plan':null,
    measuredRoute:null, surveyedElevation:null, measuredFacade:null,
    boundary:walk ? ['场景可以步行。台地、墙体或门洞采用示意尺寸，尚缺对应的实测路线、高程与立面。',
      'The scene supports walking. Terraces, walls or thresholds use interpretive dimensions. The measured route, elevations and facades are pending.'] :
      ['此站提供文字观察。对应版本的场景几何、路径测绘、高程及建筑或地标碰撞资料待补。',
       'This site provides written observations. Its scene geometry, measured alignment, elevations and landmark collision data are pending.']};
}
