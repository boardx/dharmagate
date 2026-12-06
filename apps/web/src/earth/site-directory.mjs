import {routeSourcesPanel} from './cartographic-routes.mjs';
import {khadroGuide,khadroPassage} from './khadro-reading.mjs';
import {zulaiGuide,zulaiPassage} from './zulai-guide.mjs';
import {birkenGuide,birkenPassage} from './birken-reading.mjs';
import {barreGuide,barrePassage} from './barre-ims-reading.mjs';
import {newportGuide,newportPassage} from './newport-reading.mjs';
import {talmageGuide,talmagePassage} from './talmage-reading.mjs';
import {oselingGuide,oselingPassage} from './oseling-reading.mjs';
import {pomaiaGuide,pomaiaPassage} from './pomaia-reading.mjs';
import {frohnauGuide,frohnauPassage} from './frohnau-reading.mjs';
import {samyelingGuide,samyelingPassage} from './samyeling-reading.mjs';
import {haeinsaGuide,haeinsaPassage} from './haeinsa-reading.mjs';
import {hieiGuide,hieiPassage} from './hiei-guide.mjs';
import {kenchojiGuide,kenchojiPassage} from './kenchoji-reading.mjs';
import {manpukujiGuide,manpukujiPassage} from './manpukuji-reading.mjs';
import {amaravatiGuide,amaravatiPassage} from './amaravati-reading.mjs';
import {sarnathGuide,sarnathPassage} from './sarnath-guide.mjs';
import {hermitageGuide,hermitagePassage} from './suan-mokkh-reading.mjs';
import {baganGuide,baganPassage} from './bagan-reading.mjs';
import {tamWuaGuide,tamWuaPassage} from './tam-wua-reading.mjs';
import {nissaranaGuide,nissaranaPassage} from './nissarana-reading.mjs';
import {boudhaGuide,boudhaPassage} from './boudha-reading.mjs';
import {kushinagarGuide,kushinagarPassage} from './kushinagar-reading.mjs';
import {lhasaGuide,lhasaPassage} from './lhasa-reading.mjs';
import {jinghongGuide,jinghongPassage} from './jinghong-reading.mjs';
import {anuradhapuraGuide,anuradhapuraPassage} from './anuradhapura-reading.mjs';
import {umongGuide,umongPassage} from './umong-reading.mjs';
import {ayutthayaGuide,ayutthayaPassage} from './ayutthaya-reading.mjs';
import {qixiaGuide,qixiaPassage} from './qixia-reading.mjs';
import {nanhuaGuide,nanhuaPassage} from './nanhua-reading.mjs';
import {huangmeiGuide,huangmeiPassage} from './huangmei-reading.mjs';
import {donglinGuide,donglinPassage} from './donglin-reading.mjs';
import {towerView,towerQuery,zhongnanTower} from './zhongnan-towers.mjs';
import {zhongnanGuide,zhongnanReading,zhongnanPassage,zhongnanStop,zhongnanVisit} from './zhongnan-guide.mjs';
import {bodhGayaGuide,bodhGayaPassage} from './bodh-gaya-reading.mjs';
import {museumVisit,museumPassage} from './fo-guang-reading.mjs';
import {lumbiniMonastic,lumbiniSacred} from './lumbini-reading.mjs';
import {rajgirTrail,rajgirTrailView} from './rajgir-trail.mjs';
import {rajgirReadingOrigin} from './rajgir-landmarks.mjs';
import {biharGuides,biharReading,biharPassage} from './bihar-site-guide.mjs';
import {pujiGuide} from './puji-guide.mjs';
import {emeiPlaceRecords,renderEmeiPlaceRecord} from './emei-place-records.mjs';
import {siteStopReading} from './site-stop-reading.mjs';
import {deerParkReading} from './deer-park-reading.mjs';
import {firstFiveEvidence,firstFiveCheckedOn} from './first-five-evidence.mjs';
import {koyasanReading} from './koyasan-garan.mjs';
import {siteMarkerInfo} from './site-marker-kind.mjs';
import {regionalReviewHtml} from './regional-position-review.mjs';
import {directorySceneScope} from './directory-scene-scope.mjs';
import {rankedGuideZh,rankedAccess} from './ranked-guide-copy.mjs';
import {renderSecondFiveEvidence,renderWalkFieldEvidence} from './second-five-evidence.mjs';
import {emeiRegions,emeiMountainMap} from './emei-region.mjs';
import {nanachatGuide,nanachatPassage} from './nanachat-reading.mjs';
import {baodingshanGuide,baodingshanPassage} from './baodingshan-reading.mjs';
import {xuedouGuide,xuedouPassage} from './xuedou-reading.mjs';
import {walkTouchStyle} from './walk-tutorial.mjs';
import {routeOverview,timingConditions} from './route-overview.mjs';
import {sitePrimaryAction,mapContext,mapReturnHref} from './entry-actions.mjs';
import {routeStops,routeNotesHref} from './walk-text-route.mjs';
import {firstVisitSection,supportsFirstVisit} from './first-visit.mjs';
import {jetavanaGuide,jetavanaPassage} from './jetavana-reading.mjs';
import {kandyGuide,kandyPassage} from './kandy-reading.mjs';
import {mahasiGuide,mahasiPassage} from './mahasi-reading.mjs';
import {dhagpoGuide,dhagpoPassage} from './dhagpo-reading.mjs';
import {observationPath, observationText, readObservation} from './observation-stops.mjs';
import {regions, contentTypes, walkStatuses, ranks, directoryFilters} from './directory-filters.mjs';
import {sites, emeiPlaces, rankedSiteIds} from './site-directory-data.mjs';
import {featuredGuidesEn} from './featured-guides-en.mjs';
import {lowerHamletReading} from './plum-village-hamlets.mjs';
import {labrangGuide} from './labrang-guide.mjs';
import {bailinGuide} from './bailin-guide.mjs';
import {guoqingGuide} from './guoqing-guide.mjs';
import {siteSources, sourceKinds, locationStatus, guideLanguages, siteIntroductions} from './site-evidence.mjs';
import {isGuideTextView} from './guide-text-navigation.mjs';

import {wutaiGuide} from './wutai-guide.mjs';

import {yunjuGuide} from './yunju-guide.mjs';

import {taktsangGuide} from './taktsang-guide.mjs';
import {ngongPingGuide} from './ngong-ping-guide.mjs';

export const earthDirectoryPath = '/monastery/earth';
const sitePrefix = earthDirectoryPath + '/sites/';
const sitesById = new Map(sites.map(site => [site.id, site]));
const temples = [
  ['baoguo', '报国寺', 'Baoguo Temple'], ['wannian', '万年寺', 'Wannian Temple'],
  ['huazang', '金顶华藏寺', 'Huazang Temple at the Golden Summit'],
];
const escape = text => String(text).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[c]);
function normalize(text) {
  return text.normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '')
    .replace(/[‘’]/gu, "'").replace(/[‐‑‒–—−]/gu, '-')
    .replace(/\bdg[\s-]?(\d{1,2})\b/gu, (_, digits) => 'dg-' + digits.padStart(2, '0'));
}

export function findDirectorySite(path) {
  return path.startsWith(sitePrefix) ? sitesById.get(path.slice(sitePrefix.length)) : undefined;
}

