// Local single-tenant D1 fixture schema. No production identity or role mapping is inferred.
const actions = new Set(['operations.read','operations.submit','operations.workbench','operations.review','intake.read','intake.manage']);
const sessionToken = request => /(?:^|;\s*)dg_ops_dev=([a-f0-9]{32})(?:;|$)/.exec(request.headers.get('cookie')||'')?.[1]||'';
const now = "(unixepoch('subsec')*1000)";
const grants = `FROM dev_ops_sessions s JOIN dev_ops_grants g ON g.subject=s.subject AND g.tenant=s.tenant
  JOIN dev_ops_tenant t ON t.tenant=s.tenant AND t.singleton=1
  WHERE s.token=? AND s.tenant=? AND s.expires>${now} AND g.action=?`;
const evidence = `FROM dev_ops_evidence e JOIN dev_ops_evidence_read a ON e.id=a.evidence_id
  JOIN dev_ops_tenant t ON t.tenant=e.tenant AND t.singleton=1
  WHERE e.tenant=? AND a.subject=? AND e.version=? AND e.locator=? AND e.current=1 AND e.published=1`;
// A local authority record is issued by the host and independently verified.
const teacher = `FROM dev_teacher_grants g JOIN dev_ops_tenant t ON t.tenant=g.tenant AND t.singleton=1
  WHERE g.tenant=? AND g.subject=? AND g.verified=1 AND g.active=1 AND g.expires>${now}`;
const requireExists = query => 'SELECT CASE WHEN EXISTS(SELECT 1 '+query+') THEN 1 ELSE abs(-9223372036854775808) END';
const teacherActions=new Set(['teacher.read','teacher.author','teacher.review']);
export function localD1Authority(db,tenant,{courses=false}={}){
  return {
    async authorize(request,{action}){
      if(!actions.has(action)&&!(courses&&teacherActions.has(action)))return null;
      const token=sessionToken(request);
      const result=await db.prepare('SELECT s.subject,s.revision,s.expires,g.scope '+grants).bind(token,tenant,action).first();
      if(result)return {allowed:true,subject:result.subject,sessionRevision:result.revision,expiresAt:result.expires,scope:result.scope};
      const session=await db.prepare(`SELECT 1 FROM dev_ops_sessions s JOIN dev_ops_tenant t ON s.tenant=t.tenant AND t.singleton=1
        WHERE s.token=? AND s.tenant=? AND s.expires>${now}`).bind(token,tenant).first();
      return session?{allowed:false}:null;
    },
    ...(courses?{
    async readTeacherGrant(request,{actor}){
      const row=await db.prepare('SELECT g.subject,g.teacher AS teacherId,g.role,g.revision,g.expires AS expiresAt '+teacher)
        .bind(tenant,actor.subject).first();
      return row?{...row,active:true,issuerVerified:true}:null;
    },
    teacherGrantGuard(pin){
      return db.prepare(requireExists(teacher+' AND g.teacher=? AND g.role=? AND g.revision=? AND g.expires=?'))
        .bind(tenant,pin.subject,pin.teacherId,pin.role,pin.revision,pin.expiresAt);
    },
    }:{}),
    async readEvidence({versionId,locator},{actor}){
      const row=await db.prepare('SELECT e.work AS workId,e.hash AS contentSha256 '+evidence).bind(tenant,actor.subject,versionId,locator).first();
      return row?{...row,versionId,locator,current:true,published:true,actions:{read:true}}:null;
    },
    mutationGuard({actor,request,action,taskId,evidencePins}){
      if(!(['operations.submit','operations.review'].includes(action)||courses&&['teacher.author','teacher.review'].includes(action))||!Array.isArray(evidencePins))throw Error('UNBOUND_LOCAL_ACTION');
      const statements=[db.prepare(requireExists(grants+' AND s.subject=? AND s.revision=? AND s.expires=? AND g.scope=?'))
        .bind(sessionToken(request),tenant,action,actor.subject,actor.sessionRevision,actor.expiresAt,actor.scope)];
      if(action==='operations.review'&&actor.scope==='own'){
        statements.push(db.prepare(requireExists('FROM dg_ops_tasks WHERE id=? AND owner=?')).bind(taskId,actor.subject));
      }
      for(const p of evidencePins){
        statements.push(db.prepare(requireExists(evidence+' AND e.work=? AND e.hash=?')).bind(tenant,actor.subject,p.versionId,p.locator,p.workId,p.contentSha256));
      }
      return statements;
    },
  };
}
