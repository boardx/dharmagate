import {loadPinnedCitation} from './citation-locations.mjs';

// A digest identifies metadata. It does not grant display, bookmark, or read access.
const namespace='search-citation-v1';
export function createSearchStudyBridge({locations,readEvidence,allowPublicBookmark,legacy={}}){
  if(!locations?.get||!locations?.put||typeof readEvidence!=='function'||typeof allowPublicBookmark!=='function')throw Error('Explicit public citation authority required');
  async function current(request,key){
    const citation=await loadPinnedCitation(locations,key);
    if(!citation||await allowPublicBookmark({request,citation})!==true)return null;
    const result=await readEvidence({request,citation});
    if(!result?.ok||typeof result.text!=='string'||!result.text||!result.citation||
       !Object.keys(citation).every(k=>result.citation[k]===citation[k]))return null;
    return {citation,text:result.text};
  }
  return {
    locations:{get:key=>locations.get(key),put:(key,ref)=>locations.put(key,ref),
      canBookmark:async(request,key)=>!!await current(request,key)},
    async resolveCitation(context){
      if(context.versionId!==namespace)return legacy.resolveCitation?.(context);
      const row=await current(context.request,context.segmentKey);
      return row&&{segment_id:'dg:'+namespace+':'+context.segmentKey,source_sha256:row.citation.sourceSha256,
        label:row.citation.version+' · '+row.citation.locator};
    },
    async readStudySegment(context){
      if(context.versionId!==namespace)return legacy.readStudySegment?.(context);
      const {request,versionId,segmentKey,sourceSha256,savedPosition}=context;
      const row=await current(request,segmentKey);
      if(!row||row.citation.sourceSha256!==sourceSha256||!Number.isSafeInteger(savedPosition)||
         savedPosition<0||savedPosition>Array.from(row.text).length)return null;
      return {versionId,segmentKey,sourceSha256,savedPosition,codePointOffset:savedPosition,display:true,text:row.text};
    }
  };
}
