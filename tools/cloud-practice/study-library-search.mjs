import {createEvidenceSearch,createLexicalRepository} from '../../apps/web/src/evidence-search/index.mjs';
import {createPhraseSearch} from '../../apps/web/src/evidence-search/phrase-search.mjs';
import {selectSearchModes} from '../../apps/web/src/evidence-search/select-mode.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';

export async function studyLibrarySearch({reader,muller,identity,tenantId,locations}){
  const bilara=await reader.searchRecord();
  if(!bilara)return muller?.evidence;
  const bound=muller?.evidence,catalogue=bound?.catalogue;
  const common={
    records:[bilara,...(catalogue?.records??[])],revision:'study-'+bilara.sourceCommit+(catalogue?'-muller':''),
    async readCurrent(handle){
      if(handle.editionId===bilara.editionId && handle.segmentId===bilara.segmentId)return reader.searchRecord();
      return catalogue?.readCurrent(handle);
    }
  };
  const editions=new Set(common.records.map(r=>r.editionId));
  async function authorizeRequest(request,context){
    const actor=await identity.resolve(request,tenantId);
    return {allow:actor.authenticated,principalId:actor.subjectId,revision:'local-study',resourceAuthorized:editions.has(context.editionId)};
  }
  const traditionContexts=catalogue?.traditionContexts??[];
  const lexical=createEvidenceSearch({enabled:true,repository:createLexicalRepository(common),authorizeRequest,traditionContexts});
  const retrieval=selectSearchModes(lexical,createPhraseSearch({...common,authorizeRequest,traditionContexts,scope:{unit:'study'}}));
  // Keep model, quotation and receipt operations on their separately admitted Müller corpus.
  const service=bound?{...bound.service,search:retrieval.search,readCitationSegment:retrieval.readCitationSegment,validateCitation:retrieval.validateCitation,relations:retrieval.relations}:retrieval;
  const app=createEvidenceSearchHandler({service,enabled:true,citationLocations:muller?.searchLocations??locations,
    scopeLabel:'可检索 Bhikkhu Sujato 英译《念处经》MN 10:6.1。'+(bound?'另收录 F. Max Müller 英译《法句》第 183–185 偈。':'')});
  return {fetch(request){
    if(bound&&new URL(request.url).pathname==='/canon/dhammapada-muller')return bound.fetch(request);
    return app.fetch(request);
  }};
}
