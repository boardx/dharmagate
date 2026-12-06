import {fields,evidenceReference,verifiedEvidence,safeId,fail} from './model.mjs';
import {teacherPage,teacherClient} from './teacher-page.mjs';

const page='/teacher/workbench', api='/api/teacher/courses', script='/_dharmagate/operations/teacher.js';
export const isTeacherRoute=path=>[page,api,script].includes(path)||path.startsWith(api+'/');
const bounded=(x,max)=>typeof x==='string' && x.trim() && x.length<=max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(x);

function validatedBody(body,review){
  fields(body,review?['requestId','expectedRevision','decision','reason']:['requestId','expectedRevision','draftOrigin','title','lesson','evidence']);
  if(!safeId(body.requestId)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)fail(400,'INVALID_VERSION');
  const base={requestId:body.requestId,expectedRevision:body.expectedRevision};
  if(review){
    if(!['approved','changes_requested'].includes(body.decision)||!bounded(body.reason,1000))fail(400,'INVALID_REVIEW');
    return {...base,decision:body.decision,reason:body.reason.trim()};
  }
  if(!['ai','human'].includes(body.draftOrigin)||!bounded(body.title,160)||!bounded(body.lesson,2500))fail(400,'INVALID_DRAFT');
  return {...base,draftOrigin:body.draftOrigin,title:body.title.trim(),lesson:body.lesson.trim(),evidence:evidenceReference(body.evidence)};
}

