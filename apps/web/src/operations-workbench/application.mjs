import {OperationsFault,fail,safeId,validateSubmission,validateReview,verifiedEvidence,checkReplacement,taskDto} from './model.mjs';
import {operationsPage,operationsClient} from './page.mjs';
export const OPERATIONS_BASE='/api/operations/tasks';
export const OPERATIONS_PAGE='/admin/workbench';
const SCRIPT='/_dharmagate/operations/client.js';
const headers={'cache-control':'private, no-store','vary':'Cookie, Origin','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const json=(data,status=200)=>Response.json(data,{status,headers});
async function readBody(request){
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''))fail(415,'JSON_REQUIRED');
  const reader=request.body?.getReader();if(!reader)fail(400,'INVALID_BODY');let size=0,parts=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12288){await reader.cancel();fail(413,'BODY_TOO_LARGE');}parts.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail(400,'INVALID_BODY');}
}
const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(x=>x.toString(16).padStart(2,'0')).join('');
const sameActor=(a,b)=>a.subject===b.subject&&a.sessionRevision===b.sessionRevision&&a.scope===b.scope;
/**
 * authorize is trusted server code, not a request-provided role or ID.
 * A grant must be {allowed:true, subject, sessionRevision, expiresAt:number, scope:'own'|'all'}.
 * D1 mutationGuard must additionally validate current DB session, unique identity,
 * action grant, owner scope and all evidencePins in the same transaction.
 */