function directoryUrl(path, lang, textView, filters = {}, anchor = '') {
  const query = new URLSearchParams({lang});
  if (textView) query.set('view', 'text');
  for (const key of ['q', 'region', 'content', 'walk', 'rank']) if (filters[key]) query.set(key, filters[key]);
  return escape(path + '?' + query + anchor);
}

function matchingSites(filters, candidates=sites) {
  const terms = normalize(filters.q||'').split(/\s+/u).filter(Boolean);
  return candidates.filter(site => {
    if (filters.region && filters.region !== site.region) return false;
    if (filters.content && filters.content !== (guideLanguages(site.id,featuredGuidesEn[site.id]).length ? 'guide' : 'directory')) return false;
    if (filters.rank === 'top10' && !rankedSiteIds.has(site.id)) return false;
    // A text guide or a historical scene record does not establish a runnable walk.
    if (filters.walk && filters.walk !== (site.walkUrl ? 'available' : 'unknown')) return false;
    const fields = [site.id, site.name, site.english, ...regions.get(site.region)];
    if (site.id === 'DG-01') {
      for (const place of emeiPlaces) {
        fields.push(place.id, place.name);
        const record=emeiPlaceRecords[place.id];
        if(record)fields.push(record.english,...record.names);
      }
      for (const temple of temples) fields.push(...temple);
    }
    const searchable = normalize(fields.join(' '));
    return terms.every(term => searchable.includes(term));
  });
}

function scopeFor(site,lang,link){
  const archiveAnchor={'DG-06':'#guoqing-route','DG-13':'#bailin-route','DG-20':'#labrang-route'}[site.id];
  const stop=routeStops(site.id)[0];
  return directorySceneScope(site,{lang,link,ranked:rankedSiteIds.has(site.id),sourceIds:(siteSources[site.id]||[]).map(s=>s.id),
    textRoute:stop?escape(routeNotesHref(site.id,stop.area,stop.index,lang)):archiveAnchor?link(sitePrefix+site.id,lang,archiveAnchor):null});
}

function markerLabel(site,en){
  const {kind,label}=siteMarkerInfo(site.id,en);
  return '<span data-marker-kind="'+kind+'">'+label+'</span>';
}
function listContent({en, tr, filters, link, lang, textView}) {
  const matches = matchingSites(filters);
  const mapped = matches.filter(site=>locationStatus(site.position)==='source-referenced').length;
  const select = (key, label, options) => {
    const values = [...options].map(([value, names]) =>
      '<option value="' + value + '"' + (filters[key] === value ? ' selected' : '') + '>' + names[en ? 1 : 0] + '</option>');
    return '<label>' + label + '<select name="' + key + '"><option value="">' + tr('全部', 'All') +
      '</option>' + values.join('') + '</select></label>';
  };
  const entries = matches.map(site => {
    const action=sitePrimaryAction(site.id,en),detail=scopeFor(site,lang,link).extra;
    return '<li id="' + site.id + '"><a data-site-primary href="' + link(action.path,lang,action.anchor) + '">' +
      site.id + ' · ' + escape(en ? site.english : site.name) + ' · <strong>' + action.label +
      '</strong></a> <span class="region">' + regions.get(site.region)[en ? 1 : 0] + '</span> · '+markerLabel(site,en)+(detail?' '+detail:'')+
      (site.id==='DG-28'?' <a data-rajgir-entry href="'+link(sitePrefix+site.id,lang,'#rajgir-index')+'">'+tr('王舍城五处古迹','Five monuments at Rajgir')+'</a> <a data-site-archive href="'+link(sitePrefix+site.id)+'">'+tr('地点档案','Site archive')+'</a>':'')+' <a aria-describedby="directory-steward-duty" data-steward-site="'+site.id+'" href="'+link(sitePrefix+site.id+'/steward')+'">'+
      tr('主理人申请','Steward application')+'</a></li>';
  });
  return `<form action="${earthDirectoryPath}" method="get" data-earth-filters role="search" autocomplete="off"><input type="hidden" name="lang" value="${lang}">
${textView ? '<input type="hidden" name="view" value="text">' : ''}
<label>${tr('道场名称或编号', 'Place name or ID')}<input type="search" id="q" name="q" maxlength="120" value="${escape(filters.q)}"></label>
${select('region', tr('地区', 'Region'), regions)}${select('content', tr('内容', 'Content'), contentTypes)}
${select('walk', tr('漫游', 'Walk'), walkStatuses)}${select('rank', tr('推荐范围', 'Ranking'), ranks)}
<button>${tr('查找道场', 'Find sites')}</button></form>
<p role="status" aria-live="polite" aria-atomic="true" id="directory-status">${tr('找到 ' + matches.length + ' 处道场，共 ' + sites.length + ' 处。', matches.length + ' of ' + sites.length + ' sites.')} ${tr('可定位 '+mapped+' 处，待定位 '+(matches.length-mapped)+' 处。',mapped+' mapped, '+(matches.length-mapped)+' unlocated.')}</p>
<div id="directory-results">
${matches.length ? '<p id="directory-steward-duty">'+tr('主理人协助核对地点资料及出处，申请由运营人员审核。','Stewards check site records and sources. The operations team reviews applications.')+'</p>' : ''}
${Object.values(filters).some(Boolean) ? '<a href="' + directoryUrl(earthDirectoryPath, lang, textView, {}, '#q') + '">' + tr('清除筛选', 'Clear filters') + '</a>' : ''}
${entries.length ? '<ul>' + entries.join('') + '</ul>' : '<p>' + tr('可以换一个地名或清除筛选。', 'Try another name or clear the filters.') + '</p>'}</div>`;
}

import {xiengThongGuide,xiengThongPassage} from './xieng-thong-guide.mjs';
import {bayonGuide,bayonPassage} from './bayon-reading.mjs';
import {tuhieuGuide,tuhieuPassage} from './tuhieu-reading.mjs';

import {yentuGuide,yentuPassage} from './yentu-reading.mjs';
import {borobudurGuide,borobudurPassage} from './borobudur-guide.mjs';
import {brighthillGuide,brighthillPassage} from './brighthill-reading.mjs';

import {bodhinyanaGuide,bodhinyanaPassage} from './bodhinyana-reading.mjs';
import {stokesGuide,stokesPassage} from './stokes-reading.mjs';
import {nanhuaZaGuide,nanhuaZaPassage} from './nanhuaZa-reading.mjs';
import {garugaGuide,garugaPassage} from './garuga-reading.mjs';

