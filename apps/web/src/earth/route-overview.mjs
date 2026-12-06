import {firstVisitLayout} from './first-visit.mjs';
import {campusStops} from './nalanda-campus-model.mjs';

// Median seconds from three 390×844 software-WebGL keyboard walks per route.
// Reproduce with tools/cloud-practice/measure_route_duration.py.
const seconds={foothill:6.67,'mid-slope':6.67,summit:6.66,campus:21.37};
export function routeOverview(area,lang) {
  const en=lang==='en', pick=(zh,english)=>en?english:zh;
  const campus=area==='campus';
  const stops=campus?campusStops:firstVisitLayout('DG-01',area).stops;
  const start=campus?pick('南入口','South entrance'):pick('片区步道入口','Area path entrance');
  const end=(campus?stops.find(s=>s.id==='temple-14'):stops.at(-1)).name[en?1:0];
  const scope=campus?pick('三号大塔、M9 庭院、回廊、示例僧房和十四号佛殿。',
    'Temple 3, the M9 courtyard, gallery, example cell and Temple 14.'):
    pick('从入口沿原创示意步道经过两处路标：','The schematic path passes two signs: ')+stops.map(s=>s.name[en?1:0]).join(pick('、',', '))+pick('。','.');
  return '<dl data-route-overview="'+area+'"><dt>'+pick('起点','Start')+'</dt><dd>'+start+'</dd><dt>'+
    pick('终点','Finish')+'</dt><dd>'+end+'</dd><dt>'+pick('可走范围','Walkable area')+'</dt><dd>'+scope+
    '</dd><dt>'+pick('预计连续步行','Estimated continuous walking time')+'</dt><dd>'+pick('约 ','About ')+
    Math.round(seconds[area])+pick(' 秒',' seconds')+'</dd></dl>';
}
export function timingConditions(lang) {
  return lang==='en'?'Median of three continuous keyboard walks at 390 × 844 and the default walking speed. Timing starts with the first movement after loading and ends at the last sign. Reading stops add time.':
    '以 390 × 844 视口、默认速度连续键盘试走三次，取中位数。从加载完成后首次移动计至末站，停下阅读另计。';
}
