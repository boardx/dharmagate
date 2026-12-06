import {createHuazangGuide} from './huazang-guide.mjs';
const path='/monastery/earth/sites/DG-01/guide/huazang';
const internalHeaders=['rsc','next-router-state-tree','next-router-prefetch','next-router-segment-prefetch','next-url','purpose','sec-purpose','next-action','upgrade'];
/** Add only a missing public guide route. Existing auth/errors/pages always win. */
export function attachHuazangGuide(base){
 if(!base||typeof base.fetch!=='function')throw new TypeError('Existing application fetch is required');
 const guide=createHuazangGuide(),adapter=Object.create(base);
 Object.defineProperty(adapter,'fetch',{value:async function(request,env,ctx){
  const url=new URL(request.url),isGuide=url.pathname===path||url.pathname===path+'/';
  const response=await base.fetch.call(base,request,env,ctx);
  if(!isGuide||internalHeaders.some(name=>request.headers.has(name))||response.status!==404)return response;
  const replacement=await guide.fetch(request);
  if(response.body)await response.body.cancel().catch(()=>{});
  return replacement;
 }});
 return adapter;
}