const siteReadings = {
  'DG-77':{key:'bodhinyana-alms',anchor:'bodhinyana-reading',guide:bodhinyanaGuide,passage:bodhinyanaPassage},
  'DG-79': {key:'giving',anchor:'stokes-reading',guide:stokesGuide,passage:stokesPassage},
  'DG-80':{key:'nanhuaZa-giving',anchor:'nanhuaZa-reading',guide:nanhuaZaGuide,passage:nanhuaZaPassage},
  'DG-81':{key:'garuga-metta',anchor:'garuga-reading',guide:garugaGuide,passage:garugaPassage},
  'DG-76':{key:'khadro-honour',anchor:'khadro-reading',guide:khadroGuide,passage:khadroPassage},
  'DG-75': {key:'medicine-buddha-vow',anchor:'zulai-reading',guide:zulaiGuide,passage:zulaiPassage},
  'DG-74':{key:'metta',anchor:'birken-verses',guide:birkenGuide,passage:birkenPassage},
  'DG-73': {key:'goodwill',anchor:'barre-reading',guide:barreGuide,passage:barrePassage},
  'DG-72':{key:'newport-heart',anchor:'newport-reading',guide:newportGuide,passage:newportPassage},
  'DG-69':{key:'talmage-heart',anchor:'talmage-reading',guide:talmageGuide,passage:talmagePassage},
  'DG-67': {key:'medicine-buddha-vow',anchor:'oseling-reading',guide:oselingGuide,passage:oselingPassage},
  'DG-66':{key:'pomaia-heart',anchor:'pomaia-reading',guide:pomaiaGuide,passage:pomaiaPassage},
  'DG-65':{key:'dhp-182',anchor:'frohnau-verse',guide:frohnauGuide,passage:frohnauPassage},
  'DG-64':{key:'samyeling-heart',anchor:'samyeling-reading',guide:samyelingGuide,passage:samyelingPassage},
  'DG-58':{key:'haeinsa-heart',anchor:'haeinsa-reading',guide:haeinsaGuide,passage:haeinsaPassage},
  'DG-56': {key:'never-despising',anchor:'hiei-reading',guide:hieiGuide,passage:hieiPassage},
  'DG-55': {key:'heart',anchor:'kenchoji-reading',guide:kenchojiGuide,passage:kenchojiPassage},
  'DG-54': {key:'meal-reflection',anchor:'manpukuji-reading',guide:manpukujiGuide,passage:manpukujiPassage},
  'DG-63': {key:'metta',anchor:'amaravati-reading',guide:amaravatiGuide,passage:amaravatiPassage},
  'DG-48': {key:'bamboo-forest-verse',anchor:'yentu-reading',guide:yentuGuide,passage:yentuPassage},
  'DG-49': {key:'sudhana-question',anchor:'boro-reading',guide:borobudurGuide,passage:borobudurPassage},
  'DG-51':{key:'brighthill-heart',anchor:'brighthill-reading',guide:brighthillGuide,passage:brighthillPassage},
  'DG-45': {key:'eightfold-path',anchor:'xieng-reading',guide:xiengThongGuide,passage:xiengThongPassage},
  'DG-46':{key:'bayon-change',anchor:'bayon-reading',guide:bayonGuide,passage:bayonPassage},
  'DG-47':{key:'mn118-breath',anchor:'tuhieu-passage',guide:tuhieuGuide,passage:tuhieuPassage},
  'DG-26': {key:'turning-the-wheel',anchor:'sarnath-reading',guide:sarnathGuide,passage:sarnathPassage},
  'DG-40':{key:'suan-breathing',anchor:'suan-reading',guide:hermitageGuide,passage:hermitagePassage},
  'DG-43': {key:'vessantara',anchor:'bagan-reading',guide:baganGuide,passage:baganPassage},
  'DG-41': {key:'comprehension',anchor:'tam-wua-reading',guide:tamWuaGuide,passage:tamWuaPassage},
  'DG-37': {key:'postures',anchor:'nissarana-reading',guide:nissaranaGuide,passage:nissaranaPassage},
  'DG-33': {key:'stupa',anchor:'boudha-reading',guide:boudhaGuide,passage:boudhaPassage},
  'DG-27': {key:'final-instruction',anchor:'kushinagar-reading',guide:kushinagarGuide,passage:kushinagarPassage},
  'DG-19': {key:'kangyur-heart',anchor:'lhasa-reading',guide:lhasaGuide,passage:lhasaPassage},
  'DG-21':{key:'dhp-183',anchor:'jinghong-verse',guide:jinghongGuide,passage:jinghongPassage},
  'DG-35':{key:'dhp-190-192',anchor:'anuradhapura-verses',guide:anuradhapuraGuide,passage:anuradhapuraPassage},
  'DG-38':{key:'dhp-185',anchor:'umong-verse',guide:umongGuide,passage:umongPassage},
  'DG-42':{key:'dhp-194',anchor:'ayutthaya-verse',guide:ayutthayaGuide,passage:ayutthayaPassage},
  'DG-39': {key:'walking-meditation',anchor:'nanachat-reading',guide:nanachatGuide,passage:nanachatPassage},
  'DG-32':lumbiniSacred,
  'DG-09': {key:'huangmei-encounter',anchor:'huangmei-reading',guide:huangmeiGuide,passage:huangmeiPassage},
  'DG-10': {key:'platform',anchor:'nanhua-reading',guide:nanhuaGuide,passage:nanhuaPassage},
  'DG-14': {key:'middle-treatise',anchor:'qixia-reading',guide:qixiaGuide,passage:qixiaPassage},
  'DG-07': {key:'amitabha',anchor:'donglin-reading',guide:donglinGuide,passage:donglinPassage},
  'DG-29': {key:'jetas-grove',anchor:'jetavana-reading',guide:jetavanaGuide,passage:jetavanaPassage},
  'DG-18': {key:'parental-kindness',anchor:'dazu-reading',guide:baodingshanGuide,passage:baodingshanPassage},
  'DG-36': {key:'memorial-stupa',anchor:'kandy-reading',guide:kandyGuide,passage:kandyPassage},
  'DG-16': {key:'maitreya-image',anchor:'xuedou-reading',guide:xuedouGuide,passage:xuedouPassage},
  'DG-44': {key:'four-postures',anchor:'mahasi-reading',guide:mahasiGuide,passage:mahasiPassage},
  'DG-62': {key:'sukhavati-garden',anchor:'dhagpo-reading',guide:dhagpoGuide,passage:dhagpoPassage},
  'DG-24': {key:'heart-sutra',anchor:'fgs-reading',guide:museumVisit,passage:museumPassage},
  'DG-25': {key:'first-awakening',anchor:'gaya-reading',guide:bodhGayaGuide,passage:bodhGayaPassage}
};

function observationReadingBase(base, observation) {
  return base+(observation?'&amp;area='+encodeURIComponent(observation.area)+'&amp;stop='+(observation.index+1):'');
}

function localReadingHref(base, observation, reading) {
  return observationReadingBase(base,observation)+'&amp;reading='+reading.key+'#'+reading.anchor;
}

