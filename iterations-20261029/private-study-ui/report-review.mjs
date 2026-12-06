import {verifiedEvidence,checkReplacement} from '../../apps/web/src/operations-workbench/model.mjs';
import {rightsKey,assetId} from '../../apps/web/src/operations-workbench/managed-rights.mjs';
import {reviewPage,reviewClient} from './report-review-page.mjs';

const stop=status=>{throw Object.assign(Error('REPORT_REVIEW_FAILED'),{studyStatus:status});};
const labels={share:'queued',triage:'triaged',correct:'corrected',withdrawn:'rights_withdrawn',decline:'declined'};
export function setupReportReview(db){
  db.exec(`CREATE TABLE IF NOT EXISTS study_report_history (
    tenant TEXT NOT NULL, owner TEXT NOT NULL, report_id TEXT NOT NULL, revision INTEGER NOT NULL,
    actor TEXT NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY(tenant,owner,report_id,revision), UNIQUE(tenant,actor,request_id));
    CREATE TABLE IF NOT EXISTS study_report_notices (
      tenant TEXT NOT NULL, owner TEXT NOT NULL, report_id TEXT NOT NULL, revision INTEGER NOT NULL,
      seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(tenant,owner,report_id,revision));
    CREATE TABLE IF NOT EXISTS study_report_pins(tenant TEXT NOT NULL,owner TEXT NOT NULL,id TEXT NOT NULL,source_hash TEXT NOT NULL,evidence TEXT,PRIMARY KEY(tenant,owner,id));
    CREATE INDEX IF NOT EXISTS study_report_queue ON study_reports(tenant,status,id);
    CREATE TABLE IF NOT EXISTS study_report_processors(tenant TEXT NOT NULL,actor TEXT NOT NULL,alias TEXT NOT NULL,PRIMARY KEY(tenant,actor));`);
}
export function reportTimeline(db,tenant,owner,id){
  return db.prepare('SELECT payload FROM study_report_history WHERE tenant=? AND owner=? AND report_id=? ORDER BY revision')
    .all(tenant,owner,id).map(row=>JSON.parse(row.payload));
}
export async function authorizedReportEvidence(readEvidence,versionId,segmentKey,context){
  const reference={versionId,locator:segmentKey};
  const value=await readEvidence(reference,context);
  try{return {...verifiedEvidence(value,reference),...(assetId(value.assetId)?{assetId:value.assetId}:{})};}catch{stop(409);}
}
export function createReportReview({db,enabled,tenantId,identity,principal,input,transaction,readEvidence,rightsStore,citation,origin,json,headers}){
  const configured=enabled&&typeof identity?.canReviewCorrection==='function'&&typeof readEvidence==='function';
  const base='/api/study/report-review',page='/study/report-review';
  const privateReview=(actor,owner)=>identity.canReviewCorrection(actor,{tenantId,submittedBy:owner});
  return {configured,async fetch(request){
    const url=new URL(request.url),path=url.pathname;
    if(![base,page,page+'.js'].includes(path))return null;
    if(!configured)return json({error:'REVIEW_UNAVAILABLE'},503);
    try{
      if(url.origin!==origin)stop(400);
      const actor=await principal(request);
      const post=request.method==='POST'&&path===base;
      if(!post&&!['GET','HEAD'].includes(request.method))stop(405);
      if(!post&&!privateReview(actor))stop(403);
      const revalidate=async owner=>{
        const now=await principal(request);
        if(now.subjectId!==actor.subjectId||now.tenantId!==actor.tenantId)stop(401);
        if(owner!==null&&!privateReview(now,owner))stop(403);
      };
      if(path!==base){
        if(url.search)stop(400);
        const js=path.endsWith('.js');
        return new Response(request.method==='HEAD'?null:js?reviewClient:reviewPage,{headers:{...headers,
          'content-type':js?'text/javascript;charset=utf-8':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'" }});
      }
      if(!post){
        const cursor=url.searchParams.get('after')||'';
        if([...url.searchParams.keys()].some(k=>k!=='after')||url.searchParams.getAll('after').length>1||cursor&&!/^[a-z0-9-]{1,120}$/i.test(cursor))stop(400);
        // Re-resolve the principal before reading any report and apply the
        // same per-submitter grant used for decisions, before pagination.
        const current=await principal(request);
        if(current.subjectId!==actor.subjectId||current.tenantId!==actor.tenantId)stop(401);
        if(!privateReview(current))stop(403);
        const pending=db.prepare("SELECT owner,id FROM study_reports WHERE tenant=? AND owner<>? AND status IN ('queued','triaged') AND id>? ORDER BY id");
        const detail=db.prepare('SELECT id,category,complaint,version_id,segment_key,revision,status FROM study_reports WHERE tenant=? AND owner=? AND id=?');
        const items=[];
        let next=null;
        for(const {owner,id} of pending.iterate(tenantId,current.subjectId,cursor)){
          if(!privateReview(current,owner))continue;
          if(items.length===25){next=items.at(-1).id;break;}
          items.push({...detail.get(tenantId,owner,id),history:reportTimeline(db,tenantId,owner,id)});
        }
        return json({items,next});
      }
      if(url.search)stop(400);
      const b=await input(request),share=b.action==='share',allowed=['id','action','requestId','expectedRevision',...(b.action==='correct'?['versionId','segmentKey']:[])];
      const terminal=['correct','decline','withdrawn'].includes(b.action);
      if(terminal)allowed.push('reason');
      const reason=typeof b.reason==='string'?b.reason.trim():'';
      if(b.reason!==undefined&&(!reason||reason.length>400||/[\u0000-\u001f\u007f]/u.test(reason)))stop(400);
      if(Object.keys(b).some(k=>!allowed.includes(k))||!Object.hasOwn(labels,b.action)||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<1||
         ![b.id,b.requestId].every(x=>typeof x==='string'&&/^[a-z0-9-]{1,120}$/i.test(x))||
         b.action==='correct'&&(typeof b.versionId!=='string'||!/^[a-z0-9._:-]{1,100}$/i.test(b.versionId)))stop(400);
      if(b.segmentKey!==undefined && (typeof b.segmentKey!=='string'||b.segmentKey.length>120||!/^(?:dhp[1-9]\d{0,2}|mn\d+:[\d.-]+|\d{4}[abc]\d{2}-\d{4}[abc]\d{2})$/.test(b.segmentKey)))stop(400);
      if(!share&&!privateReview(actor))stop(403);
      const row=share?db.prepare('SELECT * FROM study_reports WHERE tenant=? AND id=? AND owner=?').get(tenantId,b.id,actor.subjectId):
        db.prepare("SELECT * FROM study_reports WHERE tenant=? AND id=? AND status<>'submitted'").get(tenantId,b.id);
      if(!row)stop(404);
      if(!share&&!privateReview(actor,row.owner))stop(403);
      const scope=[tenantId,row.owner,row.id],fingerprint=JSON.stringify([row.id,b.action,b.expectedRevision,b.versionId||null,...(b.segmentKey && b.segmentKey!==row.segment_key?[b.segmentKey]:[]),...(reason?[{reason}]:[])]);
      const prior=()=>db.prepare('SELECT fingerprint,payload FROM study_report_history WHERE tenant=? AND actor=? AND request_id=?').get(tenantId,actor.subjectId,b.requestId);
      const replay=r=>{if(r.fingerprint!==fingerprint)stop(409);const {status,revision}=JSON.parse(r.payload);return {id:row.id,status,revision};};
      await revalidate(share?null:row.owner);
      const saved=prior();if(saved)return json(replay(saved));
      // A retry of an already recorded legacy decision above retains its original receipt.
      if(terminal&&!reason)stop(400);
      const validState=share?'submitted':b.action==='triage'?'queued':'triaged';
      if(row.status!==validState||row.revision!==b.expectedRevision)stop(409);
      const event={status:labels[b.action],revision:row.revision+1,at:Date.now(),...(reason?{reason}:{})};
      const evidence=(versionId,segment=row.segment_key)=>authorizedReportEvidence(readEvidence,versionId,segment,{request,actor,tenantId});
      if(share){
        const pin=db.prepare('SELECT source_hash,evidence FROM study_report_pins WHERE tenant=? AND owner=? AND id=?').get(...scope);
        const pinned=pin?.evidence?JSON.parse(pin.evidence):null;
        if(pinned&&row.category==='rights'){
          // A rights complaint may concern an already withdrawn source. Retain only
          // its verified historical reference for matching the withdrawal ledger.
          event.original=pinned;
          event.sourceHash=pin.source_hash;
        }else{
          const source=await citation(request,actor,row.version_id,row.segment_key,pin?.source_hash);
          if(!source)stop(409);
          const current=await evidence(row.version_id);
          if(pinned&&['workId','versionId','locator','contentSha256','assetId'].some(key=>current[key]!==pinned[key]))stop(409);
          event.original=current;
          event.sourceHash=source.source_sha256;
        }
      }
      const original=share?event.original:reportTimeline(db,...scope)[0]?.original;
      if(b.action==='correct'){
        if(row.category==='rights'||!original)stop(409);
        event.replacement=await evidence(b.versionId,b.segmentKey);
        try{checkReplacement({evidence:original},event.replacement);}catch{stop(409);}
      }
      if(b.action==='withdrawn'){
        if(row.category!=='rights'||!original?.assetId||!rightsStore?.get)stop(409);
        const r=await rightsStore.get(rightsKey(original.assetId));
        if(r?.category!=='asset-rights'||r.assetId!==original.assetId||r.status!=='withdrawn'||
           r.registration?.sourceVersion!==row.version_id||r.cleanup?.withdrawnVersion!==r.rightsVersion||!Number.isSafeInteger(r.rightsVersion))stop(409);
        event.withdrawal={assetId:r.assetId,sourceVersion:row.version_id,rightsVersion:r.rightsVersion};
      }
      await revalidate(share?null:row.owner);
      return json(transaction(db,()=>{
        const duplicate=prior();if(duplicate)return replay(duplicate);
        if(!db.prepare('UPDATE study_reports SET status=?,revision=? WHERE tenant=? AND owner=? AND id=? AND revision=? AND status=?')
          .run(event.status,event.revision,...scope,row.revision,validState).changes)stop(409);
        if(!share){
          db.prepare('INSERT OR IGNORE INTO study_report_processors VALUES(?,?,?)').run(tenantId,actor.subjectId,'审核员-'+crypto.randomUUID().slice(0,12));
          event.processor=db.prepare('SELECT alias FROM study_report_processors WHERE tenant=? AND actor=?').get(tenantId,actor.subjectId).alias;
        }
        db.prepare('INSERT INTO study_report_history VALUES(?,?,?,?,?,?,?,?)').run(...scope,event.revision,actor.subjectId,b.requestId,fingerprint,JSON.stringify(event));
        if(terminal)db.prepare('INSERT INTO study_report_notices(tenant,owner,report_id,revision) VALUES(?,?,?,?)')
          .run(...scope,event.revision);
        return {id:row.id,status:event.status,revision:event.revision};
      }));
    }catch(e){return json({error:'REPORT_REVIEW_FAILED'},e.studyStatus||503);}
  }};
}
