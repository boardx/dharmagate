import {readCitationLocation} from './citation-locations.mjs';

// An archived address is only an identifier. Historical metadata and withdrawal
// notices are governed by the current version registry, not by possession of a URL.
export async function readCanonLocation(request,locations,bridge,validateCurrent){
  const resolve=async({citation})=>bridge.resolve({request,citation});
  const changed={ok:false,status:409,error:'CITATION_CHANGED'};
  return readCitationLocation(request,{
    async validateCitation(input){
      const before=await resolve(input);
      if(before?.status!=='current')return changed;
      // Reenter the existing public canon validator; it rereads the original
      // catalogue and approval record on entry and exit. No historical text is read.
      const result=await validateCurrent(input.citation);
      if(!result.ok)return result;
      const after=await resolve(input);
      if(after?.status!=='current')return changed;
      return result;
    },
    async resolveCitationMetadata(input){
      return {ok:true,metadata:await resolve(input)};
    }
  },locations);
}
