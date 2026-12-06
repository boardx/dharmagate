// Local reader binding for one verified CC0 translation, using the original JSON bytes.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const commit='c336b29972190d39ebbf758c6044b260b6b7d2dc';
const digest='42978efcb72b20be12180a9f76d22431016f19fdcc3c5962f9db27de0684f50e';
const versionId='bilara-mn10-en-sujato-'+commit, segmentKey='mn10:6.1';
const source='https://github.com/suttacentral/bilara-data/blob/'+commit+'/translation/en/sujato/sutta/mn/mn10_translation-en-sujato.json';
const license='https://github.com/suttacentral/bilara-data/blob/'+commit+'/LICENSE.md';
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function openStudyTranslation(file){
  async function segment(){
    try{
      const bytes=await readFile(file);
      if(createHash('sha256').update(bytes).digest('hex')!==digest)return null;
      return JSON.parse(bytes)[segmentKey].trimEnd();
    }catch{return null;}
  }
  async function searchRecord(){
    const text=await segment();
    if(!text)return null;
    return {editionId:versionId,segmentId:segmentKey,language:'en',title:'念处经 · 四种姿势 · MN 10:6.1',
      collection:'SuttaCentral Bilara',materialType:'human-translation',version:'Bhikkhu Sujato · MN 10',
      sourceCommit:commit,sourceSha256:digest,segmentSha256:createHash('sha256').update(text).digest('hex'),
      locator:segmentKey,sourceURL:source,readURL:'/canon/bilara-mn10#passage',text,
      rights:{status:'active',revision:'pinned-bilara-cc0-'+commit,display:true,search:true,rag:false,embedding:false}};
  }
  const same=key=>key.versionId===versionId && key.segmentKey===segmentKey;
  return {
    searchRecord,
    async resolveCitation(key){
      if(!same(key))return null;
      const text=await segment();
      return text?{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:digest,maxPosition:Array.from(text).length}:null;
    },
    async readStudySegment(key){
      if(!same(key)||key.sourceSha256!==digest)return null;
      const text=await segment();
      if(!text||key.savedPosition>Array.from(text).length)return null;
      return {...key,text,codePointOffset:key.savedPosition,display:true};
    },
    async fetch(request){
      const url=new URL(request.url),legacy=url.pathname==='/resources/library/read';
      if(legacy && url.searchParams.get('id')!==versionId || !legacy && !['/study/reading','/canon/bilara-mn10'].includes(url.pathname))return null;
      const headers={'content-type':'text/html;charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
      const valid=legacy?url.searchParams.size===3 && url.searchParams.get('kind')==='normalized' && url.searchParams.get('segment')===segmentKey:!url.search;
      if(!valid)return new Response(null,{status:404,headers});
      if(!['HEAD','GET'].includes(request.method))return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
      const text=await segment();
      if(!text)return new Response('该固定版本暂不可读。',{status:404,headers});
      const parts=text.match(/[^.?!]+[.?!][’”]?\s*|[^.?!]+$/gu)||[text];
      let offset=0;
      const lines=parts.map(part=>{
        const position=offset;offset+=Array.from(part).length;
        const hash=new URLSearchParams({readingVersion:versionId,segment:segmentKey,position:String(position)});
        return '<p><span lang="en">'+escape(part)+'</span> <a href="/study#'+escape(hash.toString())+'">在书房标记此句开头（'+position+'）</a></p>';
      }).join('');
      return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>《念处经》 · 私人阅读</title><main><h1>《念处经》 · 四种姿势</h1><p>MN 10:6.1 · Bhikkhu Sujato 英译 · SuttaCentral</p><section id="passage">'+lines+'</section><p><a href="'+source+'">固定版本原文</a> · <a href="'+license+'">Bilara 译文许可（CC0）</a></p><a href="/study">返回私人书房</a></main></html>',{headers});
    }
  };
}
