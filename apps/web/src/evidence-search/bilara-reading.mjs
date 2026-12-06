import {createEvidenceSearch,createLexicalRepository,sha256} from './index.mjs';
import {createPhraseSearch} from './phrase-search.mjs';
import {selectSearchModes} from './select-mode.mjs';
import {createEvidenceSearchHandler} from './http.mjs';

export const bilaraRevision='c336b29972190d39ebbf758c6044b260b6b7d2dc';
const upstream='https://github.com/suttacentral/bilara-data/blob/'+bilaraRevision+'/';
const originalRights='https://github.com/suttacentral/suttacentral/blob/5c7470b58bcc0bb50887d3a6ed54f4687703f176/client/localization/elements/licensing_en.json';
const reader='/explore/research/bilara-sn56-11/';
const segments=['1.1','1.2','2.1','2.2','3.2','3.3'];
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const bilaraEditions=Object.freeze({
  pi:{editionId:'sn56-11-ms',label:'巴利原文 · Mahāsaṅgīti',kind:'canon',file:'root/pli/ms/sutta/sn/sn56/sn56.11_root-pli-ms.json',
    sha:'c733b9ad6007f88b95bedd8904599f76d9b7fa999be2d56b9cd87c5acb4550d7',rightsFile:'licensing_en.json',proof:'86dadc3d00708b9f12e3043b0435271bcfe5c9e4f0693baa62812e4ab363241c',rightsURL:originalRights},
  en:{editionId:'sn56-11-en-sujato',label:'英语人工译文 · Bhikkhu Sujato',kind:'human-translation',file:'translation/en/sujato/sutta/sn/sn56/sn56.11_translation-en-sujato.json',
    sha:'8900aeaeb3b922bdb428ee9ef80e05cc395ddcd3dda01ab8d3eef47dd181a3f7',rightsFile:'LICENSE.md',proof:'fb244eaafc121b9f5b14dbecb20ac407b3acf6eec8c5028fc1e3bd0afb1a6f3f',rightsURL:upstream+'LICENSE.md'}
});

export async function createBilaraReading({readFile,readGrant,authorizeRequest}){
  const rows=new Map();
  for(const [language,edition] of Object.entries(bilaraEditions)){
    const [raw,rights]=await Promise.all([readFile(edition.file),readFile(edition.rightsFile)]);
    if(await sha256(raw)!==edition.sha||await sha256(rights)!==edition.proof)throw Error('Bilara source or rights mismatch: '+language);
    const source=JSON.parse(raw),lines=raw.split('\n');
    for(const id of segments){
      const segmentId='sn56.11:'+id,text=source[segmentId]?.trim();
      if(!text)throw Error('Missing Bilara segment: '+segmentId);
      const line=lines.findIndex(entry=>entry.trimStart().startsWith(JSON.stringify(segmentId)+':'))+1;
      if(!line)throw Error('Missing source line: '+segmentId);
      rows.set(edition.editionId+'/'+segmentId,{editionId:edition.editionId,segmentId,language,text,
        title:edition.label+' · '+segmentId,collection:'SuttaCentral Bilara',materialType:edition.kind,version:bilaraRevision,
        sourceCommit:bilaraRevision,sourceSha256:edition.sha,segmentSha256:await sha256(text),locator:segmentId,
        sourceURL:upstream+edition.file+'#L'+line,readURL:reader+language+'/'+id+'#passage'});
    }
  }
  async function readCurrent({request,editionId,segmentId}){
    const row=rows.get(editionId+'/'+segmentId);
    if(!row)return null;
    const edition=bilaraEditions[row.language],grant=await readGrant({request,editionId});
    if(grant?.editionId!==editionId||grant.commit!==bilaraRevision||grant.proof!==edition.proof||grant.sha!==edition.sha||
        grant.status!=='active'||grant.display!==true||grant.search!==true||!grant.revision)return null;
    return {...row,rights:{status:'active',search:true,display:true,embedding:false,rag:false,revision:grant.revision}};
  }
  const common={records:[...rows.values()],readCurrent,revision:'bilara-'+bilaraRevision};
  const lexical=createEvidenceSearch({enabled:true,repository:createLexicalRepository(common),authorizeRequest});
  const service=selectSearchModes(lexical,createPhraseSearch({...common,authorizeRequest,scope:{unit:'bilara'}}));
  const search=createEvidenceSearchHandler({service,enabled:true,scopeLabel:'《转法轮经》六个固定段号，巴利原文（pi）及 Bhikkhu Sujato 的英语人工译文（en）。'});
  async function passage(request,language,id){
    const row=await readCurrent({request,editionId:bilaraEditions[language].editionId,segmentId:'sn56.11:'+id});
    if(!row)return null;
    const citation=Object.fromEntries(['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256','locator','sourceURL','readURL'].map(key=>[key,row[key]]));
    const result=await lexical.readCitationSegment({request,citation:{...citation,rightsRevision:row.rights.revision}});
    return result.ok?{text:result.text,sourceURL:citation.sourceURL}:null;
  }
  return {async fetch(request){
    const url=new URL(request.url);
    if(!url.pathname.startsWith(reader))return search.fetch(request);
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>转法轮经逐段对读</title><main>'+body+'<p><a href="/resources/search">返回原文检索</a></p></main></html>',
      {status,headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer'}});
    if(!['GET','HEAD'].includes(request.method))return reply(405,'仅可读取。');
    const parts=url.pathname.slice(reader.length).split('/'),[language,id]=parts;
    if(url.origin!=='https://dharmagate.us'||url.search||parts.length!==2||!Object.hasOwn(bilaraEditions,language)||!segments.includes(id))return reply(404,'未收录此段。');
    const text=await passage(request,language,id);
    if(!text)return reply(404,'该版本目前不可读。');
    const other=language==='pi'?'en':'pi',paired=await passage(request,other,id);
    const block=(lang,body,anchor)=>'<section><h2>'+bilaraEditions[lang].label+'</h2><blockquote lang="'+lang+'" id="'+anchor+'">'+escape(body.text)+'</blockquote><a href="'+body.sourceURL+'">核对固定版本</a> · <a href="'+bilaraEditions[lang].rightsURL+'">来源许可</a></section>';
    return reply(200,'<h1>《转法轮经》 · SN 56.11:'+id+'</h1>'+block(language,text,'passage')+
      (paired?'<p>依 SuttaCentral 同一 Bilara 段号对读。</p>'+block(other,paired,'parallel'):'<p>此段的另一版本目前不可读。</p>'));
  }};
}