export function createTeacherRoutes({store,principal,readTeacherGrant,readEvidence,readBody,digest,headers,json,origin,clock,sameActor}){
  return async function handle(request,env,ctx){
    if(typeof readTeacherGrant!=='function')fail(503,'TEACHER_AUTHORITY_UNAVAILABLE');
    const url=new URL(request.url),path=url.pathname,write=request.method==='POST';
    if(url.origin!==origin)fail(400,'INVALID_ORIGIN');
    if(!['POST','HEAD','GET'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
    if(path===script){
      if(write)fail(405,'METHOD_NOT_ALLOWED');
      return new Response(request.method==='HEAD'?null:teacherClient,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});
    }
    const route=path.startsWith(api+'/')?path.slice(api.length+1).split('/'):[];
    const id=path===page?url.searchParams.get('course'):route[0],suffix=route[1];
    if(route.length>2 || route.length && !safeId(id) || suffix!==undefined && !['review','versions'].includes(suffix))fail(404,'NOT_FOUND');
    const queryKeys=path===page?['course','offset']:path===api&&!write?['offset']:[];
    if([...url.searchParams.keys()].some(k=>!queryKeys.includes(k)||url.searchParams.getAll(k).length!==1) ||
       path===page&&url.searchParams.has('course')&&!safeId(id))fail(400,'INVALID_QUERY');
    if(write&&(path===page||id&&!suffix)||!write&&suffix)fail(405,'METHOD_NOT_ALLOWED');
    if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-operations')!=='1'))fail(403,'CSRF_REJECTED');
    const review=suffix==='review',action=write?(review?'teacher.review':'teacher.author'):'teacher.read';
    async function qualify(){
      const actor=await principal(request,action,id,env,ctx);
      // Only the server authority may attest an active grant from a verified teacher.
      const g=await readTeacherGrant(request,{actor,action,courseId:id},env,ctx);
      if(g?.active!==true||g.subject!==actor.subject||g.issuerVerified!==true||!safeId(g.teacherId)||
         !safeId(g.revision)||!Number.isFinite(g.expiresAt)||g.expiresAt<=clock()||
         !['author','reviewer','author-reviewer'].includes(g.role))fail(403,'TEACHER_GRANT_REQUIRED');
      const canAuthor=g.role!=='reviewer',canReview=g.role!=='author';
      if(write&&(review?!canReview:!canAuthor))fail(403,'TEACHER_ACTION_DENIED');
      return {actor,canAuthor,canReview,pin:{subject:g.subject,teacherId:g.teacherId,role:g.role,revision:g.revision,expiresAt:g.expiresAt}};
    }
    const grant=await qualify(),{actor,pin,canAuthor,canReview}=grant;
    const revalidate=async()=>{
      const current=await qualify();
      if(!sameActor(actor,current.actor)||JSON.stringify(current.pin)!==JSON.stringify(pin))fail(403,'TEACHER_GRANT_CHANGED');
    };
    const task=id?await store.get(id):null;
    if(id&&(!task||task.category!=='course'||task.teacherId!==pin.teacherId||task.owner!==actor.subject&&(!canReview||actor.scope!=='all')))fail(404,'NOT_FOUND');
    if(!write){
      const offset=Number(url.searchParams.get('offset')||0);
      if(!Number.isSafeInteger(offset)||offset<0||offset>10000)fail(400,'INVALID_QUERY');
      const rows=await store.list({category:'course',teacherId:pin.teacherId,owner:canReview&&actor.scope==='all'?null:actor.subject,offset,limit:26});
      const courses=rows.slice(0,25).map(({id,title,version,status})=>({id,title,version,status}));
      const history=task?await store.events(task.id):[];
      const data={courses,hasMore:rows.length>25,offset,course:task,history,canAuthor:canAuthor&&(!task||task.owner===actor.subject),
        canReview:canReview&&actor.scope==='all'&&!!task&&task.owner!==actor.subject&&task.status==='draft'};
      await revalidate();
      return path===page?new Response(request.method==='HEAD'?null:teacherPage(data),{headers:{...headers,'content-type':'text/html;charset=utf-8'}})
        :request.method==='HEAD'?new Response(null,{headers}):json(data);
    }
    if(id&&!review&&task.owner!==actor.subject||review&&(actor.scope!=='all'||task.owner===actor.subject))fail(403,'INDEPENDENT_ROLE_REQUIRED');
    const body=validatedBody(await readBody(request),review);
    const hash=await digest({action,teacherId:pin.teacherId,courseId:id||null,body}),previous=await store.receipt(actor.subject,body.requestId);
    if(previous){if(previous.digest!==hash)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return json(previous.result);}
    if(body.expectedRevision!==(task?.revision||0))fail(409,'STALE_REVISION');
    if(review&&task.status!=='draft')fail(409,'REVIEW_REQUIRES_DRAFT');
    const reference=review?{versionId:task.evidence.versionId,locator:task.evidence.locator}:body.evidence;
    const verify=async()=>verifiedEvidence(await readEvidence(reference,{request,actor,env,ctx}),reference);
    const evidence=await verify();
    if(review&&(task.evidence.contentSha256!==evidence.contentSha256||task.evidence.workId!==evidence.workId))fail(409,'COURSE_SOURCE_CHANGED');
    const at=clock(),course=review?{...task,status:body.decision,updatedAt:at,revision:task.revision+1}
      :{id:id||crypto.randomUUID(),category:'course',owner:actor.subject,teacherId:pin.teacherId,
        title:body.title,description:body.lesson,draftOrigin:body.draftOrigin,version:(task?.version||0)+1,
        revision:body.expectedRevision+1,status:'draft',createdAt:task?.createdAt??at,updatedAt:at,evidence};
    const event={actor:actor.subject,teacherId:pin.teacherId,grantRevision:pin.revision,at,version:course.version,revision:course.revision,
      status:course.status,...(review?{reason:body.reason}:{title:course.title,lesson:course.description,draftOrigin:course.draftOrigin,evidence})};
    const result={id:course.id,version:course.version,revision:course.revision,status:course.status};
    const receipt=await store.commit({task:course,event,expectedRevision:body.expectedRevision,requestId:body.requestId,digest:hash,result},
      {request,actor,action,teacherPin:pin,evidencePins:[evidence],taskId:course.id,env,ctx,revalidate:async()=>{
        await revalidate();
        const current=await verify();
        if(current.workId!==evidence.workId||current.contentSha256!==evidence.contentSha256)fail(409,'COURSE_SOURCE_CHANGED');
      }});
    await revalidate();return json(receipt,id?200:201);
  };
}
