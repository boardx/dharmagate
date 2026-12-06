import {monasteryInternalHeaders} from '../monastery-map-redirect.mjs';

// Recover a missing public directory ID while preserving upstream documents, APIs and auth challenges.
export function missingSitePage(request,prior){
  const type=prior.headers.get('content-type')?.split(';')[0];
  const accept=request.headers.get('accept');
  const ranges=accept?.toLowerCase().split(',').map(part=>part.trim().split(';').map(s=>s.trim()))??[];
  const html=ranges.find(([type])=>type==='text/html')??ranges.find(([type])=>type==='text/*')??ranges.find(([type])=>type==='*/*');
  const q=html?.slice(1).find(part=>part.startsWith('q='));
  const weight=q?Number(q.slice(2)):1;
  if(prior.status!==404||type&&type!=='text/plain'||prior.headers.has('www-authenticate')||prior.headers.has('set-cookie')||
    !['HEAD','GET'].includes(request.method)||monasteryInternalHeaders.some(name=>request.headers.has(name))||
    accept&&(!html||!(weight>0&&weight<=1)))return prior;
  const url=new URL(request.url),en=url.searchParams.getAll('lang').length===1&&url.searchParams.get('lang')==='en';
  const lang=en?'en':'zh',title=en?'Site not found':'未找到道场';
  const body='<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+title+'</title><main><h1>'+title+'</h1><p>'+(en?'This link has an unlisted site number. Choose a site in the directory.':'此链接的地点编号未收录。请从目录选择道场。')+
    '</p><a href="/monastery/earth?lang='+lang+'&amp;view=text">'+(en?'Open the site directory':'打开道场目录')+'</a></main></html>';
  if(prior.body)void prior.body.cancel().catch(()=>{});
  return new Response(request.method==='HEAD'?null:body,{status:404,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','vary':'Accept',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
  }});
}