function siteContent(site, {en, lang, tr, link, filters, returnFilters, textView, observation, point, origin, record, putuoPreview}) {
  const detailPath = sitePrefix + site.id;
  const yunjuEntry=site.id==='DG-12'?'<p><a id="yunju-guide" href="'+link(detailPath)+'&amp;guide=yunju&amp;landmark=gate">'+tr('进入真如禅寺文字导览','Enter the Zhenru Temple guide')+'</a></p>':'';
  const pointQuery=area=>site.id==='DG-01'?'&amp;point='+emeiRegions.find(r=>r.area===area).point:'';
  const stopLink = (area, index) => link(detailPath) + pointQuery(area) + '&amp;area=' + encodeURIComponent(area) + '&amp;stop=' + (index + 1);
  const region = regions.get(site.region)[en ? 1 : 0];
  let html = '<p>' + site.id + ' · ' + region + ' · '+markerLabel(site,en)+'</p><p lang="' + (en ? 'zh-CN' : 'en') + '">' +
    escape(en ? site.name : site.english) + '</p>'+yunjuEntry;
  if(site.id==='DG-04')html+='<p><a id="wutai-guide" href="'+link(detailPath)+'&amp;guide=taihuai&amp;observation=1">'+tr('进入台怀遗产文字导览','Enter the Taihuai heritage guide')+'</a></p>';
  if(site.id==='DG-34')html+='<p><a id="taktsang-guide" href="'+link(detailPath)+'&amp;guide=taktsang&amp;landmark=cliff">'+tr('进入帕罗虎穴寺文字导览','Enter the Taktsang reading guide')+'</a></p>';
  if(site.id==='DG-22')html+='<p><a id="ngong-ping-guide" href="'+link(detailPath)+'&amp;guide=ngong-ping&amp;landmark=halls">'+tr('进入昂坪文字导览','Enter the Ngong Ping guide')+'</a></p>';
  html+=scopeFor(site,lang,link).panel;
  html+=routeSourcesPanel(site.id,en);
  if(site.id==='DG-03') html+=zhongnanGuide(en,link(detailPath));
  if(site.id==='DG-02')html+=pujiGuide(en);
  if(putuoPreview&&site.id==='DG-02')html+='<p><a data-putuo-preview href="'+link(detailPath+'/mechanism-preview')+'">'+tr('进入原创步行机制样板','Enter the original walking prototype')+'</a></p>';
  const textStops=routeStops(site.id);
  if (textStops.length && site.id !== 'DG-28') {
    const areaForPoint={baoguo:'foothill',wannian:'mid-slope',huazang:'summit'};
    const selected=textStops.find(s=>observation ? s.area===observation.area && s.index===observation.index :
      site.id==='DG-01' && s.area===areaForPoint[point]) || textStops[0];
    html+='<p><a id="route-text-link" href="'+escape(routeNotesHref(site.id,selected.area,selected.index,lang,{...filters,...origin}))+'">'+
      tr('文字路线与观察资料','Text route and observation notes')+'</a></p>';
  }
  if(site.id==='DG-01') {
    const areas=['foothill','mid-slope','summit'];
    html+='<section id="visit-areas" tabindex="-1"><h2>'+tr('选择步行片区','Choose a walking area')+'</h2><p>'+
      timingConditions(lang)+'</p>'+emeiMountainMap(point,lang,link(detailPath))+temples.map(([id,zh,english],index)=>'<section><h3>'+tr(zh,english)+'</h3>'+
        routeOverview(areas[index],lang)+'<a data-area-entry="'+id+'" href="'+link(detailPath)+'&amp;point='+id+
        '#first-walk">'+tr('进入此片区','Enter this area')+' · '+tr(zh,english)+'</a></section>').join('')+'</section>';
  }
  if (supportsFirstVisit(site.id)) html+=firstVisitSection(site.id,point,lang,stopLink,
    (next,anchor)=>directoryUrl(sitePrefix+next,lang,textView,filters,anchor),
    (area,index)=>escape(routeNotesHref(site.id,area,index,lang,{...filters,...origin})));
  const reading=siteReadings[site.id];
  if(reading)html+=reading.guide(tr,localReadingHref(link(detailPath),observation,reading));
  if (site.id === 'DG-28') {
    const campus = link(site.walkUrl);
    html+=biharGuides(en,link(detailPath),campus);
    html+=routeOverview('campus',lang)+'<p>'+timingConditions(lang)+'</p>';
    html += '<nav aria-label="' + tr('那烂陀参观方式','Explore Nalanda') + '"><a href="' + campus + '">' +
      tr('进入那烂陀古代校园','Enter the ancient Nalanda campus') + '</a><a href="' + campus + '#plan">' +
      tr('考古平面对照','Compare the archaeological plan') + '</a><a href="'+campus+'#campus-buildings">'+tr('发掘区建物登记','Excavated building register')+'</a><a href="' + campus + '#components">' +
      tr('构件依据与素材使用','Component evidence and material use') + '</a><a href="' + campus + '#visit">' +
      tr('现代参访资料','Visitor information') + '</a></nav>';
  }
  html += '<p id="steward-duty">'+tr('主理人协助核对地点资料及出处，申请由运营人员审核。','Stewards check site records and sources. The operations team reviews applications.')+
    '</p><p><a aria-describedby="steward-duty" data-steward-site="'+site.id+'" href="'+(link(detailPath+'/steward')+(point?'&amp;point='+encodeURIComponent(point):''))+'">'+tr('申请担任此地主理人','Apply to steward this site')+'</a></p>';
  const guide = featuredGuidesEn[site.id];
  if (observation) {
    const {area, index} = observation;
    const localized = observationText(guide.areas[area], index, lang);
    if (localized) {
      const target = observationPath(site.id, area, index, lang, textView);
      html += '<section aria-labelledby="observation-title"><h2 id="observation-title" tabindex="-1">' +
        escape(localized[0]) + '</h2><p id="observation-note">' + escape(localized[1]) + '</p>' +
        (site.id==='DG-61'&&area==='walk'?lowerHamletReading(lang,index):'')+
        (site.id==='DG-52'&&area==='intro-walk'&&index===1?koyasanReading(lang):'')+
        siteStopReading(site.id,area,lang,index)+
        (site.id==='DG-71'&&area==='intro-walk'&&index===1?deerParkReading(lang):'')+
        (site.id==='DG-24'?'<p><a data-fgs-read href="'+localReadingHref(link(detailPath),observation,reading)+'">'+tr('在这个观察点读《心经》','Read the Heart Sutra at this stop')+'</a></p>':'')+
        (site.id==='DG-25'?'<p><a data-gaya-read href="'+localReadingHref(link(detailPath),observation,reading)+'">'+tr('读菩提树下的经文地点','Read the discourse setting beneath the Bodhi tree')+'</a></p>':'')+
        (site.id==='DG-25'&&index===1?'<p data-bodhi-heritage>'+tr('遗产档案将菩提树列在主寺西侧，并将这一处与佛陀觉悟后的第一周相联系。','The heritage record locates the Bodhi Tree west of the main temple and associates this place with the first week following the Buddha’s enlightenment.')+' <a href="#source-gaya-whc">'+tr('阅读世界遗产档案','Read the World Heritage record')+'</a> · <a href="#source-gaya-tourism">'+tr('参访资料','Visitor information')+'</a></p>':'')+
        (site.id==='DG-01'?'<p data-observation-band>'+emeiRegions.find(r=>r.area===area).band[en?1:0]+' · <a href="#emei-region">'+tr('返回山体片区图','Return to the mountain area diagram')+'</a></p>':'')+
        (supportsFirstVisit(site.id)&&!(site.id==='DG-01'&&area==='mid-slope')?'<button hidden type="button" data-observation-walk="'+index+'" data-walk-area="'+escape(area)+'">'+
          tr('在三维步道查看此观察点','Open this observation in the 3D walk')+'</button>':'')+
        '<div data-observation-share><a data-observation-url href="' + escape(target) + '">' +
        tr('观察点固定链接', 'Observation permalink') + '</a></div>' +
        (textView?'':'<a data-observation-text href="'+escape(observationPath(site.id,area,index,lang,true))+'">'+
          tr('阅读本站文字导览','Read this stop in the text guide')+'</a>')+'</section>';
    }
  }
  if(site.id==='DG-08')html+='<section data-shaolin-reading><h2>'+tr('常住院与初祖庵','The Kernel Compound and Chuzu Hermitage')+'</h2><p>'+tr('申遗文件为常住院和初祖庵分别登记中心点。地图入口取常住院；初祖庵登记在北纬34°30′32.37″、东经112°55′46.57″。两点用于辨认建筑群，现场步行通道需另查。','The nomination dossier records separate centres for the Kernel Compound and Chuzu Hermitage. The map marks the Kernel Compound. Chuzu is listed at 34°30′32.37″ N, 112°55′46.57″ E. These points identify the two places. Consult on-site guidance for a walking route.')+' <a href="#source-shaolin-nomination">'+tr('查阅申遗文件坐标表','Read the nomination coordinate table')+'</a></p><p>'+tr('本站延伸阅读选取鸠摩罗什译《金刚般若波罗蜜经》起首。关闭阅读标签页即可返回这份档案。','For further reading, DharmaGate selected the opening of Kumārajīva’s Chinese Diamond Sūtra. Close the reading tab to return to this archive.')+'</p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0235&amp;page=1#T08n0235%3A0748c20">'+tr('阅读原文 · CBETA T08n0235 0748c20（新标签页）','Read in Chinese · CBETA T08n0235 0748c20 (new tab)')+'</a></section>';
  if(site.id==='DG-06')html+=guoqingGuide(lang);
  if(site.id==='DG-13')html+=bailinGuide(lang);
  if(site.id==='DG-20')html+=labrangGuide(lang);
  const intro = record?.intro || siteIntroductions[site.id];
  if (intro) {
    html += '<section aria-labelledby="site-introduction"><h2 id="site-introduction">' +
      tr('认识此地', 'About this place') + '</h2><p>' + escape(en ? intro.en : intro.zh) + '</p><a href="#source-' +
      escape(intro.sourceId) + '">' + tr('介绍所据档案', 'Source for this introduction') + '</a></section>';
  }
  if(site.id==='DG-05')html+='<section data-jiuhua-reading><h2>'+tr('地藏信仰与经典','Reading about Kṣitigarbha')+'</h2><p>'+tr('从《地藏菩萨本愿经》卷上第一品起首阅读。此处是本站选读，地名档案另列于下方。','Read the opening of the first chapter of the Chinese Kṣitigarbha Sūtra. DharmaGate selected this passage. The place records are listed below.')+'</p><a target="_blank" rel="noopener" href="/canon/zh?unit=T13n0412&amp;page=1#T13n0412%3A0777c12">'+tr('阅读原文 · CBETA T13n0412 0777c12（新标签页）','Read in Chinese · CBETA T13n0412 0777c12 (new tab)')+'</a><p>'+tr('关闭阅读标签页，返回九华街档案。','Close the reading tab to return to the Jiuhua Street archive.')+'</p></section>';
  if(record?.intro)html+='<p>'+tr('运营审核 · 更新时间','Operations review · Updated')+' <time datetime="'+escape(intro.updatedAt)+'">'+escape(intro.updatedAt.slice(0,10))+'</time> · '+tr('修订','Revision')+' '+escape(intro.revision)+'</p>';
  if(site.id==='DG-50')html+='<section data-kekloksi-reading><h2>'+tr('从观音铜像读《心经》','From the Guanyin statue to the Heart Sūtra')+'</h2><p>'+tr('槟城旅游资料以 Kuan Yin 称呼寺内铜像。玄奘译《心经》开头用「观自在」称呼这位菩萨。可点入读经页，看看接下来的经句怎样描述般若修行。','Penang’s visitor guide calls the bronze figure Kuan Yin. Xuanzang’s Chinese Heart Sūtra names this bodhisattva Guanzizai (Avalokiteśvara). Read the opening line to see how the text describes the practice of wisdom.')+' <a href="#source-kekloksi-penang">'+tr('查阅地标资料','Consult the landmark record')+'</a></p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c06">'+tr('阅读玄奘译本 · 0848c06（新标签页）','Read Xuanzang’s Chinese text · 0848c06 (new tab)')+'</a><p>'+tr('关闭读经标签页即可回到极乐寺档案。','Close the reading tab to return to the Kek Lok Si archive.')+'</p></section>';
  if(site.id==='DG-60')html+='<section data-erdene-reading><h2>'+tr('从三座殿堂到「三世诸佛」','Three temple halls and the buddhas of the three times')+'</h2><p>'+tr('在申遗平面图上找出西、中、东三殿，再读《心经》里的「三世诸佛」，也就是过去、现在和未来的一切佛。此处选经供延伸阅读；殿堂名称与布局以申遗图为据。','Find the west, middle and east temples on the nomination plan. Then read the Heart Sūtra’s reference to the buddhas of past, present and future. DharmaGate selected the passage for further reading. The nomination plan supplies the hall names and layout.')+' <a href="#source-erdene-plan">'+tr('查看平面图出处','Find the monastery plan')+'</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c16">'+tr('读玄奘汉译 · 0848c16（新标签页）','Read Xuanzang’s Chinese text · 0848c16 (new tab)')+'</a> · <a href="https://84000.co/translation/toh21.pdf">'+tr('84000 德格《甘珠尔》藏本英译 · Toh 21（PDF）','84000 English translation from the Degé Kangyur · Toh 21 (PDF)')+'</a></p><p>'+tr('关闭汉文阅读页即可返回额尔德尼召档案。','Close the Chinese reading tab to return to the Erdene Zuu archive.')+'</p></section>';
  if(site.id==='DG-53')html+='<section data-eiheiji-reading><h2>'+tr('坐禅与诵经的两份读本','Two readings on zazen and chanting')+'</h2><p>'+tr('道元的《普劝坐禅仪》讲述如何坐禅。曹洞宗的诵经集另收《般若心经》。可对读宗门英译与玄奘汉译中讲到心无罣碍的一行。','Dōgen’s Fukan Zazengi gives instructions for sitting. The Sōtō service book also includes the Heart Sūtra. Compare the school’s English version with the line on a mind free of hindrance in Xuanzang’s Chinese translation.')+'</p><p><a href="https://www.sotozen.com/eng/zazen/advice/fukanzanzeng.html">'+tr('道元《普劝坐禅仪》英译','Dōgen’s Fukan Zazengi in English')+'</a> · <a href="https://www.sotozen.com/eng/practice/sutra/pdf/01Texts_For_Sutra-Chanting_Services.pdf">'+tr('曹洞宗诵经集（PDF）','Sōtō service book (PDF)')+'</a></p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c15">'+tr('读玄奘译本「无有恐怖」一行 · 0848c15（新标签页）','Read the Chinese passage on freedom from fear · 0848c15 (new tab)')+'</a><p>'+tr('关闭汉文阅读页可返回永平寺档案。','Close the Chinese reading tab to return to the Eiheiji archive.')+'</p></section>';
  if(site.id==='DG-68')html+='<section data-rikon-reading><h2>'+tr('对读藏汉《心经》','Reading the Heart Sūtra across two editions')+'</h2><p>'+tr('以研究院的图书收藏为起点，本站选取两种不同传本练习对读。在玄奘汉译中找到呼唤舍利子的句子，再到84000根据德格《甘珠尔》所译的英文版查找 Śāradvatīputra。两版各有自己的底本，馆藏资料另见研究院档案。','For a reading exercise inspired by the institute’s library, find the address to 舍利子 in Xuanzang’s Chinese version. Then look for the name Śāradvatīputra in 84000’s English translation from the Degé Kangyur. Each edition identifies its own source.')+'</p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c07">'+tr('读玄奘汉译 · 0848c07（新标签页）','Read Xuanzang’s Chinese text · 0848c07 (new tab)')+'</a> · <a href="https://84000.co/translation/toh21.pdf">'+tr('84000 藏本英译 · Toh 21','84000 translation from Tibetan · Toh 21')+'</a></p><p>'+tr('关闭汉文阅读页即可返回里孔档案。','Close the Chinese reading tab to return to the Rikon archive.')+'</p></section>';
  if(site.id==='DG-70')html+='<section data-tassajara-reading><h2>'+tr('对读禅中心诵本和汉译《心经》','Reading the Zen Center’s chant alongside Xuanzang’s text')+'</h2><p>'+tr('旧金山禅中心的诵本目录列有《心经》。在英文诵本中找到描述诸法空相的一段，再读玄奘译本的「不生不灭」。山中参访安排请另查塔萨哈拉院方资料。','The San Francisco Zen Center chant collection includes the Heart of Great Perfect Wisdom Sutra. Find the passage about the emptiness of all dharmas, then read the corresponding line on neither arising nor ceasing in Xuanzang’s Chinese text.')+'</p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c09">'+tr('读玄奘汉译 · 0848c09（新标签页）','Read Xuanzang’s Chinese text · 0848c09 (new tab)')+'</a> · <a href="https://www.sfzc.org/offerings/establishing-practice/services-sutras-texts-songs/">'+tr('旧金山禅中心诵本目录','San Francisco Zen Center chant collection')+'</a></p><p>'+tr('关闭汉文阅读页即可返回塔萨哈拉档案。','Close the Chinese reading tab to return to the Tassajara archive.')+'</p></section>';
  if(site.id==='DG-78')html+='<section data-nantien-reading><h2>'+tr('从大悲殿观音像读千手千眼之愿','From the Front Shrine to the vow of a thousand hands and eyes')+'</h2><p>'+tr('南天寺的大悲殿供奉多臂观音，寺方另列大悲忏法会与大悲咒的关系。阅读《大悲心陀罗尼经》中观世音发愿利益众生的一段，可对照千手千眼这一形象。','Nan Tien’s Front Shrine houses a many-armed Guanyin. The temple also explains the place of the Great Compassion Dhāraṇī in its repentance service. Read Avalokiteśvara’s vow to benefit living beings and the account of the thousand hands and eyes that follows.')+' <a href="#source-nantien-front">'+tr('查看大悲殿资料','Read about the Front Shrine')+'</a> · <a href="#source-nantien-compassion">'+tr('法会出处','Temple service record')+'</a></p><a target="_blank" rel="noopener" href="/canon/zh?unit=T20n1060&amp;page=1#T20n1060%3A0106c05">'+tr('阅读发愿段 · 大正藏第1060号 0106c05（新标签页）','Read the vow in Chinese · Taishō 1060, 0106c05 (new tab)')+'</a><p>'+tr('关闭读经标签页即可回到南天寺档案。','Close the reading tab to return to the Nan Tien archive.')+'</p></section>';
  if(site.id==='DG-31')html+='<section data-thiksey-reading><h2>'+tr('从弥勒像读弥勒主题经文','Reading about Maitreya')+'</h2><p>'+tr('列城区资料记录寺内有一尊高约15米的弥勒像。本站为此主题选取汉文《佛说观弥勒菩萨上生兜率天经》中佛答优波离的一段。可另查84000从藏文翻译的《弥勒所问》；两部经分别列出。','Leh district records a Maitreya statue about 15 metres tall at the monastery. For related reading, open the Buddha’s reply to Upāli in a Chinese sūtra on Maitreya. A separate work, The Question of Maitreya, is available in 84000’s translation from Tibetan.')+' <a href="#source-thiksey-leh">'+tr('查阅寺院资料','Read the district entry')+'</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T14n0452&amp;page=2#T14n0452%3A0419c14">'+tr('阅读汉文原文 · CBETA T14n0452 0419c14（新标签页）','Read in Chinese · CBETA T14n0452 0419c14 (new tab)')+'</a> · <a href="https://www.84000.co/translation/11bcc3e7-7fe1-4bd2-8f6f-0c72a4b94287">'+tr('84000 · Toh 85《弥勒所问》英译','84000 · Toh 85, The Question of Maitreya (1)')+'</a></p><p>'+tr('关闭汉文阅读标签页即可回到提克西寺档案。','Close the Chinese reading tab to return to the Thiksey archive.')+'</p></section>';
  if(site.id==='DG-17')html+='<section data-jizu-reading><h2>'+tr('华首门的传说与迦叶授衣','The Huashoumen tradition and Kāśyapa’s robe')+'</h2><p>'+tr('地方信仰将华首门与迦叶守衣待弥勒的传说相连。可在《佛说弥勒大成佛经》中读迦叶将僧衣授予弥勒的段落。经文供对照这一叙事，云南山址的辨认可查下方地方研究。','Local tradition connects Huashoumen with Kāśyapa waiting with the robe for Maitreya. Read the Chinese sūtra passage in which Kāśyapa hands the robe to Maitreya. The local study below addresses the association of the tradition with this mountain in Yunnan.')+' <a href="#source-jizu-tradition">'+tr('查阅鸡足山地方研究','Read the study of Mount Jizu')+'</a></p><a target="_blank" rel="noopener" href="/canon/zh?unit=T14n0456&amp;page=4#T14n0456%3A0433b19">'+tr('阅读授衣段 · CBETA T14n0456 0433b19（新标签页）','Read the robe passage in Chinese · CBETA T14n0456 0433b19 (new tab)')+'</a><p>'+tr('关闭阅读标签页可回到鸡足山档案。','Close the reading tab to return to the Mount Jizu archive.')+'</p></section>';
  if(site.id==='DG-15')html+='<section data-lingyin-reading><h2>'+tr('飞来峰的弥勒造像','Maitreya on Feilai Peak')+'</h2><p>'+tr('寺方记录了金光洞外有纪年的弥勒像，以及春淙亭附近的宋代弥勒讲经群像。可先查造像出处，再读本站选取的《佛说观弥勒菩萨上生兜率天经》。经文作为主题延伸，具体造像题名依石刻资料。','The temple records a dated Maitreya carving outside Jinguang Cave and a Song-period preaching group near Chuncong Pavilion. Consult the sculpture record for identification. For related reading, DharmaGate selected a Chinese sūtra on Maitreya’s rebirth in Tuṣita.')+' <a href="#source-lingyin-carvings">'+tr('查阅寺方造像记录','Consult the temple’s sculpture record')+'</a></p><a target="_blank" rel="noopener" href="/canon/zh?unit=T14n0452&amp;page=1#T14n0452%3A0418b06">'+tr('阅读原文 · CBETA T14n0452 0418b06（新标签页）','Read in Chinese · CBETA T14n0452 0418b06 (new tab)')+'</a><p>'+tr('关闭阅读标签页可回到灵隐寺与飞来峰档案。','Close the reading tab to return to the Lingyin and Feilai archive.')+'</p></section>';
  if(site.id==='DG-11')html+='<section data-yunmen-reading><h2>'+tr('读云门文偃的语录','Read the recorded sayings of Yunmen Wenyan')+'</h2><p>'+tr('《云门匡真禅师广录》卷上署守坚集。可从“师上堂”一段起读，也可在阅读器内查看前后文与出版者声明。关闭阅读标签页可回到乳源寺院档案。','The first fascicle of the Extensive Record of Chan Master Yunmen credits Shoujian as compiler. Open the passage beginning with the master addressing the assembly, then read the surrounding lines or consult the publisher’s notice. Close the reading tab to return to the Ruyuan temple archive.')+'</p><a target="_blank" rel="noopener" href="/canon/zh?unit=T47n1988&amp;page=1#T47n1988%3A0545a18">'+tr('阅读语录原文 · CBETA T47n1988 0545a18（新标签页）','Read in Chinese · CBETA T47n1988 0545a18 (new tab)')+'</a></section>';
  if(record?.edits)html+='<p><a href="'+detailPath+'/record-edits">'+tr('主理人资料校正与审阅','Steward corrections and review')+'</a></p>';
  if (site.id === 'DG-01') {
    html += '<h2>' + tr('三寺文字导览', 'Three temple guides') + '</h2><ul>' +
      temples.map(([id, zh, english]) => '<li><a href="' + link(detailPath + '/guide/' + id) +
        '">' + tr(zh, english) + '</a></li>').join('') + '</ul>';
    html += '<details><summary>' + tr('峨眉山文化地点（26 处）', '26 Mount Emei cultural locations') +
      '</summary><p>' + tr('逐项列明已经核对的来源与开放安排；其余地点保留目录原名，登记及通行状态待核。',
        'Individual records identify verified sources and admission arrangements. Other locations retain their recorded Chinese names while registration and access await verification.') +
      '</p><ul>' + emeiPlaces.map(item => '<li id="' + item.id + '">' + item.id + ' · <span lang="zh-CN">' +
        escape(item.name) + '</span>'+renderEmeiPlaceRecord(item,en,link,escape)+'</li>').join('') + '</ul></details>';
  }
  if (Object.values(filters).some(Boolean) &&
      !matchingSites(filters,[site]).length) {
    html += '<p>' + tr('此地点已被当前筛选隐藏。', 'This site is outside the current filters.') + ' <a href="'+directoryUrl(earthDirectoryPath,lang,textView,returnFilters,'#'+site.id)+'">'+tr('调整筛选并定位此道场','Show this site in matching results')+'</a></p>';
  }
  if (guide) {
    html += '<h2>' + tr('参访顺序', 'Visit sequence') + '</h2>'+rankedAccess(site,lang)+'<p>' +
      tr('以下为原创导览的文字摘录，场景和步行路线均为示意。', 'These notes describe an illustrated interpretation of the site.') +
      '</p><div lang="'+lang+'"><p>' + escape(en?guide.summary:rankedGuideZh[site.id][0]) + '</p>';
    for (const [areaId, area] of Object.entries(guide.areas)) {
      html += '<section><p>' + escape(en?area.note:rankedGuideZh[site.id][1][areaId]) + '</p>';
      if (area.stops.length) html += '<ol data-area-sequence="'+areaId+'">' + area.stops.map((stop, i) =>
        '<li id="route-' + areaId + '-' + (i + 1) + '"><strong><a lang="' + lang + '" href="' + stopLink(areaId, i) +
        '">' + escape(observationText(area, i, lang)?.[0] || stop) + '</a></strong> ' +
        escape(observationText(area,i,lang)[1]) + '</li>').join('') + '</ol>';
      html += '</section>';
    }
    html += '</div>';
  } else if (!site.walkUrl) {
    html += '<p>' + tr('此地点当前提供文字档案，开放时间、现场路线和影像许可待核实。',
      'This entry identifies the place. Opening times, on-site routes and image rights await verification.') + '</p>';
  }
  const sources = siteSources[site.id] || [];
  const languages = guideLanguages(site.id, guide);
  html += '<section aria-labelledby="evidence"><h2 id="evidence">' + tr('资料与定位', 'Sources and location') + '</h2>';
  if (sources.length) {
    html += '<ul>' + sources.map(source => '<li id="source-' + escape(source.id) + '"><strong>' +
      sourceKinds[source.kind][en ? 1 : 0] + '</strong> · ' + escape(source.institution) + ' · <a href="' +
      escape(source.href) + '" rel="noreferrer">' + escape(source.title) + '</a></li>').join('') + '</ul>';
  } else {
    html += '<p>' + tr('机构来源待补录。', 'An institutional reference has yet to be recorded.') + '</p>';
  }
  if (!languages.length && !intro) html += '<p>' + tr('可查中英文地名，逐站导览文字待补录。',
    'Chinese and English place names are available. Site guide text is pending.') + '</p>';
  const fields=firstFiveEvidence[site.id]?renderWalkFieldEvidence(firstFiveEvidence[site.id],lang,sources,escape,firstFiveCheckedOn):renderSecondFiveEvidence(site.id,lang,sources,escape);
  const review=regionalReviewHtml(site.id,lang);
  if(review)html+=review;
  else if(fields)html+=fields;
  else if(locationStatus(site.position)==='source-referenced' && sources.some(s=>s.id===site.position.sourceId)){
    const {latitude,longitude,sourceId,listing}=site.position;
    const display=listing ? escape(listing.latitudeText)+' / '+escape(listing.longitudeText)+' · '+escape(listing.description[lang])
      : latitude+', '+longitude;
    html+='<p>'+tr('地点参考坐标','Site reference coordinates')+' · '+display+
      ' · <a href="#source-'+escape(sourceId)+'">'+tr('坐标出处','Coordinate source')+'</a></p>';
  }
  else html += '<p>' + (locationStatus(site.position) === 'in-range-unverified' ?
    tr('已记录坐标，定位精度与出处待核。', 'Recorded coordinates await verification of source and precision.') :
    tr('地点坐标待核，文字目录和返回导航可继续使用。', 'Site coordinates await verification. The text directory remains available.')) + '</p>';
  if (locationStatus(site.position) === 'source-referenced' && sources.some(source => source.id === site.position.sourceId)) {
    html += '<p data-survey-accuracy="unrecorded">' + tr('此参考点的水平定位误差尚无以米计的记录。',
      'Horizontal survey accuracy in metres has yet to be recorded for this reference point.') + '</p>';
  }
  if (rankedSiteIds.has(site.id) && !fields) html += '<p>' + tr('步道和建筑说明为原创示意。当前档案未登记可复用地形、实测建筑或现场通行依据。',
    'The paths and buildings in these notes are interpretations. The record has no reusable terrain, measured building geometry or on-site access evidence.') + '</p>';
  return html + '</section>';
}

