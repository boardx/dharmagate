import {walkTranslationDepth} from './walk-interruptions.mjs';
import {deerParkReading} from './deer-park-reading.mjs';
import {siteStopReading} from './site-stop-reading.mjs';
import {emeiReadingEntry} from '../emei-route-reading.mjs';
import {rankedAccess} from './ranked-guide-copy.mjs';
import {lowerHamletReading} from './plum-village-hamlets.mjs';
import {phaseEvidence} from './nalanda-phases.mjs';
import {componentGroupForStop} from './nalanda-component-evidence.mjs';
import {mapContext} from './entry-actions.mjs';
import {supportsFirstVisit} from './first-visit.mjs';
import {routeEvidence} from './route-evidence.mjs';
import {featuredGuidesEn} from './featured-guides-en.mjs';
import {observationText} from './observation-stops.mjs';
import {eastStops} from './nalanda-east-route.mjs';
import {campusPath,campusStops} from './nalanda-campus-model.mjs';
import {directoryFilters} from './directory-filters.mjs';
import {sourceKinds,siteSources} from './site-evidence.mjs';

// DG-28 also catalogs Rajgir. These records ground the walking campus's
// plan, building register and stop-specific phases.
const campusSourceIds=new Set(['vmis-nalanda-labelled-plan','isro-nalanda-atlas',
  'unesco-nalanda-nomination','asi-nalanda-east-approach','india-gupta-site-3','asi-guide-nalanda']);

const root='/monastery/earth/sites/';
const points={'foothill':'baoguo','mid-slope':'wannian','summit':'huazang'};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function routeStops(id) {
  if (id==='DG-28') return campusStops.map((s,index)=>({area:'campus',index,building:s.building,name:s.name,note:s.note,anchor:'stop-'+s.id}));
  const guide=featuredGuidesEn[id];
  if (!guide) return [];
  return Object.entries(guide.areas).flatMap(([area,details])=>details.stops.map((_,index)=>{
    const zh=observationText(details,index,'zh'), en=observationText(details,index,'en');
    return {area,index,name:[zh[0],en[0]],note:[zh[1],en[1]],anchor:
      supportsFirstVisit(id)?'stop-visit-'+index:'route-'+area+'-'+(index+1)};
  }));
}

function queryFor(lang,filters) {
  const q=new URLSearchParams({lang,view:'text'});
  for (const [name,value] of Object.entries(filters)) if(value) q.set(name,value);
  return q;
}

export function routeNotesHref(id,area,index,lang,filters={}) {
  const q=queryFor(lang,filters);
  q.set('area',area);q.set('stop',String(index+1));
  return root+id+'/route-notes?'+q+'#route-observation';
}

function returnHref(id,stop,lang,filters) {
  const q=queryFor(lang,filters);
  const path=id==='DG-28'?campusPath:root+id;
  if (id==='DG-28' && eastStops.includes(campusStops[stop.index])) q.set('destination','east');
  if (id!=='DG-28') {
    q.set('area',stop.area);q.set('stop',String(stop.index+1));
    if (id==='DG-01') q.set('point',points[stop.area]);
  }
  return path+'?'+q+'#'+stop.anchor;
}

