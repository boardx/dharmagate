import {createPrivateGarden,exportGarden,setupGarden} from './private-garden.mjs';
import {createWorldRoute,setupWorldRoute,exportWorldRoute} from './world-route.mjs';
import {resumePrivateReading} from './resume.mjs';
import {createStudyAudit,privacyPage} from './access-audit.mjs';
import {authorizedReportEvidence,createReportReview,setupReportReview} from './report-review.mjs';
import {createPathFeedbackHandler,setupPathFeedback} from './path-feedback.mjs';
import {createPrivateStudyPage} from './page.mjs';

const headers = {'cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const json = (data, status=200) => Response.json(data, {status,headers});
const reject = status => { throw Object.assign(new Error('Study request rejected'), {studyStatus:status}); };
const mainOrigin = 'https://dharmagate.us';
const versionPattern = /^[A-Za-z0-9._:-]{1,120}$/;
const segmentPattern = /^mn\d+:[\d.-]+$/;
const methods = new Map([
  ['/api/study/items',['GET','POST']], ['/api/study/reports',['GET','POST']],
  ['/api/study/report-notice',['POST']],
  ['/api/study/export',['GET']], ['/api/study/private-data',['DELETE']],
]);

async function readInput(request,origin) {
  if (request.headers.get('origin')!==origin || request.headers.get('x-dg-study-request')!=='1' ||
      request.headers.get('sec-fetch-site') && request.headers.get('sec-fetch-site')!=='same-origin') reject(403);
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||'')) reject(415);
  const reader=request.body?.getReader();
  if (!reader) reject(400);
  const chunks=[], decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      bytes+=value.byteLength;
      if (bytes>16384) {await reader.cancel();reject(413);}
      chunks.push(decoder.decode(value,{stream:true}));
    }
    const body=JSON.parse(chunks.join('')+decoder.decode());
    if (!body || typeof body!=='object' || Array.isArray(body)) reject(400);
    return body;
  } catch(error) { reject(error.studyStatus||400); }
  finally { reader.releaseLock(); }
}

function validate(body,operation) {
  const item=operation==='items';
  const fields=item?['versionId','segmentKey','note','bookmarked','position','expectedRevision','requestId']
    :['versionId','segmentKey','category','complaint','requestId'];
  if(!item&&Object.hasOwn(body,'expectedSourceSha256')){
    if(typeof body.expectedSourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(body.expectedSourceSha256))reject(400);
    fields.push('expectedSourceSha256');
  }
  if (Object.keys(body).length!==fields.length || !fields.every(key=>Object.hasOwn(body,key))) reject(400);
  if (typeof body.versionId!=='string' || !versionPattern.test(body.versionId) || typeof body.segmentKey!=='string' ||
      body.segmentKey.length>120 || !(segmentPattern.test(body.segmentKey) || item && body.versionId==='search-citation-v1' && /^[a-f0-9]{64}$/.test(body.segmentKey) || !item && /^(?:dhp[1-9]\d{0,2}|\d{4}[abc]\d{2}-\d{4}[abc]\d{2})$/.test(body.segmentKey)) || typeof body.requestId!=='string' ||
      !/^[a-z0-9-]{1,120}$/i.test(body.requestId)) reject(400);
  if (item) {
    if (typeof body.note!=='string' || body.note.length>2000 || typeof body.bookmarked!=='boolean' ||
        !Number.isSafeInteger(body.position) || body.position<0 || body.position>999999 ||
        !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision<0) reject(400);
  } else if (!['misquotation','typo','rights'].includes(body.category) || typeof body.complaint!=='string' ||
      !body.complaint.trim() || body.complaint.length>2000) reject(400);
  return fields.map(key=>body[key]);
}

function transaction(db,run) {
  db.exec('BEGIN IMMEDIATE');
  try { const result=run();db.exec('COMMIT');return result; }
  catch(error) { db.exec('ROLLBACK');throw error; }
}

