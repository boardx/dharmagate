import {attachCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {readFile} from 'node:fs/promises';
import {createStoredCanonSearch} from '../../apps/web/src/evidence-search/stored-canon.mjs';
import {createEvidenceSearch,sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {PHRASE_SCOPE as pin} from '../../apps/web/src/evidence-search/phrase-search.mjs';

export async function admittedCanonObjects(rawPath,documentPath,approvalPath){
  const bytes=await readFile(documentPath),doc=JSON.parse(bytes),prefix='canon/'+pin.commit+'/'+pin.unit+'/';
  const edition={id:pin.unit,sourceCommit:pin.commit,sourceSha256:pin.sourceSHA256,readingSha256:pin.readingSHA256,
    documentSha256:await sha256(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),rawKey:prefix+'source.xml',documentKey:prefix+'reading.json'};
  const stored=await createStoredCanonSearch({edition,readObject:async key=>{
    if(key===edition.rawKey)return readFile(rawPath);
    if(key===edition.documentKey)return bytes;
    throw Error('UNRECOGNIZED_CANON_OBJECT');
  },readApproval:async()=>JSON.parse(await readFile(approvalPath,'utf8'))});
  return {doc,stored,async readCurrent(handle){
    const record=await stored.repository.readCurrent(handle);
    return record&&{...record,rights:{...record.rights,public:true}};
  }};
}

export async function canonHistoryService({history,stored}){
  const repository=await history.open();
  const service=createEvidenceSearch({enabled:true,repository,authorizeRequest:stored.authorizeRequest});
  return {service,revision:repository.revision};
}

export async function queryCanonHistory(reader,arg,locations){
  const {service,revision}=await canonHistoryService(reader);
  const response=await service.search({request:new Request('https://dharmagate.us/api/evidence-search/search'),query:arg});
  if(!response.ok)throw Error(response.error);
  const summary={revision,source:pin.unit,segments:response.items.map(item=>item.citation.segmentId)};
  if(!locations)return summary;
  const result=await attachCitationLocations(response,locations);
  return {...summary,locations:result.items.map(item=>item.citationLocation)};
}
