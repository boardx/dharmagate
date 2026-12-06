import {m9RoomScript,m9RoomClient} from '../earth/m9-event-browser.mjs';
import {createHostedEvents} from './hosted-events.mjs';
import {eventAdmin,isEventPath} from './event-paths.mjs';
import {createCommunityGuides} from './community-guides.mjs';
import {isGuideRoute,guideEditor,guideReview} from './guide-paths.mjs';
import {createWaymarks} from './waymarks.mjs';
import {isWaymarkRoute,waymarksAdmin,reviewPath as waymarkSubmissions} from './waymark-paths.mjs';
import {intakeView,intakePath} from './intake.mjs';
import {createStewardQueue,stewardQueueStatus,stewardQueuePath,stewardQueueScript,stewardQueueClient} from './steward-queue.mjs';
import {stewardScript,stewardClient} from '../earth/steward-client.mjs';
import {createStewardRoutes,stewardReviewRoute,createStewardReview} from './steward.mjs';
import {stewardSiteId} from '../earth/steward-page.mjs';
import {createManagedRightsLedger} from './managed-rights.mjs';
import {createRightsRoutes,isRightsRoute} from './rights-routes.mjs';
import {createTeacherRoutes,isTeacherRoute} from './teacher.mjs';
import {confirmInstitution,reviewState,rightsPin} from './institution.mjs';
import {institutionPage,institutionClient} from './institution-page.mjs';
import {OperationsFault,fail,safeId,validateSubmission,validateReview,verifiedEvidence,checkReplacement,taskDto} from './model.mjs';
import {operationsPage,operationsClient} from './page.mjs';
export const OPERATIONS_BASE='/api/operations/tasks';
export const OPERATIONS_PAGE='/admin/workbench';
export const INSTITUTION_PAGE='/institutions/submit';
const INSTITUTION_SCRIPT='/_dharmagate/operations/institution.js';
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
const workbenchMark=actor=>digest(['operations.workbench',actor.subject,actor.sessionRevision,actor.scope]);
const sameActor=(a,b)=>a.subject===b.subject&&a.sessionRevision===b.sessionRevision&&a.scope===b.scope;
/**
 * authorize is trusted server code, not a request-provided role or ID.
 * A grant must be {allowed:true, subject, sessionRevision, expiresAt:number, scope:'own'|'all'}.
 * D1 mutationGuard must additionally validate current DB session, unique identity,
 * action grant, owner scope, all evidencePins and any institutionPin in the same transaction.
 */
