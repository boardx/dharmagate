import {cleanupSchedule,cleanupHandled,nextCleanupAttempt} from './cleanup-schedule.mjs';
import {fail,fields,safeId,verifiedEvidence} from './model.mjs';
import {rightsKey,assetId,registration,cleanupKinds,validateTargets,intactEdition} from './managed-rights.mjs';
import {rightsPage,rightsClient} from './rights-page.mjs';

const page='/admin/rights',api='/api/operations/rights',script='/_dharmagate/operations/rights.js';
export const isRightsRoute=path=>path===page||path===api||path===script||path.startsWith(api+'/');

export function createRightsRoutes({store,principal,readEvidence,inventory,adapters,readBody,digest,headers,json,origin,clock,sameActor}){
  return async function handle(request,env,ctx,publicationReview=false){
    const url=new URL(request.url),path=url.pathname,write=request.method==='POST';
    if(!['GET','HEAD','POST'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
    if(path===script){
      if(write)fail(405,'METHOD_NOT_ALLOWED');
      return new Response(request.method==='HEAD'?null:rightsClient,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});
    }
    const [id,op,...extra]=path.startsWith(api+'/')?path.slice(api.length+1).split('/'):[];
    const actions=['register','withdraw','inventory','process'];
    if(extra.length||id!==undefined&&!assetId(id)||op!==undefined&&!actions.includes(op))fail(404,'NOT_FOUND');
    if(write&&url.search)fail(400,'INVALID_QUERY');
    if(write!==Boolean(op))fail(405,'METHOD_NOT_ALLOWED');
    if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-operations')!=='1'))fail(403,'CSRF_REJECTED');
    const action=write?'rights.manage':'rights.read';
    const actor=await principal(request,action,id,env,ctx);
    if(actor.scope!=='all')fail(403,'ACTION_DENIED');
    async function revalidate(){
      const current=await principal(request,action,id,env,ctx);
      if(!sameActor(actor,current)||current.scope!=='all')fail(403,'AUTH_CHANGED');
    }
    const key=id&&rightsKey(id),current=key&&await store.get(key);
    if(current&&current.category!=='asset-rights')fail(409,'INVALID_RECORD');
    if(!write){
      if(id&&!current)fail(404,'NOT_FOUND');
      const offset=Number(url.searchParams.get('offset')||0);
      if([...url.searchParams.keys()].some(k=>k!=='offset'||id)||!Number.isSafeInteger(offset)||offset<0||offset>10000)fail(400,'INVALID_QUERY');
      const rows=id?[]:await store.list({category:'asset-rights',offset,limit:26});
      const today=new Date(clock()).toISOString().slice(0,10);
      const data={rows:rows.slice(0,25).map(t=>({assetId:t.assetId,sourceId:t.registration.sourceId,status:t.status,revision:t.revision,
        reviewOn:t.registration.reviewOn??null,reviewDue:Boolean(t.registration.reviewOn && t.registration.reviewOn<=today)})),hasMore:rows.length>25,offset};
      if(id){
        data.record={...current,registration:{...current.registration,reviewOn:current.registration.reviewOn??null}};
        data.events=await store.events(key);
        data.cleanupSchedules=[...(current.pastCleanups||[]),current.cleanup].filter(Boolean).map(c=>({withdrawnVersion:c.withdrawnVersion,...cleanupSchedule(c,clock())}));
      }
      await revalidate();
      if(path===page)return new Response(request.method==='HEAD'?null:rightsPage({...data,publicationReview}),{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
      return request.method==='HEAD'?new Response(null,{headers}):json(data);
    }
    const b=await readBody(request);
    const extraKeys={register:['registration'],withdraw:['reason','dueAt'],inventory:['kind','withdrawnVersion'],process:['kind','index','withdrawnVersion']};
    fields(b,['requestId','expectedRevision',...extraKeys[op]]);
    if(!safeId(b.requestId)||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0)fail(400,'INVALID_VERSION');
    const hash=await digest({id,op,body:b}),previous=await store.receipt(actor.subject,b.requestId);
    if(previous){if(previous.digest!==hash)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return json(previous.result);}
    if(b.expectedRevision!==(current?.revision||0))fail(409,'STALE_REVISION');
    const at=clock(),revision=b.expectedRevision+1,evidencePins=[];
    let task={...current,id:key,owner:current?.owner||actor.subject,category:'asset-rights',assetId:id,revision,updatedAt:at};
    let details={};
    let recheckProof=async()=>{};
    if(op==='register'){
      const registrationData=registration(b.registration,at,current?.registration.reviewOn);
      if(registrationData.dependsOn.includes(id))fail(400,'INVALID_DEPENDENCIES');
      if(current&&current.registration.sourceId!==registrationData.sourceId)fail(409,'SOURCE_ID_CHANGED');
      const verify=async()=>verifiedEvidence(await readEvidence(registrationData.proof,{request,env,ctx,actor}),registrationData.proof);
      const proof=await verify();
      const edition=intactEdition(registrationData.sourceId);
      if(edition&&proof.contentSha256!==edition.headerSha256)fail(409,'FIRST_BATCH_HEADER_PROOF_REQUIRED');
      evidencePins.push(proof);
      recheckProof=async()=>{const fresh=await verify();if(fresh.contentSha256!==proof.contentSha256||fresh.workId!==proof.workId)fail(409,'EVIDENCE_CHANGED');};
      // Do not reuse a generation while a side-effecting operation is in flight.
      if([...(current?.pastCleanups||[]),current?.cleanup].filter(Boolean).some(c=>c.groups.some(g=>g.items.some(t=>t.status==='processing'))))fail(409,'CLEANUP_IN_PROGRESS');
      task={...task,status:'approved',rightsVersion:(current?.rightsVersion||0)+1,registration:registrationData,proof,reviewedBy:actor.subject};
      details={...details,registration:registrationData,proof};
    }else if(op==='withdraw'){
      if(current?.status!=='approved')fail(409,'CURRENT_GRANT_REQUIRED');
      if(typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>600||!Number.isFinite(Date.parse(b.dueAt))||Date.parse(b.dueAt)<=at)fail(400,'INVALID_WITHDRAWAL');
      const cleanup={withdrawnVersion:current.rightsVersion+1,priorRightsVersion:current.rightsVersion,sourceVersion:current.registration.sourceVersion,
        dueAt:new Date(b.dueAt).toISOString(),groups:cleanupKinds.map(kind=>({kind,status:'inventory_pending',items:[],attempts:0}))};
      task={...task,status:'withdrawn',rightsVersion:current.rightsVersion+1,cleanup,...(current.cleanup?{pastCleanups:[...(current.pastCleanups||[]),current.cleanup]}:{})};
      details={reason:b.reason.trim(),dueAt:cleanup.dueAt,priorRightsVersion:current.rightsVersion};
    }else{
      if(!current?.cleanup)fail(409,'ACTIVE_WITHDRAWAL_REQUIRED');
      if(!cleanupKinds.includes(b.kind))fail(400,'INVALID_CLEANUP_KIND');
      task=structuredClone(task);
      const generation=b.withdrawnVersion??task.cleanup.withdrawnVersion;
      const locate=record=>[...(record.pastCleanups||[]),record.cleanup].find(c=>c.withdrawnVersion===generation);
      const cleanup=locate(task);
      if(!cleanup)fail(409,'UNKNOWN_WITHDRAWAL');
      const group=cleanup.groups.find(g=>g.kind===b.kind);
      const pin={assetId:id,sourceId:current.registration.sourceId,sourceVersion:cleanup.sourceVersion,
        rightsVersion:cleanup.priorRightsVersion,withdrawnVersion:cleanup.withdrawnVersion,kind:b.kind};
      if(op==='inventory'){
        if(group.status==='inventoried')fail(409,'INVENTORY_ALREADY_CAPTURED');
        group.attempts++;
        if(typeof inventory!=='function'){group.status='inventory_unavailable';}
        else {
          try{
            // A complete inventory includes every derived object that depends on
            // this exact grant, including objects attributed to a different asset.
            const result=await inventory(pin);
            if(result?.complete!==true)throw Error('INCOMPLETE_INVENTORY');
            group.items=validateTargets(result.targets);
            group.status='inventoried';
          }catch{group.status='inventory_failed';}
        }
        details={kind:b.kind,status:group.status,count:group.items.length};
      }else{
        if(!Number.isSafeInteger(b.index)||b.index<0||group.status!=='inventoried'||!group.items[b.index])fail(400,'INVALID_CLEANUP_TARGET');
        const item=group.items[b.index];
        if(['quarantined','already_absent','retained_newer','retained_shared'].includes(item.status))fail(409,'TARGET_ALREADY_HANDLED');
        const adapter=adapters?.[b.kind];
        if(current.status==='approved' && current.registration.sourceVersion===cleanup.sourceVersion){
          // This source version is actively authorized again. Leave its
          // objects intact regardless of whether a provider is installed.
          item.status='retained_newer';item.attempts++;
          details={kind:b.kind,index:b.index,status:item.status,activeRightsVersion:current.rightsVersion};
        }else if(typeof adapter?.quarantineIfUnreferenced!=='function'){if(item.status!=='processing')item.status='adapter_unavailable';item.attempts++;}
        else {
          const identity={...pin,targetAssetId:item.assetId,objectId:item.objectId,generation:item.generation};
          const token=await digest(identity);
          // A durable claim blocks reauthorization until a generation-qualified,
          // idempotent adapter returns a terminal receipt or a known failure.
          // Retrying an uncertain outcome always uses the same provider token.
          if(item.status!=='processing'){
            item.status='processing';item.attempts++;item.nextAttemptAt=nextCleanupAttempt(at,item.attempts,Date.parse(cleanup.dueAt));
            await store.commit({task,event:{op:'claim',at,actor:actor.subject,rightsVersion:current.rightsVersion,withdrawnVersion:cleanup.withdrawnVersion,kind:b.kind,index:b.index,token},
              expectedRevision:current.revision,requestId:'claim-'+await digest({actor:actor.subject,requestId:b.requestId,hash}),
              digest:hash,result:{claim:true}}, {request,actor,action,taskId:key,evidencePins,env,ctx,revalidate});
            task=structuredClone(task);
            task.revision++;
          }else item.attempts++;
          const target=locate(task).groups.find(g=>g.kind===b.kind).items[b.index];
          try{
            await revalidate();
            const result=await adapter.quarantineIfUnreferenced({...identity,token});
            if(!result||result.token!==token||result.generation!==item.generation||!safeId(result.receiptId)||
              !['quarantined','already_absent','retained_newer','retained_shared','retryable_failure'].includes(result.status))throw Error('UNCONFIRMED');
            target.status=result.status;target.receiptId=result.receiptId;
          }catch{target.status='processing';}
          details={kind:b.kind,index:b.index,objectId:item.objectId,generation:item.generation,status:target.status,receiptId:target.receiptId||null,token};
        }
        if(!details.kind)details={kind:b.kind,index:b.index,status:item.status};
      }
      const updatedCleanup=locate(task);
      const changedGroup=updatedCleanup.groups.find(g=>g.kind===b.kind);
      const changed=op==='inventory'?changedGroup:changedGroup.items[b.index];
      if(op==='inventory'?changed.status==='inventoried':cleanupHandled(changed.status))delete changed.nextAttemptAt;
      else changed.nextAttemptAt=nextCleanupAttempt(clock(),changed.attempts,Date.parse(updatedCleanup.dueAt));
      details.nextAttemptAt=changed.nextAttemptAt??null;
      if(updatedCleanup.groups.every(g=>g.status==='inventoried' && g.items.every(t=>['quarantined','already_absent','retained_newer','retained_shared'].includes(t.status)))){
        updatedCleanup.finishedAt??=clock();
      }
      details.withdrawnVersion=cleanup.withdrawnVersion;
    }
    const result={assetId:id,revision:task.revision,rightsVersion:task.rightsVersion,status:task.status,operation:op,...(details.status?{cleanupStatus:details.status}:{})};
    const receipt=await store.commit({requestId:b.requestId,digest:hash,task,event:{op,at,actor:actor.subject,
      revision:task.revision,rightsVersion:task.rightsVersion,...details},expectedRevision:task.revision-1,result},
      {request,actor,action,taskId:key,evidencePins,env,ctx,revalidate:async()=>{await revalidate();await recheckProof();}});
    await revalidate();return json(receipt);
  };
}
