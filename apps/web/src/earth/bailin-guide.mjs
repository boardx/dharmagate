import {templeArchiveStops} from './temple-archive-stops.mjs';
export const bailinPosition={latitude:37.74825,longitude:114.77835,sourceId:'bailin-osm'};
export const bailinSources=[
  {id:'bailin-monastery',kind:'monastery-official',institution:'柏林禅寺',title:'柏林禅寺简介',href:'https://www.bailinsi.net/index.php/home/wsbl/wsblxq/type_id/5/id/42.html'},
  {id:'bailin-pagoda',kind:'heritage-record',institution:'赵县人民政府',title:'柏林寺塔',href:'https://www.zhaoxian.gov.cn/columns/7558c04f-250e-4c72-a91c-425e1b5a8a17/202306/26/c060d81a-02b8-4b5d-a9d1-07d50bd6cd7f.html'},
  {id:'bailin-register',kind:'institutional-inventory',institution:'河北省文物局',title:'河北省第一至八批全国重点文物保护单位名单 · 柏林寺塔',href:'https://wenwu.hebei.gov.cn/system/2023/10/16/030257946.shtml'},
  {id:'bailin-osm',kind:'community-map',institution:'Mapcarta · © OpenStreetMap contributors',title:'Bailin Monastery · OSM way 564844526',href:'https://mapcarta.com/W564844526'}
];
export const bailinIntro={sourceId:'bailin-monastery',zh:'柏林禅寺位于河北赵县县城东南。寺方记载晚唐从谂禅师曾驻锡于此。两站文字导览分别介绍院内古塔与近现代复建的殿堂。',en:'Bailin Monastery lies in the southeast of the county seat of Zhao County, Hebei. The monastery records that Chan master Congshen lived here in the late Tang period. This guide distinguishes its historic pagoda from the halls of the modern rebuilding.'};
const stops=[
  {key:'pagoda',name:['真际禅师塔','Zhenji Chan Master Pagoda'],source:'bailin-pagoda',line:'0848c07',
   note:['赵县的文物资料将院内此塔断代为1330年。塔平面八角，共七级。河北省全国重点文物保护单位名录以「柏林寺塔」登记这处古建筑。','The county dates the pagoda inside the monastery to 1330. It has an octagonal plan and seven tiers. Hebei’s protected heritage list records it under the name Bailin Temple Pagoda.']},
  {key:'hall',name:['普光明殿与近现代复建','Puguangming Hall and the modern rebuilding'],source:'bailin-monastery',line:'0848c15',
   note:['寺方将普光明殿落成记在1992年，并记载万佛楼于2003年举行落成典礼。两栋建筑可用来理解寺院近现代复建的时间顺序。','The monastery records the completion of Puguangming Hall in 1992 and the dedication of the Hall of Ten Thousand Buddhas in 2003. These dates help place the halls within the modern rebuilding of the monastery.']}
];
export function bailinGuide(lang){
  return templeArchiveStops(lang,{id:'bailin',title:['柏林禅寺 · 两站文字导览','Bailin Monastery · two-stop text guide'],coordinateSource:'bailin-osm',sourceLabel:['本段出处','Source for this stop'],stops});
}