export function renderWalkTextRoute(site,url) {
  const stops=routeStops(site.id);
  if (!stops.length) return null;
  const lang=url.searchParams.get('lang')==='en'?'en':'zh';
  const at=lang==='en'?1:0, tr=(zh,en)=>at?en:zh, filters={...directoryFilters(url),...mapContext(url)};
  const fromSavedRoute=site.id==='DG-28'&&url.searchParams.getAll('from').length===1&&url.searchParams.get('from')==='saved-route';
  const areas=url.searchParams.getAll('area'),numbers=url.searchParams.getAll('stop');
  const selected=(areas.length===1&&numbers.length===1&&stops.find(s=>s.area===areas[0]&&String(s.index+1)===numbers[0])) || stops[0];
  const routeStarts=url.searchParams.getAll('routeStart');
  const routeStart=fromSavedRoute&&(routeStarts.length===1&&campusStops.some(s=>s.id===routeStarts[0])?routeStarts[0]:campusStops[selected.index].id);
  const readingFilters=routeStart?{...filters,from:'saved-route',routeStart}:filters;
  const routeSources=site.id==='DG-28'?siteSources[site.id].filter(source=>campusSourceIds.has(source.id)):siteSources[site.id]||[];
  const sourceLinks=routeSources.map(source=>'<li id="source-'+escape(source.id)+'">'+escape(source.institution)+' · '+
    sourceKinds[source.kind][at]+' · <a href="'+escape(source.href)+'">'+escape(source.title)+'</a></li>').join('');
  const links=stops.map(s=>'<li><a '+(s===selected?'aria-current="step" ':'')+'href="'+
    escape(routeNotesHref(site.id,s.area,s.index,lang,readingFilters))+'">'+escape(s.name[at])+'</a></li>').join('');
  const ordered=stops.indexOf(selected);
  const adjacent=(offset,label)=>{
    const s=stops[ordered+offset];
    return s?'<a data-route-direction="'+(offset<0?'previous':'next')+'" href="'+escape(routeNotesHref(site.id,s.area,s.index,lang,readingFilters))+'">'+label+' · '+escape(s.name[at])+'</a>':'';
  };
  const sequence=site.id==='DG-28'?'':'<nav aria-label="'+tr('按参访顺序阅读','Read in visiting order')+'">'+adjacent(-1,tr('上一观察点','Previous observation'))+adjacent(1,tr('下一观察点','Next observation'))+'</nav>';
  const title=site.id==='DG-28'?tr('那烂陀古代校园','Ancient Nalanda campus'):(at?site.english:site.name);
  const evidence=routeEvidence(site.id);
  const primary=siteSources[site.id].find(source=>source.id===evidence.sourceId);
  // The notes stay script-free. A translation can name its public distance in
  // history; pose, graphics settings and the entry key stay on the tab.
  const depth=walkTranslationDepth(url);
  const translate=routeNotesHref(site.id,selected.area,selected.index,at?'zh':'en',readingFilters);
  const alternate=site.walkUrl&&Number.isSafeInteger(depth+1)?translate.replace('#','&translated='+(depth+1)+'#'):translate;
  const stopHref=returnHref(site.id,selected,lang,filters);
  const back=site.walkUrl&&depth?stopHref.replace('#','&translated='+depth+'#'):stopHref;
  const campus=site.id==='DG-28';
  const evidenceBase=(campus?campusPath:root+site.id)+'?'+queryFor(lang,filters);
  const evidenceSections=campus?[
    ['campus-buildings',tr('总图与建物编号','Plan and building numbers')],
    ['campus-survey',tr('地形与测绘登记','Terrain and survey register')],
    ['components',tr('墙体、开口与复原依据','Walls, openings and reconstruction evidence')],
  ]:[
    ['walk-evidence-map',tr('底图与定位','Map and reference point')],
    ['walk-evidence-path',tr('步道线路','Path alignment')],
    ['walk-evidence-terrain',tr('地形与高差','Terrain and elevation')],
    ['walk-evidence-outline',tr('建筑轮廓','Building outlines')],
    ['walk-evidence-height',tr('高度与量测','Heights and measurements')],
  ];
  const fieldLinks=evidenceSections.map(([id,title])=>'<a data-geometry-reference="'+id+'" href="'+escape(evidenceBase+'#'+id)+'">'+title+'</a>').join(' ');
  const station=site.id==='DG-28' ? campusStops[selected.index] : null;
  const observationId=station?.id;
  const savedNav=routeStart?'<a href="/study/world-route#saved-'+routeStart+'">'+
    tr('返回我的收藏路线','Return to my saved route')+'</a><a href="/study/world-route#route-reflection">'+
    tr('写下私人反思','Write a private reflection')+'</a>':'';
  const registerLink=station?'<p><a data-stop-building-record href="'+escape(campusPath+'?'+queryFor(lang,filters)+'#nalanda-building-'+station.building)+'">'+tr('查阅建物登记、平面出处与复原范围','Read the building record, plan sources and reconstruction scope')+' · '+station.building+'</a></p>':'';
  const group=componentGroupForStop(observationId);
  const componentLink=group?'<p><a data-component-notes href="'+escape(campusPath+'?'+queryFor(lang,filters)+'&sourceStop='+observationId+'#components-'+group)+'">'+tr('查阅本站构件依据与素材使用','Read the component evidence and material use for this stop')+'</a></p>':'';
  return `<!doctype html><html lang="${at?'en':'zh-CN'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · ${escape(selected.name[at])}</title>
<style>body{margin:0;background:#f5f2e9;color:#203a30;font:1.1rem/1.7 system-ui,sans-serif}main{max-width:48rem;margin:auto;padding:2rem 1rem}nav{display:flex;gap:1rem;flex-wrap:wrap}a{color:#214c37;overflow-wrap:anywhere;display:inline-block;padding:.3rem 0}:focus-visible{outline:3px solid #765720;outline-offset:3px}h1,h2{font-family:serif;line-height:1.3}h1{overflow-wrap:anywhere}[aria-current]{font-weight:bold}</style></head>
<body><main><nav>${savedNav}<a data-return-stop href="${escape(back)}">${(site.walkUrl?tr('返回步行预览的观察位置','Return to the observation in the walking preview'):tr('回到路线中的观察位置','Return to this stop on the route'))}</a><a href="${escape(alternate)}">${tr('English','中文')}</a></nav>
<h1>${escape(title)}</h1><section aria-labelledby="route-observation"><h2 tabindex="-1" id="route-observation">${escape(selected.name[at])}</h2>
<p>${escape(selected.note[at])}</p>${station?.source?'<p><a href="'+escape(station.source.url)+'">'+escape(station.source.label[at])+'</a></p>':''}${site.id==='DG-71'&&selected.index===1?deerParkReading(lang):''}${siteStopReading(site.id,selected.area,lang,selected.index)}${rankedAccess(site,lang)}${site.id==='DG-01'?emeiReadingEntry(routeNotesHref(site.id,selected.area,selected.index,lang,filters),lang):''}${sequence}${observationId?phaseEvidence(observationId,lang,id=>siteSources[site.id].find(s=>s.id===id).href):''}</section><h2>${tr('路线观察点','Route stops')}</h2><ol>${links}</ol>
${site.id==='DG-61'&&selected.area==='walk'?lowerHamletReading(lang,selected.index):''}
<h2>${tr('观察资料出处','Sources for this route')}</h2><p>${tr('观察说明为原创导览。下列资料说明地点背景；路线的地形、尺寸及现场通行情况仍需分别核实。','The observation notes are original interpretations. The sources describe the place. Terrain, dimensions and on-site access require separate verification.')}</p>
<p>${escape(evidence.orientation[at])} <a href="${escape(primary.href)}">${escape(primary.title)}</a></p>
<p>${escape(evidence.boundary[at])}</p><nav aria-label="${tr('步道建模依据','Walking model evidence')}">${fieldLinks}</nav><ul id="route-sources">${sourceLinks}</ul>${componentLink}${registerLink}</main></body></html>`;
}