// db is a dedicated synchronous SQLite connection with prepare()/exec(). No
// storage, identity source, citation authority, or production binding is inferred.
export function createPrivateStudyApplication({enabled=false,db,identity,tenantId,resolveCitation,readStudySegment,worldRoutes=false,privateGarden=false,readReportEvidence,reportRightsStore,auditRetentionDays=30,loopbackOrigin,studyReader=false}={}) {
  const origin=loopbackOrigin??mainOrigin;
  if(loopbackOrigin!==undefined && (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)||new URL(origin).origin!==origin))throw Error('INVALID_STUDY_LOOPBACK_ORIGIN');
  const input=request=>readInput(request,origin);
  if (enabled && (!db?.prepare || !db?.exec || !identity?.resolve || !identity?.canReadPrivate ||
      typeof tenantId!=='string' || !tenantId || typeof resolveCitation!=='function')) throw Error('STUDY_DEPENDENCIES_REQUIRED');
  if (enabled) db.exec(`
    CREATE TABLE IF NOT EXISTS study_page_scopes(tenant TEXT,owner TEXT,token TEXT NOT NULL UNIQUE,PRIMARY KEY(tenant,owner));
    CREATE TABLE IF NOT EXISTS study_items (
      tenant TEXT NOT NULL, owner TEXT NOT NULL, id TEXT NOT NULL, version TEXT NOT NULL, segment TEXT NOT NULL,
      source_hash TEXT NOT NULL, note TEXT NOT NULL, bookmarked INTEGER NOT NULL, position INTEGER NOT NULL,
      revision INTEGER NOT NULL, PRIMARY KEY (tenant,owner,version,segment));
    CREATE TABLE IF NOT EXISTS study_reports (
      tenant TEXT NOT NULL, owner TEXT NOT NULL, id TEXT NOT NULL, version_id TEXT NOT NULL,
      segment_key TEXT NOT NULL, category TEXT NOT NULL, complaint TEXT NOT NULL,
      status TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY (tenant,owner,id));
    CREATE TABLE IF NOT EXISTS study_requests (
      tenant TEXT NOT NULL, owner TEXT NOT NULL, id TEXT NOT NULL, fingerprint TEXT NOT NULL,
      receipt TEXT NOT NULL, PRIMARY KEY (tenant,owner,id));
  `);
  if(enabled){setupWorldRoute(db);setupGarden(db);setupPathFeedback(db);setupReportReview(db);}
  const audit=enabled?createStudyAudit(db,{tenantId,retentionDays:auditRetentionDays}):null;
  function ownerScope(actor){
    const args=[tenantId,actor.subjectId];
    const find=db.prepare('SELECT token FROM study_page_scopes WHERE tenant=? AND owner=?');
    const existing=find.get(...args);
    if(existing)return existing.token;
    db.prepare('INSERT OR IGNORE INTO study_page_scopes VALUES(?,?,?)').run(...args,crypto.randomUUID());
    return find.get(...args).token;
  }
  async function principal(request) {
    const actor=await identity.resolve(request,tenantId);
    if (!actor?.authenticated || !identity.canReadPrivate(actor,{tenantId,ownerId:actor.subjectId})) reject(401);
    const pageScope=request.headers.get('x-dg-study-workspace');
    if(pageScope!==null && pageScope!==ownerScope(actor))reject(403);
    audit?.noteActor(request,actor.subjectId);
    return actor;
  }
  const page=createPrivateStudyPage({enabled,origin,studyReader,async authorizeRequest(request) {
    try {const actor=await principal(request);return {allowed:true,workspace:ownerScope(actor),worldRoutes:worldRoutes===true,privateGarden:privateGarden===true};} catch(e){return e.studyStatus===401?false:json({error:'STUDY_UNAVAILABLE'},e.studyStatus||503);}
  }});
  const prepared=sql=>db.prepare(sql);
  async function citation(request,actor,versionId,segmentKey,pin) {
    const found=await resolveCitation({request,principal:actor,versionId,segmentKey});
    if (found?.segment_id!=='dg:'+versionId+':'+segmentKey || typeof found.source_sha256!=='string' ||
        !/^[a-f0-9]{64}$/.test(found.source_sha256) || pin && found.source_sha256!==pin) return null;
    return {
      segment_id:found.segment_id,source_sha256:found.source_sha256,
      ...(Number.isSafeInteger(found.maxPosition)?{maxPosition:found.maxPosition}:{}),
      ...(versionId==='search-citation-v1'&&typeof found.label==='string'?{label:found.label.slice(0,480)}:{})
    };
  }
  const review=createReportReview({db,enabled,tenantId,identity,principal,input,transaction,readEvidence:readReportEvidence,rightsStore:reportRightsStore,citation,origin,json,headers});
  const feedback=createPathFeedbackHandler({db,enabled,principal,tenantId,transaction,origin});
  const garden=createPrivateGarden({db,enabled:enabled&&privateGarden===true,worldRoutes:worldRoutes===true,tenantId,principal,ownerScope,origin,transaction});
  const worldRoute=createWorldRoute({db,enabled:enabled&&worldRoutes===true,privateGarden:privateGarden===true,tenantId,principal,ownerScope,transaction,origin});
  async function handle(request) {
    const location=new URL(request.url);
    if(location.pathname==='/study/garden')return garden(request);
    if(location.pathname==='/study/world-route')return worldRoute(request);
    const resume=location.pathname.match(/^\/study\/(resume|correction)\/([a-f0-9-]{36})$/);
    if(resume){
      if(!enabled||typeof readStudySegment!=='function')return json({error:'STUDY_UNAVAILABLE'},404);
      if(location.origin!==origin||location.search)return json({error:'INVALID_REQUEST'},400);
      if(!['GET','HEAD'].includes(request.method))return json({error:'METHOD_NOT_ALLOWED'},405);
      return resumePrivateReading({request,id:resume[2],correction:resume[1]==='correction',db,tenantId,principal,citation,readStudySegment,headers,noteUnavailable:()=>audit.referenceUnavailable(request)});
    }
    if(location.pathname==='/study/privacy'){
      if(!enabled)return json({error:'STUDY_UNAVAILABLE'},503);
      if(location.origin!==origin||location.search)return json({error:'INVALID_REQUEST'},400);
      if(!['GET','HEAD'].includes(request.method))return json({error:'METHOD_NOT_ALLOWED'},405);
      try{const actor=await principal(request);
        return new Response(request.method==='HEAD'?null:privacyPage(audit,actor.subjectId),{headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
      }catch(e){return json({error:'STUDY_UNAVAILABLE'},e.studyStatus||503);}
    }
    const reviewResponse=await review.fetch(request);if(reviewResponse)return reviewResponse;
    const feedbackResponse=await feedback(request);
    if(feedbackResponse)return feedbackResponse;
    const url=new URL(request.url), expected=methods.get(url.pathname);
    if (!expected) return page.fetch(request);
    if (!enabled) return json({error:'STUDY_UNAVAILABLE'},503);
    if (url.origin!==origin || url.search) return json({error:'INVALID_REQUEST'},400);
    if (!expected.includes(request.method)) return new Response(null,{status:405,headers:{...headers,allow:expected.join(', ')}});
    try {
      const actor=await principal(request), scope=[tenantId,actor.subjectId];
      const confirmOwner=async()=>{
        const current=await principal(request);
        if(current.subjectId!==actor.subjectId) reject(401);
      };
      const items=()=>prepared(`SELECT id,version AS versionId,segment AS segmentKey,note,bookmarked,position,revision,
        source_hash AS sourceHash FROM study_items WHERE tenant=? AND owner=? ORDER BY version,segment`).all(...scope)
        .map(row=>({...row,bookmarked:Boolean(row.bookmarked)}));
      const reports=()=>{
        const rows=prepared(`SELECT id,version_id,segment_key,category,complaint,status,revision
          FROM study_reports WHERE tenant=? AND owner=? ORDER BY rowid`).all(...scope).map(row=>({...row,history:[]}));
        const byId=new Map(rows.map(row=>[row.id,row]));
        for(const e of prepared('SELECT report_id,payload FROM study_report_history WHERE tenant=? AND owner=? ORDER BY report_id,revision').all(...scope)){
          byId.get(e.report_id)?.history.push(JSON.parse(e.payload));
        }
        for(const notice of prepared('SELECT report_id,revision,seen FROM study_report_notices WHERE tenant=? AND owner=?').all(...scope)){
          const row=byId.get(notice.report_id);
          if(row?.revision===notice.revision)row.decisionUnread=notice.seen===0;
        }
        return rows;
      };
      const path=url.pathname.split('/').pop();
      if (request.method==='GET') {
        if (path==='reports') return json({private:true,reports:reports(),canReadCorrection:typeof readStudySegment==='function',canShare:review.configured,canReview:review.configured&&identity.canReviewCorrection(actor,{tenantId})});
        if (path==='export') return json({format:'dharmagate-private-study-v1',private:true,sourceTextIncluded:false,
          items:items().map(({sourceHash,...personal})=>personal),reports:reports(),
          worldRoutes:exportWorldRoute(db,scope),privateGarden:exportGarden(db,scope),
          practiceFeedback:prepared('SELECT path,choice,comment,submitted_at AS submittedAt FROM study_path_feedback WHERE tenant=? AND owner=? ORDER BY rowid').all(...scope)});
        const rows=[];
        for(const {sourceHash,...item} of items()) {
          const metadata=await citation(request,actor,item.versionId,item.segmentKey,sourceHash);
          if(!metadata)audit.limited(request);
          rows.push({...item,citationAvailable:!!metadata,citation:metadata,...(metadata&&typeof readStudySegment==='function'?{canResume:true}:{})});
        }
        await confirmOwner();
        return json({private:true,items:rows});
      }
      const body=await input(request);
      if(path==='report-notice'){
        if(Object.keys(body).length!==2||typeof body.id!=='string'||!/^[a-z0-9-]{1,120}$/i.test(body.id)||
           !Number.isSafeInteger(body.revision)||body.revision<1)reject(400);
        await confirmOwner();
        // Matching the precise decision makes retries safe across tabs and account switches.
        const marked=prepared('UPDATE study_report_notices SET seen=1 WHERE tenant=? AND owner=? AND report_id=? AND revision=?')
          .run(...scope,body.id,body.revision);
        if(!marked.changes)reject(404);
        return json({id:body.id,revision:body.revision,seen:true});
      }
      if (path==='private-data') {
        if (body.confirm!=='DELETE_MY_PRIVATE_STUDY' || Object.keys(body).length!==1) reject(400);
        await confirmOwner();
        return json(transaction(db,()=>{
          for (const table of ['study_gardens','study_world_routes','study_page_scopes','study_items','study_requests','study_report_notices','study_report_history','study_report_pins','study_reports','study_path_feedback','study_feedback_owners']) prepared('DELETE FROM '+table+' WHERE tenant=? AND owner=?').run(...scope);
          return {deleted:true,sourceVersionsDeleted:false};
        }));
      }
      const values=validate(body,path);
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([path,...values])));
      const fingerprint=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      const allowed=await citation(request,actor,body.versionId,body.segmentKey);
      if (!allowed) reject(403);
      if(path==='items' && Number.isSafeInteger(allowed.maxPosition) && body.position>allowed.maxPosition)reject(400);
      if(body.expectedSourceSha256&&allowed.source_sha256!==body.expectedSourceSha256)reject(409);
      let original=null;
      if(path==='reports'&&review.configured){
        try{original=await authorizedReportEvidence(readReportEvidence,body.versionId,body.segmentKey,{request,actor,tenantId});}
        catch{ /* Private reports can still be recorded while the review authority is unavailable. */ }
      }
      if(body.expectedSourceSha256 && !await citation(request,actor,body.versionId,body.segmentKey,body.expectedSourceSha256))reject(409);
      await confirmOwner();
      return json(transaction(db,()=>{
        const previous=prepared('SELECT fingerprint,receipt FROM study_requests WHERE tenant=? AND owner=? AND id=?').get(...scope,body.requestId);
        if(previous){
          if(previous.fingerprint!==fingerprint) reject(409);
          return JSON.parse(previous.receipt);
        }
        const key=[...scope,body.versionId,body.segmentKey];
        let receipt;
        if(path==='items'){
          const current=prepared('SELECT id,revision,source_hash FROM study_items WHERE tenant=? AND owner=? AND version=? AND segment=?').get(...key);
          if ((current?.revision??0)!==body.expectedRevision || current && allowed.source_sha256!==current.source_hash) reject(409);
          const id=current?.id??crypto.randomUUID(),revision=body.expectedRevision+1;
          prepared(`INSERT INTO study_items(tenant,owner,version,segment,id,source_hash,note,bookmarked,position,revision)
            VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant,owner,version,segment) DO UPDATE SET
            note=excluded.note,bookmarked=excluded.bookmarked,position=excluded.position,revision=excluded.revision`)
            .run(...key,id,allowed.source_sha256,body.note,Number(body.bookmarked),body.position,revision);
          receipt={id,revision};
        } else {
          const id=crypto.randomUUID();
          prepared(`INSERT INTO study_reports(tenant,owner,version_id,segment_key,id,category,complaint,status,revision)
            VALUES (?,?,?,?,?,?,?,'submitted',1)`).run(...key,id,body.category,body.complaint);
          prepared('INSERT INTO study_report_pins(tenant,owner,id,source_hash,evidence) VALUES(?,?,?,?,?)').run(...scope,id,allowed.source_sha256,original?JSON.stringify(original):null);
          receipt={id,status:'submitted',revision:1};
        }
        prepared('INSERT INTO study_requests(tenant,owner,id,fingerprint,receipt) VALUES (?,?,?,?,?)')
          .run(...scope,body.requestId,fingerprint,JSON.stringify(receipt));
        return receipt;
      }));
    }catch(error){return json({error:'STUDY_REQUEST_FAILED'},error.studyStatus||503);}
  }
  return {enabled,pathFeedback:enabled,evidenceAudit:audit?.evidenceAudit,purgeExpiredAccessAudit:audit?.prune,fetch:request=>audit?audit.observe(request,handle,()=>json({error:'STUDY_UNAVAILABLE'},503)):handle(request)};
}