export function createOperationsWorkbench({enabled=false,adminHome=false,store,authorize,readEvidence,publicEvidenceReferences,rightsLedger,authorizeMediaRead,readRightsInventory,cleanupAdapters,readTeacherGrant,canReviewSiteRecord,stewardFormTokens,intakeBinding,origin='https://dharmagate.us',clock=()=>Date.now(),allowSyntheticStore=false,allowLoopbackPreview=false,eventLoginReturnEnabled=false,m9PilotEnabled=false,m9RoomAvailable=false}={}){
  const managedRightsLedger=store?.get?createManagedRightsLedger(store,{authorizeMediaRead}):null;
  rightsLedger??=managedRightsLedger;
  let configured=false;try{const u=new URL(origin);configured=u.origin===origin&&(u.protocol==='https:'||allowLoopbackPreview&&u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname));}catch{}
  const ready=(needsEvidence=true)=>enabled===true&&configured&&store&&typeof authorize==='function'&&(!needsEvidence||typeof readEvidence==='function')&&(store.kind==='d1'||allowSyntheticStore===true&&store.kind==='synthetic-memory');
  async function principal(request,action,taskId,env,ctx){
    const result=await authorize(request,{action,taskId},env,ctx);
    if(!result)fail(401,'AUTH_REQUIRED');
    if(result.allowed!==true)fail(403,'ACTION_DENIED');
    if(!safeId(result.subject)||!safeId(result.sessionRevision)||!Number.isFinite(result.expiresAt)||result.expiresAt<=clock()||!['own','all'].includes(result.scope))fail(401,'AUTH_REQUIRED');
    return {subject:result.subject,sessionRevision:result.sessionRevision,expiresAt:result.expiresAt,scope:result.scope};
  }
  const events=createHostedEvents({store,principal,digest,clock,origin,headers,sameActor,eventLoginReturnEnabled,m9PilotEnabled,m9RoomAvailable});
  const guides=createCommunityGuides({store,rightsLedger,principal,origin,digest,clock,headers,sameActor});
  const waymarks=createWaymarks({store,principal,origin,digest,clock,headers,sameActor});
  const steward=createStewardRoutes({store,principal,origin,clock,digest,sameActor,formTokens:stewardFormTokens,ready:()=>ready(false)});
  const queueStewards=createStewardQueue({store,principal,sameActor,headers,digest,canReviewSiteRecord,formTokens:stewardFormTokens,ready:()=>ready(false)});
  const reviewSteward=createStewardReview({formTokens:stewardFormTokens,store,principal,origin,readBody,digest,clock,sameActor,fail,json});
  const rights=createRightsRoutes({store,principal,readEvidence,inventory:readRightsInventory,adapters:cleanupAdapters,readBody,digest,headers,json,origin,clock,sameActor});
  const teacher=createTeacherRoutes({store,principal,readTeacherGrant,readEvidence,readBody,digest,headers,json,origin,clock,sameActor});
  async function visibleTasks(tasks){
    return Promise.all(tasks.slice(0,25).map(async task=>({
      ...taskDto(task).task,...(task.institution?{institutionReviewState:await reviewState(task,rightsLedger,clock())}:{})
    })));
  }
  const homeEnabled=enabled===true&&adminHome===true;
  const app={eventAdmission:async(...args)=>{if(!ready(false))fail(503,'OPERATIONS_NOT_CONFIGURED');return events.admission(...args);},
    async m9EventAdmission(...args){
      if(!ready(false))fail(503,'OPERATIONS_NOT_CONFIGURED');
      return events.m9Admission(...args);
    },managedRightsLedger,adminHome:homeEnabled,async fetch(request,env,ctx,assetStorage,feedback,publicationReview=false){
    const url=new URL(request.url),isHome=homeEnabled&&url.pathname==='/admin',path=isHome?OPERATIONS_PAGE:url.pathname;
    if(path===m9RoomScript&&m9PilotEnabled&&m9RoomAvailable&&url.origin===origin){
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
      return new Response(request.method==='HEAD'?null:m9RoomClient,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});
    }
    const stewardTask=stewardReviewRoute(path);
    if(!isEventPath(path)&&!isGuideRoute(path)&&!isWaymarkRoute(path)&&path!==intakePath&&path!==stewardQueueStatus&&path!==stewardQueuePath&&path!==stewardQueueScript&&!stewardTask&&path!==stewardScript&&!stewardSiteId(path)&&!isRightsRoute(path)&&!isTeacherRoute(path)&&path!==INSTITUTION_PAGE&&path!==INSTITUTION_SCRIPT&&path!==OPERATIONS_PAGE&&path!==SCRIPT&&path!==OPERATIONS_BASE&&!path.startsWith(OPERATIONS_BASE+'/'))return null;
    try{
      if(isEventPath(path)){if(!ready(false))fail(503,'OPERATIONS_NOT_CONFIGURED');return await events.handle(request,env,ctx);}
      if(isGuideRoute(path)||isWaymarkRoute(path)){
        if(!ready(false))fail(503,'OPERATIONS_NOT_CONFIGURED');
        return await (isGuideRoute(path)?guides:waymarks)(request,env,ctx,assetStorage);
      }
      if([stewardQueuePath,stewardQueueStatus].includes(path)&&url.origin===origin)return await queueStewards(request,env,ctx);
      if((stewardTask||path===stewardScript||path===stewardQueueScript)&&url.origin===origin){
        if(!ready(false))fail(503,'OPERATIONS_NOT_CONFIGURED');
        if(stewardTask)return await reviewSteward(request,stewardTask,env,ctx);
        if(!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
        return new Response(request.method==='HEAD'?null:path===stewardQueueScript?stewardQueueClient:stewardClient,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});
      }
      if(stewardSiteId(path)&&url.origin===origin)return await steward(request,env,ctx);
      if(!ready())fail(503,'OPERATIONS_NOT_CONFIGURED');
      if(url.origin!==origin)fail(400,'INVALID_ORIGIN');
      if(path===intakePath)return await intakeView(request,{binding:intakeBinding,principal,sameActor,origin,headers,digest,env,ctx});
      if(isRightsRoute(path))return await rights(request,env,ctx,publicationReview);
      if(isTeacherRoute(path))return await teacher(request,env,ctx);
      if(path===SCRIPT||path===INSTITUTION_SCRIPT){if(!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');return new Response(request.method==='HEAD'?null:(path===SCRIPT?operationsClient:institutionClient),{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});}
      if(path===INSTITUTION_PAGE){
        if(!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
        if(url.search)fail(400,'INVALID_QUERY');
        const actor=await principal(request,'operations.submit',undefined,env,ctx);
        const rows=await store.list({owner:actor.subject,category:'institution',offset:0,limit:25});
        const current=await principal(request,'operations.submit',undefined,env,ctx);
        if(!sameActor(actor,current))fail(403,'AUTH_CHANGED');
        const references=publicEvidenceReferences?.();
        if(references?.length===0&&!rows.length)fail(503,'EVIDENCE_NOT_AVAILABLE');
        return new Response(request.method==='HEAD'?null:institutionPage(rows,references),{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
      }
      const write=request.method==='POST';if(!['GET','HEAD','POST'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
      if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-operations')!=='1'))fail(403,'CSRF_REJECTED');
      const suffix=path.startsWith(OPERATIONS_BASE)?path.slice(OPERATIONS_BASE.length):'',review=suffix.match(/^\/([A-Za-z0-9._:-]{1,100})\/review$/),detail=suffix.match(/^\/([A-Za-z0-9._:-]{1,100})$/);
      if(path!==OPERATIONS_PAGE&&suffix&&!review&&!detail)fail(404,'NOT_FOUND');
      if(review&&!write||detail&&write||path===OPERATIONS_PAGE&&write)fail(405,'METHOD_NOT_ALLOWED');
      const action=path===OPERATIONS_PAGE?'operations.workbench':write?(review?'operations.review':'operations.submit'):'operations.read';
      const taskId=review?.[1]||detail?.[1],actor=await principal(request,action,taskId,env,ctx);
      const submittedMark=write?request.headers.get('x-dg-workbench-session'):null;
      if(submittedMark!==null){
        const viewer=await principal(request,'operations.workbench',undefined,env,ctx);
        if(viewer.scope!=='all'||viewer.subject!==actor.subject||viewer.sessionRevision!==actor.sessionRevision||
          submittedMark!==await workbenchMark(viewer))fail(403,'AUTH_CHANGED');
      }
      const revalidate=async()=>{const current=await principal(request,action,taskId,env,ctx);if(!sameActor(actor,current))fail(403,'AUTH_CHANGED');};
      if(path===OPERATIONS_PAGE){
        if(actor.scope!=='all')fail(403,'ACTION_DENIED');
        if(url.search)fail(400,'INVALID_QUERY');
        const sessionMark=await workbenchMark(actor);
        const pageHeaders={...headers,'content-type':'text/html;charset=utf-8','x-dg-workbench-session':sessionMark};
        if(request.method==='HEAD'){await revalidate();return new Response(null,{headers:pageHeaders});}
        const tasks=await store.list({offset:0,limit:26});
        const items=await visibleTasks(tasks);
        const candidates=[
          ...(feedback?.feedbackAdmin===true?['/admin/feedback']:[]),
          ...(typeof readTeacherGrant==='function'?['/teacher/workbench']:[]),
          ...(intakeBinding?.fetch?[intakePath]:[]),
          ...(stewardFormTokens?.issue&&stewardFormTokens?.verify&&store.stewardQueue?[stewardQueuePath]:[]),
          INSTITUTION_PAGE,'/admin/rights',waymarksAdmin,guideEditor,guideReview,eventAdmin
        ];
        let links=candidates;
        if(request.method==='GET'){
          const checked=await Promise.all(candidates.map(async destination=>{
            const controller=new AbortController();
            let timer;
            try{
              const probe=new Request(new URL(destination,origin),{method:'HEAD',headers:request.headers,signal:controller.signal});
              const limit=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},1500);});
              const response=await Promise.race([destination==='/admin/feedback'?feedback.fetch(probe,env,ctx):app.fetch(probe,env,ctx),limit]);
              return response?.ok?destination:null;
            }catch{return null;}finally{clearTimeout(timer);}
          }));
          links=checked.filter(Boolean);
        }
        await revalidate();
        return new Response(operationsPage(items,tasks.length>25,links,isHome,sessionMark,Math.max(0,actor.expiresAt-clock()),publicEvidenceReferences?.()),{headers:pageHeaders});
      }
      if(!write){
        let payload;
        if(detail){if(url.search)fail(400,'INVALID_QUERY');const task=await store.get(taskId);if(!task||['course','asset-rights','steward','waymark','waymark-submission','community-guide','hosted-event'].includes(task.category)||actor.scope!=='all'&&task.owner!==actor.subject)fail(404,'NOT_FOUND');payload=taskDto(task,await store.events(task.id));if(task.institution)payload.institutionReviewState=await reviewState(task,rightsLedger,clock());}
        else{for(const key of url.searchParams.keys())if(!['offset','status'].includes(key)||url.searchParams.getAll(key).length!==1)fail(400,'INVALID_QUERY');const offset=Number(url.searchParams.get('offset')||0),status=url.searchParams.get('status')||undefined;if(!Number.isSafeInteger(offset)||offset<0||offset>10000||status&&!['open','triaged','resolved','rejected'].includes(status))fail(400,'INVALID_QUERY');const tasks=await store.list({owner:actor.scope==='all'?null:actor.subject,offset,limit:26,status});payload={private:true,items:await visibleTasks(tasks),hasMore:tasks.length>25,sourceAccessGranted:false};}
        await revalidate();return request.method==='HEAD'?new Response(null,{headers}):json(payload);
      }
      if(url.search)fail(400,'INVALID_QUERY');
      const body=await readBody(request),validated=review?validateReview(body):validateSubmission(body),requestDigest=await digest({action,taskId:taskId||null,body:validated});
      const previous=await store.receipt(actor.subject,validated.requestId);
      if(previous){if(previous.digest!==requestDigest)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return json({...previous.result,idempotent:true,operationResult:true});}
      let task,event,institutionPin;const evidencePins=[];const at=clock();
      if(review){const current=await store.get(taskId);if(!current||['course','asset-rights','steward','waymark','waymark-submission','community-guide','hosted-event'].includes(current.category)||actor.scope!=='all'&&current.owner!==actor.subject)fail(404,'NOT_FOUND');validateReview(body,current);if(current.category==='institution'&&actor.scope!=='all')fail(403,'ACTION_DENIED');if(current.owner===actor.subject&&['resolved','rejected'].includes(validated.status))fail(403,'INDEPENDENT_REVIEWER_REQUIRED');let replacement;
        if(validated.replacement){replacement=verifiedEvidence(await readEvidence(validated.replacement,{request,actor,env,ctx}),validated.replacement);checkReplacement(current,replacement);evidencePins.push(replacement);}
        task={...current,status:validated.status,revision:current.revision+1,updatedAt:at,...(replacement?{replacement}:{})};event={fromStatus:current.status,toStatus:task.status,reason:validated.reason,at,actor:actor.subject};
        if(current.institution && current.status==='resolved' && validated.status==='triaged'){
          event.institutionReview={previousApproval:current.institution.approval,reviewOn:current.institution.reviewOn,
            trigger:await reviewState(current,rightsLedger,at)};
        }
        if(validated.institutionReview){
          const approval=await confirmInstitution(current,validated.institutionReview,{readEvidence,ledger:rightsLedger,context:{request,actor,env,ctx},now:at});
          institutionPin=approval.pin;evidencePins.push(approval.proof);
          task={...task,institution:approval.details,evidence:approval.proof};
          event.institutionReview={proof:approval.proof,rights:approval.pin,reviewOn:approval.details.reviewOn,agreement:approval.details.agreement};
        }
      }else{const evidence=verifiedEvidence(await readEvidence(validated.evidence,{request,actor,env,ctx}),validated.evidence);evidencePins.push(evidence);task={id:crypto.randomUUID(),owner:actor.subject,title:validated.title,description:validated.description,category:validated.category,evidence,...(validated.institution?{institution:validated.institution}:{}),status:'open',revision:1,createdAt:at,updatedAt:at};event={fromStatus:null,toStatus:'open',reason:'submitted',at,actor:actor.subject,...(validated.institution?{institutionReview:{proof:evidence,reviewOn:validated.institution.reviewOn,agreement:validated.institution.agreement,mode:validated.institution.mode}}:{})};}
      const result={id:task.id,status:task.status,revision:task.revision,sourceTextModified:false,rightsModified:false};
      const context={request,actor,action,taskId:task.id,evidencePins,institutionPin,env,ctx,revalidate:async()=>{
        await revalidate();
        for(const pin of evidencePins){
          const ref={versionId:pin.versionId,locator:pin.locator};
          const fresh=verifiedEvidence(await readEvidence(ref,{request,actor,env,ctx}),ref);
          if(fresh.workId!==pin.workId||fresh.contentSha256!==pin.contentSha256)fail(409,'EVIDENCE_NOT_CURRENT_OR_PERMITTED');
        }
        if(institutionPin){
          const {assetId,mode}=institutionPin;
          const current=rightsPin(await rightsLedger.getCurrent(assetId),assetId,mode,task.evidence,clock());
          if(current?.rightsVersion!==institutionPin.rightsVersion||current?.dependencyStamp!==institutionPin.dependencyStamp)fail(409,'INSTITUTION_RIGHTS_NOT_CONFIRMED');
        }
      }};
      const receipt=await store.commit({requestId:validated.requestId,digest:requestDigest,task,event,expectedRevision:review?validated.expectedRevision:0,result},context);await revalidate();return json(receipt,review?200:201);
    }catch(error){
      const status=error instanceof OperationsFault?error.status:503;
      if(path===intakePath){
        const login=status===401||status===403?'<a href="/zh/login" target="_blank" rel="noopener">'+(status===401?'前往登录':'切换登录账户')+'</a> · ':'';
        const message={400:'表单已失效，请重新打开队列。',401:'请先登录后查看采集队列。',403:'当前身份没有这项采集权限。',409:'任务修订或状态已改变，请重新读取。'}[status]||'采集队列暂时不可用。';
        const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>采集队列</title><main><h1>采集队列</h1><p role="alert">'+message+'</p>'+login+'<a href="'+(request.method==='GET'&&url.search?'':intakePath)+'">重新读取</a> · <a href="/admin/workbench">返回运营工作台</a></main></html>';
        return new Response(request.method==='HEAD'?null:html,{status,headers:{...headers,'content-type':'text/html;charset=utf-8'}});
      }
      const moduleDocument=[waymarksAdmin,waymarkSubmissions,guideEditor,guideReview,eventAdmin,'/admin/rights'].includes(path) &&
        (request.headers.get('accept')||'').includes('text/html');
      if(([OPERATIONS_PAGE,INSTITUTION_PAGE,'/teacher/workbench'].includes(path)||moduleDocument) && ['GET','HEAD'].includes(request.method) && [401,403,503].includes(status)){
        const title={401:'请先登录',403:path==='/teacher/workbench'?'当前账号没有课程工作台权限':moduleDocument?'当前账号没有此模块的权限':'当前账号没有工作台权限',503:path==='/teacher/workbench'?'课程审稿工作台暂时不可用':moduleDocument?'此模块暂时不可用':'运营工作台暂时不可用'}[status];
        const retry='<a href="'+(isHome?'/admin':(moduleDocument||path==='/teacher/workbench')&&url.search?'':path)+'">'+(status===503?'重试':'重新读取此页')+'</a>';
        const link=status===503?retry:'<a href="/zh/login" target="_blank" rel="noopener">'+(status===401?'前往登录':'切换登录账户')+'</a> · '+retry;
        const body=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · 达摩之门</title><main><h1>${title}</h1><p>${link}</p>${moduleDocument?'<a href="/admin">返回运营后台</a> · ':''}<a href="/zh">返回首页</a></main></html>`;
        return new Response(request.method==='HEAD'?null:body,{status,headers:{...headers,'content-type':'text/html;charset=utf-8'}});
      }
      return json({error:error instanceof OperationsFault?error.code:'OPERATIONS_UNAVAILABLE'},status);
    }
  }};
  return app;
}
