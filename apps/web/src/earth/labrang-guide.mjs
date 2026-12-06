import {templeArchiveStops} from './temple-archive-stops.mjs';
export const labrangPosition={latitude:35.19391,longitude:102.50704,sourceId:'labrang-osm'};
export const labrangSources=[
  {id:'labrang-county',institution:'夏河县人民政府',kind:'institutional-overview',title:'拉卜楞寺',href:'https://www.xiahe.gov.cn/info/1166/41386.htm'},
  {id:'labrang-gazetteer',institution:'甘肃省地方史志办公室',kind:'heritage-record',title:'夏河县志 · 概述第七页',href:'https://www.gsdfszw.org.cn/gsxz/gnzzzzz_279/xhx/201708/P020171013388964399892.pdf'},
  {id:'labrang-osm',institution:'Mapcarta · © OpenStreetMap contributors',kind:'community-map',title:'Labrang Monastery · OSM way 403020658',href:'https://mapcarta.com/W403020658'}
];
export const labrangIntro={sourceId:'labrang-gazetteer',zh:'甘肃夏河的拉卜楞寺始建于1709年，是藏传佛教格鲁派寺院。文字导览分为学院与地形两站：先了解寺院的研习传统，再从方志中辨认山坡与河边的空间层次。',en:'Founded in 1709 in Xiahe, Gansu, Labrang is a monastery of the Gelug school of Tibetan Buddhism. This two-stop text guide introduces its colleges and then follows the county gazetteer’s description of its hillside setting.'};
const stops=[
 {key:'colleges',name:['六大学院','The six colleges'],source:'labrang-gazetteer',line:'0848c07',
  note:['《夏河县志》列出闻思、下续部、上续部、医学、时轮及喜金刚六大学院。这里的学院名用于理解寺院教育。另页经文是本站提供的汉译延伸阅读。','The county gazetteer lists six colleges: Buddhist studies, Lower Tantra, Upper Tantra, medicine, Kālacakra and Hevajra. Their names introduce the monastery’s educational traditions. The linked passage is an independent reading in Chinese.']},
 {key:'slope',name:['从山坡到河边','From hillside to river'],source:'labrang-gazetteer',line:'0848c15',
  note:['《夏河县志》记述寺院由山坡向河边展开。闻思学院、弥勒佛殿等主体建筑位于靠山的高处，周围分布较低的僧舍。可按高低关系读这段方志，现场路线与殿内准入待核。','The Xiahe county gazetteer describes the grounds descending from the hillside towards the river. The Buddhist studies college and Maitreya Hall stand on higher ground, with lower monastic residences around them. The description gives relative elevation; paths and hall access still require verification.']}
];
export function labrangGuide(lang){
 return templeArchiveStops(lang,{id:'labrang',title:['拉卜楞寺 · 两站文字导览','Labrang Monastery · two-stop text guide'],coordinateSource:'labrang-osm',sourceLabel:['本段出处','Source for this stop'],stops});
}
