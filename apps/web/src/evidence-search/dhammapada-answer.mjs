import {createEvidenceSearch,createLexicalRepository,sha256} from './index.mjs';
import {bookmarkFromReader} from './citation-locations.mjs';
import {createEvidenceSearchHandler} from './http.mjs';

export const mullerEdition=Object.freeze({
  id:'muller-dhammapada-en',commit:'cb3a226a7454f38cc8acabc7dc7821049e601e40',
  sha256:'71c34d506718b348e2f3a33a248a04dee685f1987370e85ff292c23cdf43866b',
  rightsExcerptSha256:'e7f5bd4f92b61abceb494fc0c7ee615bf71978a11cd361870f255dc19526ea15',
  version:'F. Max Müller · Sacred Books of the East X.1 · electronic transcription 2008-10-01'
});
const lines={183:[800,801],184:[803,805],185:[807,809]};
const readPath='/canon/dhammapada-muller';
const origin='https://dharmagate.us';
const upstream='https://github.com/jerclarke/dhammapada/blob/'+mullerEdition.commit+'/dhammapada.txt';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// This transcription pins verse numbers, not printed pagination. Keep location
// words inside the quotation out of the question's requested reference.
function mullerQuoteLocation(remainder){
  const text=remainder.normalize('NFKC');
  if(/\b(?:pages?|folios?)\b|\b(?:p{1,2}\.|lines?)\s*\d|[页頁]|第\s*[\d一二三四五六七八九十百千〇零]+\s*行/iu.test(text))return ()=>false;
  const refs=[];
  const numbers='[0-9一二三四五六七八九十百千〇零兩两]+';
  const englishNumber='(?:[0-9]+[a-z]*(?:[.:][0-9]+)?|[ivxlcdm]+\\b)';
  const range='(?:\\s*(?:[-–—~/至到與与及、,&]|and|or|through|to)\\s*(?:第\\s*)?'+numbers+')*';
  const english=new RegExp('\\b(?:verses?|dhp|dhammapada|vv?\\.)\\.?\\s*('+englishNumber+range+')','giu');
  const chinese=new RegExp('(?:第\\s*|(?=[0-9]))('+numbers+range+')\\s*[偈頌颂]','gu');
  for(const pattern of [english,chinese]){
    for(const match of text.matchAll(pattern))refs.push(match[1].trim());
  }
  if(!refs.length)return null;
  const labels={clxxxiii:'183',clxxxiv:'184',clxxxv:'185','一百八十三':'183','一百八十四':'184','一百八十五':'185'};
  const ids=new Set(refs.map(ref=>labels[ref.toLowerCase()]??ref));
  if(ids.size!==1)return ()=>false;
  const [id]=ids;
  return citation=>citation.editionId===mullerEdition.id&&citation.segmentId==='dhp'+id;
}

