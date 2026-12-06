import {templeArchiveStops} from './temple-archive-stops.mjs';
// Community point for the temple listing, with no surveyed entrance or building footprint.
export const guoqingPosition={longitude:121.04348,latitude:29.17287,sourceId:'guoqing-osm'};
export const guoqingSources=[
  {id:'guoqing-scenic',institution:'台州史志网',kind:'heritage-record',title:'第五节 天台景区 · 国清寺',href:'https://tzsz.zjtz.gov.cn/art/2018/12/13/art_1229209654_54440085.html'},
  {id:'guoqing-protection',institution:'天台县志 · 台州史志网',kind:'heritage-record',title:'第三节 文物保护单位 · 国清寺',href:'https://tzsz.zjtz.gov.cn/art/2019/8/16/art_1229210283_54438148.html'},
  {id:'guoqing-tourism',institution:'天台山旅游风景区',kind:'visitor-guide',title:'天台山景区官方网站',href:'https://www.ttsly.com.cn/'},
  {id:'guoqing-osm',institution:'Mapcarta · © OpenStreetMap contributors',kind:'community-map',title:'Guoqing Temple · OSM node 4186858813',href:'https://mapcarta.com/N4186858813'}
];
export const guoqingIntro={sourceId:'guoqing-scenic',zh:'国清寺位于浙江天台山南麓。寺院始建于隋代，今天的主要殿宇多为清代重建。这份文字导览覆盖寺南砖塔与寺院中轴。',en:'Guoqing Temple lies at the southern foot of Mount Tiantai in Zhejiang. The monastery dates to the Sui dynasty. Its main surviving halls were largely rebuilt in the Qing period. This text guide covers the brick pagoda south of the temple and the central axis.'};
export function guoqingGuide(lang){
  const stops=[
    {key:'pagoda',name:['寺南砖塔','Brick pagoda south of the temple'],source:'guoqing-protection',
     note:['县志记载寺南砖塔始建于隋代、重建于宋代，塔身为六面九层。可先将这处寺外遗存与寺内殿堂区分开。','The county gazetteer identifies a six-sided, nine-storey brick pagoda south of the temple. Founded in the Sui period and rebuilt in the Song period, it stands outside the hall complex.'],line:'0848c08'},
    {key:'axis',name:['寺院中轴','Central axis of the monastery'],source:'guoqing-scenic',
     note:['方志由南向北列出弥勒殿、雨花殿、大雄宝殿、药师殿和观音殿。按这一顺序读建筑名称，可把握寺院的纵向布局。','The local history lists five halls on the central axis from south to north: Maitreya, Yuhua, Mahavira, Medicine Buddha and Guanyin. Their order helps explain how the buildings are arranged.'],line:'0848c15'}
  ];
  return templeArchiveStops(lang,{id:'guoqing',title:['国清寺 · 两站文字导览','Guoqing Temple · two-stop text guide'],coordinateSource:'guoqing-osm',sourceLabel:['方志出处','Gazetteer source'],stops});
}
