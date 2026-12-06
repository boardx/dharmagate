import {canonReaderLink} from './canon-reader-link.mjs';
// Store only the citation that the retrieval service actually returned. A key
// identifies metadata, never grants access to the source or an archived copy.
import {materialTypeLabel} from './material-type.mjs';
const base='/resources/search/citation/';
const keys=['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256','rightsRevision','locator','sourceURL','readURL'];
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unavailable='此引用当前不可用。';
export async function citationAddress(ref){
  const content=JSON.stringify(keys.map(key=>ref[key]));
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));
  return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
}

export function sqliteCitationLocations(db,{readOnly=false}={}){
  if(readOnly){
    const exists=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='dg_search_citation_locations'").get();
    if(!exists)return {get:()=>null};
  }else db.exec('CREATE TABLE IF NOT EXISTS dg_search_citation_locations(key TEXT PRIMARY KEY, citation TEXT NOT NULL)');
  const store={
    get(key){const row=db.prepare('SELECT citation FROM dg_search_citation_locations WHERE key=?').get(key);return row&&JSON.parse(row.citation);}
  };
  if(!readOnly)store.put=(key,ref)=>{
    db.prepare('INSERT OR IGNORE INTO dg_search_citation_locations VALUES(?,?)').run(key,JSON.stringify(ref));
  };
  return store;
}

export async function loadPinnedCitation(store,key){
  if(!/^[a-f0-9]{64}$/.test(key))return null;
  const ref=await store.get(key);
  return ref && await citationAddress(ref)===key?ref:null;
}

export async function attachCitationLocations(result,store){
  if(!result?.ok||!Array.isArray(result.items)||!store)return result;
  const items=await Promise.all(result.items.map(async item=>{
    const key=await citationAddress(item.citation);
    await store.put(key,item.citation);
    return {...item,citationLocation:base+key};
  }));
  return {...result,items};
}

export async function attachAnswerLocations(result,store){
  if(!result?.ok||!Array.isArray(result.claims)||!store)return result;
  const claims=await Promise.all(result.claims.map(async claim=>{
    const bound=await attachCitationLocations({ok:true,items:claim.evidence},store);
    return {...claim,evidence:bound.items};
  }));
  return {...result,claims};
}

export async function privateBookmarkLink(request,store,key){
  if(typeof store?.canBookmark!=='function'||!/^[a-f0-9]{64}$/.test(key))return '';
  try{return await store.canBookmark(request,key)?' · <a href="/study#bookmark='+key+'">收藏到私人书房</a>':'';}catch{return '';}
}

export async function bookmarkFromReader(request,store,citation){
  if(typeof store?.canBookmark!=='function')return '';
  try{
    const key=await citationAddress(citation);
    await store.put(key,citation);
    return await privateBookmarkLink(request,store,key);
  }catch{return '';}
}

export async function readCitationLocation(request,service,store){
  const url=new URL(request.url);
  if(!url.pathname.startsWith(base))return null;
  const response=(code,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>引用位置</title><main><h1>引用位置</h1>'+body+'</main></html>',{
    status:code,headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store',
      'referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
  const key=url.pathname.slice(base.length);
  if(!store||!service||url.origin!=='https://dharmagate.us'||url.search||!/^[a-f0-9]{64}$/.test(key))return response(404,unavailable);
  if(!['GET','HEAD'].includes(request.method))return response(405,'此地址仅支持读取。');
  try{
    const ref=await loadPinnedCitation(store,key);
    if(!ref)return response(404,unavailable);
    const current=typeof service.readCitationSegment==='function'?await service.readCitationSegment({request,citation:ref}):
      await service.validateCitation({request,citation:ref});
    if(current.ok){
      const actual=current.citation;
      if(!actual||await citationAddress(actual)!==key)return response(404,unavailable);
      const bookmark=await privateBookmarkLink(request,store,key);
      return response(200,'<p>'+esc(materialTypeLabel(current.materialType))+'</p><p>'+esc(current.sourceContext?'来源语境：'+current.sourceContext.tradition+' · '+current.sourceContext.provenance:'此版本的传统归属尚待核实。')+'</p><p>当前版本 · '+esc(actual.version)+' · '+esc(actual.locator)+'</p><p>片段 '+esc(actual.segmentId)+'</p><p>片段 SHA-256 '+esc(actual.segmentSha256)+'</p>'+(typeof current.text==='string'?'<blockquote>'+esc(current.text)+'</blockquote>':'')+'<a href="'+esc(canonReaderLink(actual))+'">阅读该版本片段</a>'+bookmark);
    }
    if(!['CITATION_CHANGED','EVIDENCE_CHANGED','RESOURCE_ACCESS_DENIED','SOURCE_UNAVAILABLE','SEARCH_SOURCE_UNAVAILABLE'].includes(current.error))
      return response(current.status>=500?503:404,unavailable);
    const result=await service.resolveCitationMetadata?.({request,citation:ref}), m=result?.metadata;
    if(result?.ok&&m?.status==='withdrawn'&&m.code==='RESOURCE_WITHDRAWN')
      return response(410,'此资源已撤回，原片段及阅读入口已停用。');
    if(result?.ok&&m?.status==='historical'&&m.descriptor?.editionId===ref.editionId&&m.descriptor.segmentId===ref.segmentId&&
       m.descriptor.version===ref.version&&m.descriptor.sourceCommit===ref.sourceCommit&&
       m.descriptor.sourceSha256===ref.sourceSha256&&m.descriptor.segmentSha256===ref.segmentSha256)
      return response(200,'<p>历史版本 · '+esc(ref.version)+' · 片段 '+esc(ref.segmentId)+'</p><p>原件 SHA-256 '+esc(ref.sourceSha256)+'</p><p>片段 SHA-256 '+esc(ref.segmentSha256)+'</p><p>此记录保留旧定位；当前未获准从这里读取历史正文。</p>');
    return response(404,unavailable);
  }catch{return response(503,unavailable);}
}
