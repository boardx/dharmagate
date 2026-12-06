import {directoryFilters} from './directory-filters.mjs';
import {mapContext} from './entry-actions.mjs';
import {carryChapter} from './world-chapters.mjs';
import {isGuideTextView} from './guide-text-navigation.mjs';
import {createSharedClueBoard} from './shared-clue-board.mjs';
import {campusPath,campusStops} from './nalanda-campus-model.mjs';
import {renderClueActivity,refreshClueOnReturn} from './clue-activity.mjs';
import {previousWalkControl} from './walk-interruptions.mjs';
import {loadPinnedCitation} from '../evidence-search/citation-locations.mjs';

export const campusCluesPath=campusPath+'/clues';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The caller supplies editorially approved public stop/key relationships.
// Only the live retrieval service can authorize a version or its segment.
export function createCampusClues({bindings,store,service,privateRoutes=false,readActivity,roomBoard,localSources=false}){
  if(!Array.isArray(bindings)||!bindings.length||bindings.length>30||typeof store?.get!=='function'||
     typeof service?.validateCitation!=='function')throw Error('APPROVED_STOP_CITATIONS_REQUIRED');
  const stops=new Map(campusStops.map(s=>[s.id,s]));
  const seen=new Set(),pairs=bindings.map(({stop,key,comparison,studyCorrection=false})=>{
    const fragment='clue-'+stop+'-'+key;
    if(!stops.has(stop)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||seen.has(fragment))throw Error('INVALID_STOP_CITATION');
    if(comparison&&!['right','record'].every(k=>typeof comparison[k]==='string'&&/^[a-z0-9][a-z0-9:._-]{0,159}$/i.test(comparison[k])))throw Error('INVALID_COMPARISON_BINDING');
    seen.add(fragment);return {stop,key,fragment,studyCorrection:studyCorrection===true,comparison:comparison&&{right:comparison.right,record:comparison.record}};
  });
  const board=roomBoard?createSharedClueBoard({...roomBoard,path:campusCluesPath,pairs,stops,store,service}):null;
  return {board,async fetch(request){
    const url=new URL(request.url),en=url.searchParams.get('lang')==='en',tr=(zh,english)=>en?english:zh;
    if(url.origin==='https://dharmagate.us'&&url.pathname===campusCluesPath+'/return.js'&&!url.search&&['GET','HEAD'].includes(request.method))
      return new Response(request.method==='HEAD'?null:'('+previousWalkControl.toString()+')();('+refreshClueOnReturn.toString()+')();',{headers:{'content-type':'text/javascript;charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
    const lang=en?'en':'zh',title=tr('停点与出处线索图','Map of stops and source clues');
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main>'+body+'</main></html>',{
      status,headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff',
        'content-security-policy':"default-src 'none'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
    if(url.origin!=='https://dharmagate.us'||url.pathname.replace(/\/$/,'')!==campusCluesPath)return reply(404,'');
    if(!['GET','HEAD'].includes(request.method))return reply(405,'');
    if(request.method==='HEAD')return reply(200,'');
    const campusParams=new URLSearchParams({lang});
    carryChapter(url,'nalanda',campusParams);
    if(isGuideTextView(url))campusParams.set('view','text');
    for(const [key,value] of Object.entries({...directoryFilters(url),...mapContext(url)})){
      if(value)campusParams.set(key,value);
    }
    const campusReturn=esc(campusPath+'?'+campusParams);
    const alternateLang=en?'zh':'en';
    const alternateParams=new URLSearchParams(campusParams);
    alternateParams.set('lang',alternateLang);
    const alternateMap=esc(campusCluesPath+'?'+alternateParams);
    const cards=[];
    for(const {stop,key,fragment,comparison,studyCorrection} of pairs){
      const site=stops.get(stop),heading=esc(site.name[en?1:0]);
      let activity='',detail=tr('出处当前不可读。','The source is currently unavailable.');
      try{
        const ref=await loadPinnedCitation(store,key);
        if(ref){
          const current=await service.validateCitation({request,citation:ref});
          if(current.ok && Object.keys(ref).every(k=>current.citation?.[k]===ref[k])){
            const sourceHref=localSources?campusCluesPath+'/source/'+key+'?lang='+lang+'#segment-'+stop:'/resources/search/citation/'+key;
            detail=esc(ref.editionId)+' · '+esc(ref.version)+' · '+esc(ref.segmentId)+' · '+esc(ref.locator)+
              ' <a target="_blank" rel="noopener noreferrer" href="'+sourceHref+'">'+tr('打开此版本片段','Open this version and segment')+'</a>';
            const tab=(url,title)=>' · <a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+title+'</a>';
            if(comparison)detail+=tab('/canon/originals/compare?'+new URLSearchParams({left:ref.editionId,right:comparison.right,record:comparison.record,
              version:ref.version,segment:ref.segmentId,hash:ref.segmentSha256}),tr('对读此段','Compare this segment'));
            if(studyCorrection&&/^[A-Za-z0-9._:-]{1,120}$/.test(ref.editionId)&&/^mn\d+:[\d.-]{1,110}$/.test(ref.segmentId))
              detail+=tab('/study#'+new URLSearchParams({reportVersion:ref.editionId,segment:ref.segmentId,source:ref.sourceSha256}),tr('私下报告此段问题','Report a problem privately'));
            if(typeof readActivity==='function'){
              // The interpretation has its own publication decision, separate from source display.
              let candidate='';
              try{
                const payload=await readActivity({request,stop,key,lang,citation:structuredClone(ref)});
                candidate=renderClueActivity({payload,stop,key,lang,fragment,path:campusCluesPath});
              }catch{/* An unavailable activity never blocks independent reading. */}
              const prior=detail;detail=tr('出处当前不可读。','The source is currently unavailable.');
              const checked=await service.validateCitation({request,citation:ref});
              if(checked.ok&&Object.keys(ref).every(k=>checked.citation?.[k]===ref[k])){activity=candidate;detail=prior;}
            }
          }else if(!current.ok && ['CITATION_CHANGED','EVIDENCE_CHANGED','RESOURCE_ACCESS_DENIED','SOURCE_UNAVAILABLE','SEARCH_SOURCE_UNAVAILABLE'].includes(current.error)){
            const history=await service.resolveCitationMetadata?.({request,citation:ref});
            const state=history?.ok && history.metadata;
            if(state?.status==='withdrawn'&&state.code==='RESOURCE_WITHDRAWN')detail=tr('出处已撤回。','The source has been withdrawn.');
            else if(state?.status==='historical'&&['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256'].every(k=>state.descriptor?.[k]===ref[k]))
              detail=tr('出处版本已变更。','The source version has changed.');
          }
        }
      }catch{/* Degraded cards contain only the public stop name. */}
      cards.push('<article id="'+fragment+'"><h2>'+heading+'</h2><p id="source-'+fragment+'">'+detail+'</p>'+activity+'<a lang="'+alternateLang+'" hreflang="'+alternateLang+'" href="'+alternateMap+'#'+fragment+'">'+tr('English','中文')+'</a> · <a href="'+campusReturn+'#stop-'+stop+'">'+tr('在场景中定位此停点','Locate this stop in the scene')+'</a></article>');
    }
    return reply(200,'<a href="'+campusReturn+'">'+tr('返回校园','Return to the campus')+'</a>'+(board?' · <a href="'+board.path+'?lang='+lang+'">'+tr('同房线索整理台','Shared room clues')+'</a>':'')+(privateRoutes===true?' · <a href="/study/world-route">'+tr('我的书房路线','My private route')+'</a>':'')+'<h1>'+title+'</h1><p>'+tr('阅读、对读和私人纠错在新标签页打开。关闭后可继续刚才的步行。如未显示继续按钮，可使用浏览器返回。','Reading, comparison and private reports open in a new tab. Close it to resume your walk here. If no resume button appears, use your browser’s Back button.')+'</p><nav><ul>'+
      pairs.map(({stop,fragment})=>'<li><a href="#'+fragment+'">'+esc(stops.get(stop).name[en?1:0])+'</a></li>').join('')+'</ul></nav>'+cards.join('')+'<script src="'+campusCluesPath+'/return.js" defer></script>');
  }};
}
