import {loadPinnedCitation} from '../evidence-search/citation-locations.mjs';

export const pureLandRevision='8ebac86d00719479db5777dc6cd77ba111c3067a';
export const pureLandSourceHash='93da2ce198913efcd8d7dbe47ea37bbeb22f11c6a02d0aea610151b29d4a9b7f';
const segments={net:'0347a21-0347a22',trees:'0346c14-0346c15',lotuses:'0347a04-0347a05'};
const comparisonSegments={net:'0349b16-0349b17',trees:'0348c17-0348c19',lotuses:'0349a05-0349a08'};
const comparisonHash='8aa23893d598e45158fdd9a55dc2a9bdb581c1118b21a7755e88b987a09fd04a';
const messages={
  withdrawn:['出处已撤回。','The source has been withdrawn.'],
  historical:['该出处版本已变更。','The source edition has changed.'],
  unavailable:['此版本段落当前不可读。','This version and passage are currently unavailable.']
};

// Pins are registered by the acquisition service. The public observation ID is never an authorization.
export function createWorldPassageLinks({store,service,bindings}) {
  if(typeof store?.get!=='function'||typeof service?.validateCitation!=='function'||!Array.isArray(bindings))throw Error('WORLD_PASSAGE_DEPENDENCIES_REQUIRED');
  const byStop=new Map();
  for(const {stop,key,comparisonRecord,comparisonKey,privateReport=false} of bindings){
    if(!Object.hasOwn(segments,stop)||byStop.has(stop)||!/^[a-f0-9]{64}$/.test(key)||
      ((comparisonRecord!=null||comparisonKey!=null)&&(!/^[a-z0-9][a-z0-9._:-]{0,99}$/i.test(comparisonRecord||'')||!/^[a-f0-9]{64}$/.test(comparisonKey||''))))throw Error('INVALID_WORLD_PASSAGE_BINDING');
    byStop.set(stop,{key,comparisonRecord,comparisonKey,privateReport:privateReport===true});
  }
  return async function resolve(request,observation){
    const binding=byStop.get(observation.id);
    if(!binding)return {status:'unavailable'};
    try {
      const ref=await loadPinnedCitation(store,binding.key);
      if(ref?.editionId!=='T12n0366'||ref.segmentId!==segments[observation.id]||
        ref.sourceCommit!==pureLandRevision||ref.sourceSha256!==pureLandSourceHash)return {status:'unavailable'};
      let comparison;
      if(binding.comparisonRecord){
        const peer=await loadPinnedCitation(store,binding.comparisonKey);
        if(peer?.editionId==='T12n0367'&&peer.segmentId===comparisonSegments[observation.id]&&peer.sourceCommit===pureLandRevision&&peer.sourceSha256===comparisonHash){
          const permitted=await service.validateCitation({request,citation:peer});
          if(permitted.ok&&Object.keys(peer).every(k=>permitted.citation?.[k]===peer[k])){
            comparison=new URLSearchParams({left:ref.editionId,right:peer.editionId,record:binding.comparisonRecord,version:ref.version,segment:ref.segmentId,hash:ref.segmentSha256,
              peerVersion:peer.version,peerSegment:peer.segmentId,peerHash:peer.segmentSha256});
          }
        }
      }
      const checked=await service.validateCitation({request,citation:ref,quote:observation.quote});
      if(!checked.ok){
        if(!['CITATION_CHANGED','EVIDENCE_CHANGED','SOURCE_UNAVAILABLE','RESOURCE_ACCESS_DENIED'].includes(checked.error))return {status:'unavailable'};
        const history=await service.resolveCitationMetadata?.({request,citation:ref});
        if(history?.ok&&history.metadata.status==='withdrawn'&&history.metadata.code==='RESOURCE_WITHDRAWN')return {status:'withdrawn'};
        if(history?.ok&&history.metadata.status==='historical'&&['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256'].every(k=>history.metadata.descriptor?.[k]===ref[k]))return {status:'historical'};
        return {status:'unavailable'};
      }
      if(!Object.keys(ref).every(k=>checked.citation?.[k]===ref[k]))return {status:'unavailable'};
      const report=binding.privateReport&&new URLSearchParams({reportVersion:ref.editionId,segment:ref.segmentId,source:ref.sourceSha256});
      return {status:'current',comparisonUnavailable:Boolean(binding.comparisonRecord&&!comparison),reader:'/resources/search/citation/'+binding.key,comparison:comparison&&'/canon/originals/compare?'+comparison,report:report&&'/study#'+report};
    }catch{return {status:'unavailable'};}
  };
}

export function worldPassageActions(result,en){
  if(!result)return '';
  if(result.status!=='current')return '<p role="status">'+(messages[result.status]||messages.unavailable)[+en]+'</p>';
  const links=[[result.reader,'主站阅读此段','Read this passage on the main site'],[result.comparison,'与玄奘译本对读','Compare Xuanzang’s translation'],[result.report,'私下报告此段问题','Report a problem privately']];
  return '<nav data-world-passage>'+links.filter(([url])=>url).map(([url,zh,english])=>'<a target="_blank" rel="noopener noreferrer" href="'+url.replaceAll('&','&amp;')+'">'+(en?english:zh)+'</a>').join(' ')+'</nav>'+(result.comparisonUnavailable?'<p role="status">'+(en?'The comparison source has changed or is unavailable.':'对读版本的出处已变更或暂不可读。')+'</p>':'')+'<p>'+(en?'These links open in a new tab. Close it to return to this observation.':'以上链接在新标签页打开，关闭后回到当前观察点。')+'</p>';
}

export const worldPassageRefreshPath='/monastery/earth/chapters/pure-land/refresh-passage.js';
export function refreshWorldPassage(){
  let opened=false;
  document.addEventListener('click',event=>{if(event.target.closest?.('[data-world-passage] a'))opened=true;});
  const refresh=()=>{if(opened){opened=false;location.reload();}};
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
