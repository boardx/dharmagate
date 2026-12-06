import {createEvidenceSearch,createLexicalRepository,sha256,tokenize} from './index.mjs';
import {createPhraseSearch} from './phrase-search.mjs';

export const tibetanPath='/resources/search/tibetan';
const readPath='/explore/research/tibetan-marpa';
export const marpaVersion='ef1be0ab6cd226e6f5dff6371a2d1903b21c147b';
export const marpaRights='c7d524b07260bf001cd73ce78b53789dda303475338e1b0d35197dbc8f541d68';
export const marpaFiles=Object.freeze({
  '002a':'c8251877939fe863cafa82debd3c26aecbb522ac053a2b4423bf7573472e1705',
  '002b':'e484213f19bd460115dfc88f629820343d04a8c0a15aea40522fb9825b55738c'
});
const base='https://github.com/tibetan-nlp/classical-tibetan-corpus/blob/'+marpaVersion+'/';
const credits='Edward Garrett, Nathan Hill, Samyo Rode, Nikolai Solmsdorf, Sonam Wangyal';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const terms='<footer><p>《玛尔巴传》藏文数字转录，语料库署名 '+credits+'。依原文件次序选取每叶开头四个句段。语料表未注明所用藏文底本。</p><a href="'+base+'README.md#L46-L62">固定版本与许可</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></footer>';
// Tibetan tsheg separates syllables. Accept spaces and nonbreaking tsheg at the same boundary.
const phraseKey=text=>text.normalize('NFC').trim().replace(/[།༎]+$/u,'').replace(/[་༌\s]+/gu,'་');
const form='<form action="'+tibetanPath+'" method="post"><label>藏文原句或关键词 <input name="q" lang="bo" required minlength="2" maxlength="160"></label> <button>检索藏文正文</button></form>';
function document(title,body,status=200,head=false){
  return new Response(head?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><main><nav><a href="/resources/search">返回原文检索</a></nav><h1>'+esc(title)+'</h1>'+body+terms+'</main></html>',{status,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','referrer-policy':'same-origin','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
export async function createTibetanMarpaSearch({readFile,readGrant,authorizeRequest}){
  if(![readFile,readGrant,authorizeRequest].every(f=>typeof f==='function'))throw Error('Explicit source, rights and access required');
  const records=[], rightsText=await readFile('README.md');
  if(await sha256(rightsText)!==marpaRights)throw Error('Rights document mismatch');
  for(const [leaf,pin] of Object.entries(marpaFiles)){
    const path='brat/marpa/'+leaf+'.txt',raw=await readFile(path);
    if(await sha256(raw)!==pin)throw Error('Source mismatch '+leaf);
    const segments=Array.from(raw.matchAll(/[^།\r\n]+།/gu),m=>m[0].trim()).filter(s=>/[\p{L}]/u.test(s)).slice(0,4);
    if(segments.length!==4)throw Error('Unexpected source layout');
    for(const [i,text] of segments.entries()){
      const segmentId=leaf+'-'+(i+1);
      records.push({editionId:'marpa-'+leaf,segmentId,text,title:'玛尔巴传 · 藏文原文 '+segmentId,language:'bo',collection:'Classical-Tibetan-Corpus',materialType:'research',version:marpaVersion,
        sourceCommit:marpaVersion,sourceSha256:pin,segmentSha256:await sha256(text),locator:leaf+' · 转录句段 '+(i+1),sourceURL:base+path+'#L1',readURL:readPath+'/'+segmentId+'#passage'});
    }
  }
  const byId=new Map(records.map(r=>[r.segmentId,r]));
  async function readCurrent({request,editionId,segmentId}){
    const r=byId.get(segmentId);
    if(!r||r.editionId!==editionId)return null;
    const g=await readGrant({request,editionId,commit:marpaVersion,sha256:r.sourceSha256});
    if(g?.editionId!==editionId||g.commit!==marpaVersion||g.sha256!==r.sourceSha256||g.proof!==marpaRights||g.status!=='active'||g.search!==true||g.display!==true||!g.revision)return null;
    return {...r,rights:{status:'active',search:true,display:true,rag:false,embedding:false,revision:g.revision}};
  }
  const common={records,revision:'bo-marpa-'+marpaVersion,readCurrent};
  const keyword=createEvidenceSearch({enabled:true,authorizeRequest,repository:createLexicalRepository(common)});
  const phrase=createPhraseSearch({...common,authorizeRequest,scope:{unit:'marpa'}});
  return {service:keyword,async fetch(request){
    const url=new URL(request.url),main=url.pathname===tibetanPath;
    if(!main&&!url.pathname.startsWith(readPath+'/'))return null;
    if(url.origin!=='https://dharmagate.us'||url.search)return document('地址无效','',400);
    if(!main){
      if(!['GET','HEAD'].includes(request.method))return document('方法无效','',405);
      const id=url.pathname.slice(readPath.length+1),row=byId.get(id);
      if(!row)return document('片段未找到','',404);
      const current=await readCurrent({request,editionId:row.editionId,segmentId:id});
      if(!current)return document('来源当前不可读','',404);
      const citation=Object.fromEntries(['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256','locator','sourceURL','readURL'].map(k=>[k,row[k]]));
      const result=await keyword.readCitationSegment({request,citation:{...citation,rightsRevision:current.rights.revision}});
      if(!result.ok)return document('来源当前不可读','',404);
      return document(row.title,'<p>'+esc(row.locator)+' · 原文（bo）</p><blockquote lang="bo" id="passage">'+esc(result.text)+'</blockquote><a href="'+row.sourceURL+'">对照完整转录叶</a> · <a href="'+tibetanPath+'">继续藏文检索</a>',200,request.method==='HEAD');
    }
    const intro='<p>当前范围为《玛尔巴传》藏文原文两叶各四个句段。先查正文连续字串，保留藏文音节边界，可用空格代替音节点。未命中再查同段包含全部关键词的藏文结果，词序可不同。这里未收录译文。</p>';
    if(['GET','HEAD'].includes(request.method))return document('藏文正文检索',intro+form,200,request.method==='HEAD');
    if(request.method!=='POST')return document('方法无效','',405);
    if(request.headers.get('origin')!==url.origin||!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))return document('无效请求','',403);
    const reader=request.body?.getReader(),chunks=[];let size=0;
    if(!reader)return document('查询无效',form,400);
    for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return document('查询过长',form,413);}chunks.push(value);}
    const params=new URLSearchParams(await new Blob(chunks).text()),query=params.get('q');
    if([...params].length!==1||!query||query.trim().length<2||query.length>160)return document('查询无效',form,400);
    const input={request,query,filters:{language:'bo'},mode:'keyword',limit:3};
    let result=await phrase.search({...input,limit:records.length}),method='连续原句';
    if(result.ok){
      const key=phraseKey(query);
      // The shared phrase index also finds catalogue titles and ignores punctuation.
      // Verify its authorized candidates against this folio's body before describing a literal match.
      result={...result,items:result.items.filter(hit=>{
        const row=byId.get(hit.citation.segmentId);
        return key.length>0 && row && phraseKey(row.text).includes(key);
      }).slice(0,input.limit)};
    }
    if(result.ok&&!result.items.length){
      result=await keyword.search({...input,limit:records.length});
      if(result.ok){
        const terms=tokenize(query);
        result={...result,items:result.items.filter(hit=>{
          const words=new Set(tokenize(byId.get(hit.citation.segmentId).text));
          return terms.length>0&&terms.every(term=>words.has(term));
        }).slice(0,input.limit)};
      }
      method='同语种关键词回退';
    }
    if(!result.ok)return document('检索当前不可用',form,result.status||503);
    const entries=result.items.map(item=>'<article data-segment="'+esc(item.citation.segmentId)+'"><h2><a href="'+esc(item.citation.readURL)+'">'+esc(item.title)+'</a></h2><p>藏文原文 · bo</p><blockquote lang="bo">'+esc(item.snippet)+'</blockquote></article>').join('');
    return document('藏文正文检索',intro+form+'<p role="status">'+method+' · '+result.items.length+' 条结果</p>'+(entries||'<p>当前范围没有可核对的藏文结果。</p>'));
  }};
}
