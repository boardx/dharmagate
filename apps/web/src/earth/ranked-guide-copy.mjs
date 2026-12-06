import {secondFiveEvidence} from './second-five-evidence.mjs';

// Area descriptions correspond to the ordered stop lists in featured-guides-en.
export const rankedGuideZh={
  'DG-01':['沿山麓、山腰和金顶三个片区观察峨眉山。',{foothill:'山麓林缘小径通往前庭。路线是原创示意。','mid-slope':'沿万年寺附近的山腰林道，观察转弯和入寺小径。',summit:'从山脊眺望处走向金顶观景点，比较场景中的高低变化。'}],
  'DG-23':['沿山坡小径走向法鼓山教育园区。',{'intro-walk':'从山坡观察阶梯与挡土墙，再到教育园区停点。'}],
  'DG-24':['沿佛光山佛陀纪念馆中轴观察两侧建筑，再到大道尽端眺望。',{'intro-walk':'沿开阔的入馆大道，观察中轴和两侧轮廓。'}],
  'DG-25':['由菩提伽耶摩诃菩提寺的花园入口走向菩提树观察点。',{'intro-walk':'以主塔轮廓辨认方向，再观察花园与菩提树的空间关系。'}],
  'DG-30':['沿达兰萨拉兜率禅修中心的林间小径走向研习区。',{'intro-walk':'从林坡的转弯处走向研习和静修区。'}],
  'DG-52':['在高野山伽蓝广场辨认中轴和根本大塔。',{'intro-walk':'沿寺院中轴观察殿堂与广场，再到塔前庭院。步道与建筑为示意。'}],
  'DG-57':['从顺天松广寺溪畔入口走向寺院前庭。',{'intro-walk':'循溪流、桥亭和门庭辨认入寺方向，再观察前院空间。'}],
  'DG-59':['从通度寺的门庭顺序观察前院和佛塔。',{'intro-walk':'沿门庭和前院阅读殿堂、戒坛及佛塔观察点的关系。'}],
  'DG-61':['从法国梅村下村的田缘开始步行，并分别查阅三村的来访信息。',{walk:'沿下村田间小径停步，再查阅来访须知。',upper:'查阅上村位置与来访信息。',new:'查阅新村的官方访客信息。'}],
  'DG-71':['沿加州鹿苑寺谷地小径前行，在经行歇脚处停步。',{'intro-walk':'观察干燥谷地、分散的植被和可停留的位置。'}],
};
const firstFiveAccess={
  'DG-01':['各片区可分别选择。山麓、山腰与金顶之间的实际交通及现场开放情况须另查景区资料。','Choose the foothill, mid-slope and summit areas separately. Check local access and transport between them.'],
  'DG-23':['线上观察点为山坡小径和教育园区。实地参访路线及建筑开放时间请查园方资料。','The observations cover the hillside path and education campus. Check the campus guide for visitor routes and building access.'],
  'DG-52':['线上观察伽蓝广场与大塔外观。建筑内部的参拜时间和入内条件请查寺方资料。','The observations cover the Garan plaza and the pagoda exterior. Check the temple guide for admission and interior visiting hours.'],
  'DG-61':['线上步道取下村田缘样段。上村和新村各有来访入口；请向所到村落核对活动与开放安排。','The walk follows a Lower Hamlet field-edge sample. Upper and New Hamlet have separate visitor information. Check arrangements for the hamlet you plan to visit.'],
  'DG-71':['线上观察谷地路径和经行歇脚处。实际进入寺院与步道的安排请查寺院来访须知。','The observations cover the valley path and meditation pause. Check the monastery’s visitor information for site and trail access.'],
};
export function rankedAccess(site,lang){
  if(!rankedGuideZh[site.id])return '';
  const en=lang==='en';
  const mode=site.walkUrl?(en?'First-person walk and text route.':'可进入第一人称步道，也可阅读文字路线。'):(en?'Text route available.':'可阅读文字观察路线。');
  const scope=secondFiveEvidence[site.id]?.access[lang]||firstFiveAccess[site.id][en?1:0];
  return '<p data-ranked-access><strong>'+(en?'Visit scope':'可达范围')+'</strong> · '+mode+' '+scope+'</p>';
}