// Install before the existing fallback only for this explicitly scoped development/search host.
export async function createMullerEvidenceAnswer({readOriginal,readGrant,authorizeRequest,answerPolicy,citationLocations,modelProvider,budget,recordReadingReceipt,cacheVerifiedExcerpts=false,corrections=false}={}){
  if(![readOriginal,readGrant,authorizeRequest,answerPolicy,...(modelProvider?[]:[recordReadingReceipt])].every(f=>typeof f==='function')||!citationLocations?.put)throw Error('SOURCE_AND_LIVE_AUTHORITY_REQUIRED');
  if(modelProvider&&modelProvider.processingLocation!=='local')throw Error('EXTERNAL_PROCESSING_NOT_ADMITTED');
  const pin=mullerEdition;
  async function grant(request){
    const r=await readGrant({request,editionId:pin.id,sourceCommit:pin.commit,sourceSha256:pin.sha256});
    if(!r||r.editionId!==pin.id||r.sourceCommit!==pin.commit||r.sourceSha256!==pin.sha256||r.scope!=='US-public-domain-unbranded-text'||r.proofSha256!==pin.rightsExcerptSha256||r.status!=='active'||r.search!==true||r.display!==true||
       typeof r.revision!=='string'||!r.revision)return null;
    return {status:'active',display:true,search:true,rag:r.rag===true&&(!modelProvider||r.localModelProcessing===true),embedding:false,revision:r.revision};
  }
  if(!await grant())throw Error('CURRENT_EDITION_GRANT_REQUIRED');
  const input=await readOriginal(pin);
  if(!(input instanceof Uint8Array)||input.length>200000)throw Error('ORIGINAL_BYTES_REQUIRED');
  const original=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(input);
  if(await sha256(original)!==pin.sha256)throw Error('ORIGINAL_HASH_MISMATCH');
  const raw=original.split(/\r?\n/),records=new Map();
  if(await sha256(raw.slice(1791,1806).join('\n'))!==pin.rightsExcerptSha256)throw Error('LICENSE_EXCERPT_MISMATCH');
  for(const [n,[start,end]] of Object.entries(lines)){
    const joined=raw.slice(start-1,end).join(' ');
    if(!joined.startsWith(n+'. '))throw Error('VERSE_ANCHOR_MISMATCH');
    const text=joined.slice(n.length+2),segmentId='dhp'+n;
    records.set(segmentId,{editionId:pin.id,segmentId,text,title:'Dhammapada · 法句 · '+n,version:pin.version,collection:'SBE-X',language:'en',materialType:'human-translation',
      sourceCommit:pin.commit,sourceSha256:pin.sha256,segmentSha256:await sha256(text),locator:'Dhammapada '+n+' · lines '+start+'–'+end,
      sourceURL:upstream+'#L'+start+'-L'+end,readURL:readPath+'?verse='+n+'#'+segmentId});
  }
  const revision='muller-dhp183-185:'+pin.sha256;
  const traditionContexts=[{editionId:pin.id,version:pin.version,sourceSha256:pin.sha256,tradition:'巴利《法句》英译',provenance:'F. Max Müller，Sacred Books of the East X.1'}];
  const catalogue={records:[...records.values()],revision,traditionContexts,async readCurrent({request,editionId,segmentId}){
    const r=records.get(segmentId);if(!r||editionId!==pin.id)return null;
    const rights=await grant(request);return rights?{...r,rights}:null;
  }};
  const repository=createLexicalRepository(catalogue);
  const service=createEvidenceSearch({enabled:true,repository,authorizeRequest,answerPolicy,budget,modelProvider,recordReadingReceipt,cacheVerifiedExcerpts,quoteLocation:mullerQuoteLocation,quoteOnly:!modelProvider,
    traditionContexts});
  const app=createEvidenceSearchHandler({enabled:true,service,citationLocations,scopeLabel:'巴利《法句》F. Max Müller 英译，第 183–185 偈，可查英文原句。'});
  const correctionVersion=pin.id+':'+pin.commit;
  async function readVerse(request,r){
    const rights=await grant(request);
    if(!rights||!r)return null;
    const citation=Object.fromEntries(['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256','locator','sourceURL','readURL'].map(k=>[k,r[k]]));
    const result=await service.readCitationSegment({request,citation:{...citation,rightsRevision:rights.revision}});
    return result.ok?result:null;
  }
  return {service,catalogue,async readReportEvidence({versionId,locator},{request}){
    if(!corrections||versionId!==correctionVersion)return null;
    const result=await readVerse(request,records.get(locator));
    return result?{current:true,published:true,actions:{read:true},workId:pin.id,versionId,locator,contentSha256:result.citation.sourceSha256}:null;
  },async fetch(request){
    const url=new URL(request.url);
    if(url.pathname!==readPath)return app.fetch(request);
    const response=(status,body='')=>new Response(request.method==='HEAD'?null:body,{status,headers:{'cache-control':'private, no-store','content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
    if(url.origin!==origin||!['GET','HEAD'].includes(request.method)||[...url.searchParams].length!==1)return response(404);
    const r=records.get('dhp'+url.searchParams.get('verse'));if(!r)return response(404);
    let result;try{result=await readVerse(request,r);}catch{return response(503);}
    if(!result)return response(404);
    const report=corrections?' · <a href="/study#'+escape(new URLSearchParams({reportVersion:correctionVersion,segment:r.segmentId,source:pin.sha256}).toString())+'">报告此处的问题</a>':'';
    return response(200,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><main><a href="/resources/search">返回证据问答</a><h1>'+escape(r.locator)+'</h1><p>'+escape(pin.version)+'</p><p>'+escape(result.sourceContext?'来源语境：'+result.sourceContext.tradition+' · '+result.sourceContext.provenance:'此版本的传统归属尚待核实。')+'</p><blockquote lang="en" id="'+r.segmentId+'">'+escape(result.text)+'</blockquote><a href="'+r.sourceURL+'">核对固定转录行</a>'+await bookmarkFromReader(request,citationLocations,result.citation)+report+'</main></html>');
  }};
}