export function createOperationsWorkbench({enabled=false,store,authorize,readEvidence,origin='https://dharmagate.us',clock=()=>Date.now(),allowSyntheticStore=false}={}){
  let configured=false;try{const u=new URL(origin);configured=u.origin===origin&&u.protocol==='https:';}catch{}
  const ready=()=>enabled===true&&configured&&store&&typeof authorize==='function'&&typeof readEvidence==='function'&&(store.kind==='d1'||allowSyntheticStore===true&&store.kind==='synthetic-memory');
  async function principal(request,action,taskId,env,ctx){
    const result=await authorize(request,{action,taskId},env,ctx);
    if(!result)fail(401,'AUTH_REQUIRED');
    if(result.allowed!==true)fail(403,'ACTION_DENIED');
    if(!safeId(result.subject)||!safeId(result.sessionRevision)||!Number.isFinite(result.expiresAt)||result.expiresAt<=clock()||!['own','all'].includes(result.scope))fail(401,'AUTH_REQUIRED');
    return {subject:result.subject,sessionRevision:result.sessionRevision,expiresAt:result.expiresAt,scope:result.scope};
  }
  return {async fetch(request,env,ctx){
    const url=new URL(request.url),path=url.pathname;
    if(path!==OPERATIONS_PAGE&&path!==SCRIPT&&path!==OPERATIONS_BASE&&!path.startsWith(OPERATIONS_BASE+'/'))return null;
    try{
      if(!ready())fail(503,'OPERATIONS_NOT_CONFIGURED');
      if(url.origin!==origin)fail(400,'INVALID_ORIGIN');
      if(path===SCRIPT){if(!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');return new Response(request.method==='HEAD'?null:operationsClient,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});}
      const write=request.method==='POST';if(!['GET','HEAD','POST'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
      if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-operations')!=='1'))fail(403,'CSRF_REJECTED');
      const suffix=path.startsWith(OPERATIONS_BASE)?path.slice(OPERATIONS_BASE.length):'',review=suffix.match(/^\/([A-Za-z0-9._:-]{1,100})\/review$/),detail=suffix.match(/^\/([A-Za-z0-9._:-]{1,100})$/);
      if(path!==OPERATIONS_PAGE&&suffix&&!review&&!detail)fail(404,'NOT_FOUND');
      if(review&&!write||detail&&write||path===OPERATIONS_PAGE&&write)fail(405,'METHOD_NOT_ALLOWED');
      const action=path===OPERATIONS_PAGE?'operations.workbench':write?(review?'operations.review':'operations.submit'):'operations.read';
      const taskId=review?.[1]||detail?.[1],actor=await principal(request,action,taskId,env,ctx);
      const revalidate=async()=>{const current=await principal(request,action,taskId,env,ctx);if(!sameActor(actor,current))fail(403,'AUTH_CHANGED');};
      if(path===OPERATIONS_PAGE){if(actor.scope!=='all')fail(403,'ACTION_DENIED');if(url.search)fail(400,'INVALID_QUERY');const tasks=await store.list({offset:0,limit:26});await revalidate();return new Response(request.method==='HEAD'?null:operationsPage(tasks.slice(0,25),tasks.length>25),{headers:{...headers,'content-type':'text/html;charset=utf-8'}});}
      if(!write){
        let payload;
        if(detail){if(url.search)fail(400,'INVALID_QUERY');const task=await store.get(taskId);if(!task||actor.scope!=='all'&&task.owner!==actor.subject)fail(404,'NOT_FOUND');payload=taskDto(task,await store.events(task.id));}
        else{for(const key of url.searchParams.keys())if(!['offset','status'].includes(key)||url.searchParams.getAll(key).length!==1)fail(400,'INVALID_QUERY');const offset=Number(url.searchParams.get('offset')||0),status=url.searchParams.get('status')||undefined;if(!Number.isSafeInteger(offset)||offset<0||offset>10000||status&&!['open','triaged','resolved','rejected'].includes(status))fail(400,'INVALID_QUERY');const tasks=await store.list({owner:actor.scope==='all'?null:actor.subject,offset,limit:26,status});payload={private:true,items:tasks.slice(0,25).map(t=>taskDto(t).task),hasMore:tasks.length>25,sourceAccessGranted:false};}
        await revalidate();return request.method==='HEAD'?new Response(null,{headers}):json(payload);
      }
      if(url.search)fail(400,'INVALID_QUERY');
      const body=await readBody(request),validated=review?validateReview(body):validateSubmission(body),requestDigest=await digest({action,taskId:taskId||null,body:validated});
      const previous=await store.receipt(actor.subject,validated.requestId);
      if(previous){if(previous.digest!==requestDigest)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return json({...previous.result,idempotent:true,operationResult:true});}
      let task,event,evidencePins=[];const at=clock();
      if(review){const current=await store.get(taskId);if(!current||actor.scope!=='all'&&current.owner!==actor.subject)fail(404,'NOT_FOUND');validateReview(body,current);if(current.owner===actor.subject&&['resolved','rejected'].includes(validated.status))fail(403,'INDEPENDENT_REVIEWER_REQUIRED');let replacement;
        if(validated.replacement){replacement=verifiedEvidence(await readEvidence(validated.replacement,{request,actor,env,ctx}),validated.replacement);checkReplacement(current,replacement);evidencePins.push(replacement);}
        task={...current,status:validated.status,revision:current.revision+1,updatedAt:at,...(replacement?{replacement}:{})};event={fromStatus:current.status,toStatus:task.status,reason:validated.reason,at,actor:actor.subject};
      }else{const evidence=verifiedEvidence(await readEvidence(validated.evidence,{request,actor,env,ctx}),validated.evidence);evidencePins.push(evidence);task={id:crypto.randomUUID(),owner:actor.subject,title:validated.title,description:validated.description,category:validated.category,evidence,status:'open',revision:1,createdAt:at,updatedAt:at};event={fromStatus:null,toStatus:'open',reason:'submitted',at,actor:actor.subject};}
      const result={id:task.id,status:task.status,revision:task.revision,sourceTextModified:false,rightsModified:false};
      const context={request,actor,action,taskId:task.id,evidencePins,env,ctx,revalidate};
      const receipt=await store.commit({requestId:validated.requestId,digest:requestDigest,task,event,expectedRevision:review?validated.expectedRevision:0,result},context);await revalidate();return json(receipt,review?200:201);
    }catch(error){return error instanceof OperationsFault?json({error:error.code},error.status):json({error:'OPERATIONS_UNAVAILABLE'},503);}
  }};
}
