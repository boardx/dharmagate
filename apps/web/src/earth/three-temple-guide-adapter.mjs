import {createHuazangGuide} from './huazang-guide.mjs';
import {createBaoguoGuide} from './baoguo-guide.mjs';
import {createWannianGuide} from './wannian-guide.mjs';
const path='/monastery/earth/sites/DG-01/guide/huazang';
const internalHeaders=['rsc','next-router-state-tree','next-router-prefetch','next-router-segment-prefetch','next-url','purpose','sec-purpose','next-action','upgrade'];
/** Add only a missing public guide route. Existing auth/errors/pages always win. */
export function attachThreeTempleGuides(base){
 if(!base||typeof base.fetch!=='function')throw new TypeError('Existing application fetch is required');
 const guides=[createHuazangGuide(),createBaoguoGuide(),createWannianGuide()],adapter=Object.create(base);
 Object.defineProperty(adapter,'fetch',{value:async function(request,env,ctx){
  const url=new URL(request.url),isGuide=[path,path.replace('huazang','baoguo'),path.replace('huazang','wannian')].some(p=>url.pathname===p||url.pathname===p+'/');
  const response=await base.fetch.call(base,request,env,ctx);
  if(!isGuide||internalHeaders.some(name=>request.headers.has(name))||response.status!==404||response.headers.has('set-cookie'))return response;
  let replacement=null;for(const guide of guides){replacement=await guide.fetch(request);if(replacement)break}if(!replacement)return response;
  // Cancelling a cloned response can wait for its other branch to finish.
  // Release this branch without delaying the independent replacement page.
  if(response.body)void response.body.cancel().catch(()=>{});
  return replacement;
 }});
 return adapter;
}
