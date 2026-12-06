import {queueBinding} from './steward-queue.mjs';
import {safeId} from './model.mjs';
import {missingSitePage} from '../earth/missing-site.mjs';
import {findDirectorySite} from '../earth/site-directory.mjs';
import {stewardPath,stewardSiteId,stewardPage,stewardStatement} from '../earth/steward-page.mjs';


async function formBody(request){
  if(!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''))return null;
  const reader=request.body?.getReader();if(!reader)return null;
  let length=0;const chunks=[];
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
      if(length>49152){await reader.cancel();return null;}chunks.push(value);}
  }finally{reader.releaseLock();}
  const body=new URLSearchParams(await new Blob(chunks).text());
  const supplement=body.has('supplementRevision');
  if(supplement&&(body.getAll('supplementRevision').length!==1||!/^\d{1,12}$/.test(body.get('supplementRevision'))||Number(body.get('supplementRevision'))<2))return null;
  if([...body.keys()].length!==(supplement?3:2)||body.getAll('statement').length!==1||body.getAll('requestId').length!==1||body.get('requestId').length>200)return null;
  return {statement:body.get('statement'),requestId:body.get('requestId'),...(supplement?{supplementRevision:Number(body.get('supplementRevision'))}:{})};
}

export function createStewardRoutes({store,principal,origin,clock,digest,sameActor,formTokens,ready}){
  return async(request,env,ctx)=>{
    const url=new URL(request.url),id=stewardSiteId(url.pathname),site=findDirectorySite('/monastery/earth/sites/'+id);
    if(!site)return missingSitePage(request,new Response(null,{status:404}));
    const lang=url.searchParams.getAll('lang').length===1&&url.searchParams.get('lang')==='en'?'en':'zh';
    const page=options=>stewardPage(request,site,lang,options);
    if(!ready()||!formTokens?.issue||!formTokens?.verify)return page({status:503,state:'unavailable',error:'service'});
    const redirect=()=>new Response(null,{status:303,headers:{location:stewardPath(site.id,lang,url),'cache-control':'private, no-store'}});
    const write=request.method==='POST';
    if(!write&&!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD, POST'}});
    if(write&&(url.origin!==origin||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'))
      return page({status:403,state:'unavailable',error:'form'});
    let form,draft={},revalidateActor,formState={};
    try{
      const action=write?'operations.submit':'operations.read';
      const resolve=()=>principal(request,action,undefined,env,ctx),actor=await resolve();
      const revalidate=async()=>{if(!sameActor(actor,await resolve()))throw Object.assign(Error('AUTH_CHANGED'),{status:403});};
      revalidateActor=revalidate;
      const key='steward.'+await digest([site.id,actor.subject]);
      const session=async()=>{const task=await store.get(key);await revalidate();return task;};
      const binding={user:{id:actor.subject},sessionId:await digest(['site-steward',site.id,actor.sessionRevision,actor.scope])};
      const forRevision=async revision=>revision?{user:binding.user,sessionId:await digest([binding.sessionId,'supplement',revision])}:binding;
      if(write){
        const candidate=await formBody(request);
        if(!candidate||!await formTokens.verify(candidate.requestId,await forRevision(candidate.supplementRevision)))
          return page({status:403,state:'unavailable',error:'form'});
        form=candidate;
      }
      const current=await session();
      const draftKey=await formTokens.stewardDraftKey(actor.subject,site.id);
      // The same account can receive a review decision while its application remains open.
      const draftView=await digest([binding.sessionId,current?.revision??0,current?.status??'new']);
      draft={draftKey,draftView,draftSlot:await digest(['draft-slot',draftKey]),expiresAt:actor.expiresAt};
      await revalidate();
      const issueForm=async revision=>{
        const submitter=await principal(request,'operations.submit',undefined,env,ctx);
        if(!sameActor(actor,submitter))throw Object.assign(Error('AUTH_CHANGED'),{status:403});
        const token=await formTokens.issue(await forRevision(revision));await revalidate();return token;
      };
      if(current){
        if(current.category!=='steward'||current.owner!==actor.subject||current.siteId!==site.id)throw Error('INVALID_APPLICATION');
        if(!['pending','needs-info','approved','rejected'].includes(current.status))throw Error('INVALID_APPLICATION_STATUS');
        if(current.status!=='needs-info')return write?redirect():page({state:current.status,...draft});
        formState={state:'needs-info',supplementRevision:current.revision,supplementTopic:current.supplementTopic};
        if(!write){
          const requestId=await issueForm(current.revision);
          return page({...formState,requestId,...draft});
        }
        if(form.supplementRevision!==current.revision)return page({status:409,state:'unavailable',error:'form'});
      }else if(form?.supplementRevision){
        return page({status:409,state:'unavailable',error:'form'});
      }
      if(!write)return page({requestId:await issueForm(),...draft});
      const result=stewardStatement(form.statement);
      if(result.error)return page({status:422,error:result.error,...form,...formState,...draft});
      const at=clock();
      if(current){
        const task={...current,status:'pending',supplement:result.statement,revision:current.revision+1,updatedAt:at};
        await store.commit({requestId:await digest(form.requestId),digest:await digest(['steward-supplement',site.id,current.revision,result.statement]),
          task,expectedRevision:current.revision,event:{actor:actor.subject,siteId:site.id,fromStatus:'needs-info',toStatus:'pending',revision:task.revision,at},
          result:{id:key,status:'pending'}},{request,actor,action,taskId:key,siteId:site.id,evidencePins:[],env,ctx,revalidate});
        await revalidate();return redirect();
      }
      const task={id:key,category:'steward',owner:actor.subject,siteId:site.id,statement:result.statement,
        status:'pending',revision:1,createdAt:at,updatedAt:at};
      try{
        await store.commit({requestId:await digest(form.requestId),digest:await digest(['steward',site.id,result.statement]),task,
          expectedRevision:0,event:{actor:actor.subject,siteId:site.id,revision:1,status:'pending',at},result:{id:key,status:'pending'}},
          {request,actor,action,taskId:key,siteId:site.id,evidencePins:[],env,ctx,revalidate});
      }catch(error){
        if(error.code!=='STALE_REVISION')throw error;
        const saved=await session();if(saved?.owner!==actor.subject||saved.siteId!==site.id||saved.category!=='steward')throw error;
      }
      await revalidate();
      return redirect();
    }catch(error){
      if(error.status===401)return page({status:401,state:'signin'});
      if(error.status===403)return page({status:403,state:'unavailable',error:'denied'});
      if(error.code==='STALE_REVISION'&&form?.supplementRevision)return page({status:409,state:'unavailable',error:'form'});
      if(form&&draft.draftKey){
        try{await revalidateActor();return page({status:503,error:'service',...form,...formState,...draft});}catch{}
      }
      return page({status:503,state:'unavailable',error:'service'});
    }
  };
}

export const stewardReviewRoute=path=>/^\/api\/operations\/stewards\/(steward\.[a-f0-9]{64})\/review$/.exec(path)?.[1];

export function createStewardReview({formTokens,store,principal,origin,readBody,digest,clock,sameActor,fail,json}){
  return async(request,taskId,env,ctx)=>{
    if(request.method!=='POST')fail(405,'METHOD_NOT_ALLOWED');
    if(new URL(request.url).search)fail(400,'INVALID_QUERY');
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-operations')!=='1')fail(403,'CSRF_REJECTED');
    const action='operations.review',resolve=()=>principal(request,action,taskId,env,ctx),actor=await resolve();
    if(actor.scope!=='all')fail(403,'ACTION_DENIED');
    const revalidate=async()=>{if(!sameActor(actor,await resolve()))fail(403,'AUTH_CHANGED');};
    const body=await readBody(request);
    if(!body||Object.keys(body).some(k=>!['requestId','expectedRevision','status','supplementTopic'].includes(k))||!safeId(body.requestId)||
       !Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||!['approved','rejected','needs-info'].includes(body.status)||
       (body.status==='needs-info'?!['source','plan'].includes(body.supplementTopic):body.supplementTopic!==undefined))fail(400,'INVALID_REVIEW');
    const task=await store.get(taskId);await revalidate();
    if(task?.category!=='steward')fail(404,'NOT_FOUND');
    const view=request.headers.get('x-dg-steward-view');
    if(view!==null&&!await formTokens?.verify(view,await queueBinding(actor,task.siteId,digest)))fail(403,'AUTH_CHANGED');
    if(task.owner===actor.subject)fail(403,'INDEPENDENT_REVIEWER_REQUIRED');
    const requestDigest=await digest([action,taskId,body.status,body.expectedRevision,...(body.supplementTopic?[body.supplementTopic]:[])]);
    const previous=await store.receipt(actor.subject,body.requestId);
    // Receipt reads can outlive the session or the review grant, even for conflicting replays.
    await revalidate();
    if(previous){
      if(previous.digest!==requestDigest)fail(409,'IDEMPOTENCY_CONFLICT');
      return json(previous.result);
    }
    if(task.status!=='pending'||task.revision!==body.expectedRevision)fail(409,'STALE_REVISION');
    const at=clock(),revision=task.revision+1;
    const result={id:taskId,status:body.status,revision};
    await store.commit({task:{...task,status:body.status,revision,updatedAt:at,...(body.supplementTopic?{supplementTopic:body.supplementTopic}:{})},result,
      event:{actor:actor.subject,siteId:task.siteId,fromStatus:task.status,toStatus:body.status,revision,at,...(body.supplementTopic?{supplementTopic:body.supplementTopic}:{})},
      expectedRevision:body.expectedRevision,digest:requestDigest,requestId:body.requestId},
      {request,actor,action,taskId,siteId:task.siteId,evidencePins:[],env,ctx,revalidate});
    await revalidate();return json(result);
  };
}