export function renderEarthDirectory(url, site, record, putuoPreview=false) {
  const languages = url.searchParams.getAll('lang');
  const en = languages.length === 1 && languages[0] === 'en';
  const lang = en ? 'en' : 'zh';
  const tr = (zh, english) => en ? english : zh;
  const textView = isGuideTextView(url);
  const filters = directoryFilters(url);
  const origin=mapContext(url);
  const path = site ? sitePrefix + site.id : earthDirectoryPath;
  const link = (target, language = lang, anchor = '') => {
    const value=directoryUrl(target, language, textView, filters);
    const preserved=target.startsWith(sitePrefix) ? Object.entries(origin).map(([k,v])=>'&amp;'+k+'='+v).join('') : '';
    return value+preserved+anchor;
  };
  if(site?.id==='DG-04'&&url.searchParams.getAll('guide').length===1&&url.searchParams.get('guide')==='taihuai')return wutaiGuide(url,lang,link);
  const title = site ? (en ? site.english : site.name) : tr('道场文字目录', 'Monastery text directory');
  if(site?.id==='DG-12'&&url.searchParams.getAll('guide').length===1&&url.searchParams.get('guide')==='yunju')return yunjuGuide(url,lang,link);
  const observation = site ? readObservation(url, featuredGuidesEn[site.id]) : null;
  if(site?.id==='DG-34'&&url.searchParams.getAll('guide').length===1&&url.searchParams.get('guide')==='taktsang')return taktsangGuide(url,lang,link);
  if(site?.id==='DG-22'&&url.searchParams.getAll('guide').length===1&&url.searchParams.get('guide')==='ngong-ping')return ngongPingGuide(url,lang,link);
  const otherLang = en ? 'zh' : 'en';
  const rawPoint=url.searchParams.getAll('point');
  const emeiPoint=site?.id==='DG-01'?(emeiRegions.find(r=>r.area===observation?.area)?.point ??
    emeiRegions.find(r=>rawPoint.length===1 && r.point===rawPoint[0])?.point ?? null):null;
  const visit=site?.id==='DG-03'?zhongnanStop(url):null;
  const tower=towerView(url,visit);
  const zhongnan = site?.id==='DG-03' ? zhongnanReading(url) : null;
  const bihar = site?.id === 'DG-28' ? biharReading(url) : null;
  const rajgirOrigin=bihar?.id==='rajgir'?rajgirReadingOrigin(url):null;
  const siteReading=site?.id==='DG-32'&&url.searchParams.get('reading')===lumbiniMonastic.key?lumbiniMonastic:siteReadings[site?.id];
  const localReading=siteReading && url.searchParams.getAll('reading').length===1 && url.searchParams.get('reading')===siteReading.key;
  const requestedTrail=site?.id==='DG-28'?rajgirTrailView(url):null;
  const trail=requestedTrail && (!bihar || (rajgirOrigin && requestedTrail.split('-')[0]===rajgirOrigin[0]))?requestedTrail:null;
  const languageLink = zhongnan ? link(path,otherLang)+(visit===zhongnan?'&amp;visit='+visit.id+towerQuery(tower):'')+'&amp;reading='+zhongnan.id+'#zhongnan-reading' : visit?link(path,otherLang)+'&amp;visit='+visit.id+(tower?towerQuery(tower)+'#tower-scene':'#zhongnan-stop') : localReading ? localReadingHref(link(path,otherLang),observation,siteReading) : bihar ? link(path,otherLang)+'&amp;reading='+bihar.id+(rajgirOrigin?'&amp;landmark='+rajgirOrigin[0]:'')+(trail?'&amp;trail='+trail:'')+'#bihar-reading' : trail?link(path,otherLang)+'&amp;trail='+trail+'#rajgir-scene' : observation
    ? link(path, otherLang) + (emeiPoint ? '&amp;point=' + emeiPoint : '') + '&amp;area=' + encodeURIComponent(observation.area) + '&amp;stop=' + (observation.index + 1)
    : link(path, otherLang) + (emeiPoint?'&amp;point='+emeiPoint:'');
  // A shared archive can carry an old filter that hides its own card. Keep
  // matching selections on return and let the destination focus the actual site.
  const returnFilters=site?Object.fromEntries(Object.entries(filters).filter(([key,value])=>
    value&&matchingSites({[key]:value},[site]).length)):filters;
  const mapTarget=site?mapReturnHref(site.id,lang,emeiPoint,returnFilters,{...origin,textView}):null;
  const context = {en, lang, tr, textView, filters, returnFilters, link, observation, origin, record, putuoPreview, point:emeiPoint};
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · DharmaGate</title>
<style>@media screen{#directory-results>ul>li{content-visibility:auto;contain-intrinsic-block-size:auto 5rem}}:root{color:#203a30;background:#f5f2e9;font:18px/1.7 system-ui,sans-serif}*{box-sizing:border-box}main{max-width:48rem;margin:auto;padding:2rem 1rem}nav,form{display:flex;align-items:end;gap:1rem;flex-wrap:wrap}a{color:inherit;padding:.4rem 0;display:inline-block}label{display:grid;min-width:0;max-width:100%}input,select{min-width:0}input,select,button{font:inherit;max-width:100%;padding:.3rem}a:focus-visible,:focus-visible{outline:3px solid #765720;outline-offset:3px}h1{overflow-wrap:anywhere;font:normal clamp(2rem,7vw,3.5rem)/1.25 serif}li{overflow-wrap:anywhere}.region{font-size:.9em;color:#485d52}#first-walk canvas{display:block;width:100%;height:clamp(12rem,35vh,22rem)}#first-walk [hidden]{display:none}#first-walk button,#first-walk .walk-tools a{min-height:44px}.walk-pad,.walk-tools{display:flex;flex-wrap:wrap;gap:.4rem;margin:.6rem 0}.walk-pad button{touch-action:none;user-select:none}@media(max-width:34rem){#walk-step{min-height:2lh}
main:has([data-earth-filters]){padding-block-start:1rem}
[data-earth-filters]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
[data-earth-filters] label:first-of-type{grid-column:1/-1}
[data-earth-filters] select,[data-earth-filters] input:not([type=hidden]),[data-earth-filters] button{min-height:44px;width:100%}}${walkTouchStyle}</style></head>
<body><script type="module" src="/monastery/earth/directory-interaction.js?surface=${site?'archive':'directory'}"></script><main><nav aria-label="${tr('返回与语言', 'Navigation and language')}">
${site && origin.from ? '<a data-map-return href="'+escape(mapTarget)+'">'+tr('返回原地图地点','Return to this site on the map')+'</a>' : ''}
${site ? '<a href="' + link(earthDirectoryPath, lang, '#' + site.id) + '">' + tr('返回道场目录', 'Back to the directory') + '</a>' :
  '<a data-main-site href="/'+lang+'">'+tr('返回主站','Back to the main site')+'</a>'}
${site?'':'<a data-world-chapters href="/monastery/earth/chapters?lang='+lang+'">'+tr('世界章节地图','World chapter map')+'</a>'}
<a data-directory-language lang="${en ? 'zh' : 'en'}" href="${languageLink}">${tr('English', '中文')}</a></nav>
<h1${site ? ' id="site-title" tabindex="-1" data-map-target="'+escape(mapTarget)+'" data-site-id="' + site.id + '"' : ''}>${escape(title)}</h1>${zhongnan ? zhongnanPassage(zhongnan,en,link(path),visit===zhongnan,tower) : tower?zhongnanTower(visit,en,link(path),tower) : visit?zhongnanVisit(visit,en,link(path)) : localReading ? siteReading.passage(tr,observationReadingBase(link(path),observation),observation) : bihar ? biharPassage(bihar,en,link(path),rajgirOrigin,trail) : trail?rajgirTrail(trail,en,link(path)) : site ? siteContent(site, context) : listContent(context)+'<footer><a href="/monastery/earth/capacity?lang='+lang+'">'+tr('地图性能与同游容量','Map performance and room capacity')+'</a></footer>'}</main></body></html>`;
}
