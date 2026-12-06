// Explicit US public-domain local development scope, limited to the registered unbranded excerpts.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createSearchStudyBridge} from '../../apps/web/src/evidence-search/private-study-citations.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createMullerEvidenceAnswer,mullerEdition} from '../../apps/web/src/evidence-search/dhammapada-answer.mjs';

export async function openMullerStudy({path,db,identity,tenantId,legacy,quoteGrantFile}){
  const pin=mullerEdition;
  // A previously configured grant remains authoritative across restarts.
  if(!quoteGrantFile&&db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='dev_muller_reading_receipts'").get())return null;
  async function readGrant(){
    try{
      if(createHash('sha256').update(await readFile(path)).digest('hex')!==pin.sha256)return null;
      if(quoteGrantFile){
        const grant=JSON.parse(await readFile(quoteGrantFile,'utf8'));
        if(grant?.editionId!==pin.id||grant.sourceCommit!==pin.commit||grant.sourceSha256!==pin.sha256||
           grant.proofSha256!==pin.rightsExcerptSha256||grant.scope!=='US-public-domain-unbranded-text'||
           grant.status!=='active'||grant.display!==true||grant.search!==true||typeof grant.rag!=='boolean'||
           typeof grant.revision!=='string'||!grant.revision)return null;
        return grant;
      }
      return {editionId:pin.id,sourceCommit:pin.commit,sourceSha256:pin.sha256,proofSha256:pin.rightsExcerptSha256,
        scope:'US-public-domain-unbranded-text',status:'active',revision:'dev-local-study-1',display:true,search:true,rag:false};
    }catch{return null;}
  }
  if(quoteGrantFile)db.exec('CREATE TABLE IF NOT EXISTS dev_muller_reading_receipts(owner TEXT NOT NULL,task TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,task,payload))');
  if(!await readGrant())return null;
  let search;
  const bridge=createSearchStudyBridge({legacy,locations:sqliteCitationLocations(db),
    readEvidence:({request,citation})=>search.service.readCitationSegment({citation,request:new Request('https://dharmagate.us/resources/search',{headers:request.headers})}),
    allowPublicBookmark:async({citation})=>citation.editionId===pin.id&&citation.sourceSha256===pin.sha256&&citation.sourceCommit===pin.commit&&!!await readGrant()});
  search=await createMullerEvidenceAnswer({readOriginal:()=>readFile(path),readGrant,citationLocations:bridge.locations,cacheVerifiedExcerpts:!!quoteGrantFile,corrections:true,
    authorizeRequest:async(request,context)=>{
      const actor=await identity.resolve(request,tenantId);
      return {allow:actor.authenticated,principalId:actor.subjectId,revision:'local-study',resourceAuthorized:context.editionId===pin.id};
    },answerPolicy:()=>({allow:!!quoteGrantFile,version:quoteGrantFile?'local-verified-excerpts-r1':'search-and-bookmark-only'}),
    recordReadingReceipt:record=>{
      if(!quoteGrantFile)throw Error('ANSWER_NOT_CONFIGURED_FOR_PRIVATE_STUDY');
      const {principalId,taskId,...metadata}=record;
      db.prepare('INSERT OR IGNORE INTO dev_muller_reading_receipts VALUES(?,?,?)').run(principalId,taskId,JSON.stringify(metadata));
    }});
  async function readReportEvidence(ref,{request}){
    return search.readReportEvidence(ref,{request:new Request('https://dharmagate.us/resources/search',{headers:request.headers})});
  }
  return {evidence:search,searchLocations:bridge.locations,readReportEvidence,readStudySegment:bridge.readStudySegment,async resolveCitation(context){
    if(context.versionId!==pin.id+':'+pin.commit)return bridge.resolveCitation(context);
    const permitted=await readReportEvidence({versionId:context.versionId,locator:context.segmentKey},context);
    return permitted&&{segment_id:'dg:'+context.versionId+':'+context.segmentKey,source_sha256:permitted.contentSha256};
  }};
}
