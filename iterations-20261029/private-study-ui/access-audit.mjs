// Audit only server-owned operation classes and outcomes. The alias lookup is separate from events.
const actions=new Map([
  ['/study','study_page'],['/study/world-route','world_route'],['/study/garden','private_garden'],['/api/study/items','study_items'],['/api/study/reports','reports'],
  ['/api/study/export','export'],['/api/study/private-data','erase'],['/api/study/report-review','report_review'],
  ['/study/report-review','report_review'],['/study/privacy','privacy'],
]);
const names={private_garden:'私人园景布置',world_route:'私人场景路线',study_page:'打开私人书房',study_resume:'继续私人阅读位置',study_items:'书签、笔记与阅读位置',reports:'私人纠错记录',report_review:'独立纠错审核',
  practice_feedback:'私人练习反馈',export:'导出本人资料',erase:'删除本人资料',privacy:'查看访问记录'};
const outcomes={allowed:'已完成',pending:'处理中或中断',unauthenticated:'会话失效',denied:'权限不足',invalid:'请求未完成',unavailable:'服务不可用',limited:'部分引用权限已失效',unavailable_reference:'本人保存的引用当前不可读'};
export function createStudyAudit(db,{tenantId,retentionDays=30,clock=Date.now}){
  if(!Number.isSafeInteger(retentionDays)||retentionDays<1)throw Error('INVALID_AUDIT_RETENTION');
  db.exec(`CREATE TABLE IF NOT EXISTS study_audit_scopes(tenant TEXT PRIMARY KEY,scope_ref TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS study_audit_aliases(tenant TEXT NOT NULL,owner TEXT NOT NULL,alias TEXT NOT NULL UNIQUE,PRIMARY KEY(tenant,owner));
    CREATE TABLE IF NOT EXISTS study_access_audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,scope_ref TEXT NOT NULL,at INTEGER NOT NULL,actor_ref TEXT,operation TEXT NOT NULL,verb TEXT NOT NULL,outcome TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS study_access_audit_owner ON study_access_audit(actor_ref,seq);
    CREATE INDEX IF NOT EXISTS study_access_audit_age ON study_access_audit(scope_ref,at);`);
  db.prepare('INSERT OR IGNORE INTO study_audit_scopes VALUES(?,?)').run(tenantId,crypto.randomUUID());
  const {scope_ref:scope}=db.prepare('SELECT scope_ref FROM study_audit_scopes WHERE tenant=?').get(tenantId);
  const active=new WeakMap();
  const alias=(owner)=>db.prepare('SELECT alias FROM study_audit_aliases WHERE tenant=? AND owner=?').get(tenantId,owner)?.alias;
  function prune(){
    db.prepare('DELETE FROM study_access_audit WHERE scope_ref=? AND at<?').run(scope,clock()-retentionDays*86400000);
    db.prepare('DELETE FROM study_audit_aliases WHERE tenant=? AND NOT EXISTS(SELECT 1 FROM study_access_audit WHERE actor_ref=alias)').run(tenantId);
  }
  const evidenceActions=new Set(['search','citation','version_metadata','answer','relations','external_transfer']);
  const evidenceAudit=Object.freeze({record(operation,outcome){
    if(!evidenceActions.has(operation)||!['allowed','denied','invalid','unavailable','pending','limited'].includes(outcome))throw Error('INVALID_AUDIT_EVENT');
    prune();
    db.prepare('INSERT INTO study_access_audit(scope_ref,at,operation,verb,outcome) VALUES(?,?,?,?,?)').run(scope,clock(),operation,'POST',outcome);
  }});
  return {retentionDays,evidenceAudit,prune,
    noteActor(request,owner){
      const a=active.get(request);
      if(!a)return;
      if(a.owner!==undefined&&a.owner!==owner){a.changed=true;return;}
      a.owner=owner;
    },
    limited(request){const a=active.get(request);if(a)a.limited=true;},
    referenceUnavailable(request){const a=active.get(request);if(a)a.referenceUnavailable=true;},
    recent(owner){
      return db.prepare('SELECT at,operation,verb,outcome FROM study_access_audit WHERE actor_ref=? ORDER BY seq DESC LIMIT 50').all(alias(owner)||'');
    },
    async observe(request,handle,unavailable){
      const path=new URL(request.url).pathname;
      const op=actions.get(path.replace(/\/$/,''))||(path.startsWith('/study/resume/')?'study_resume':null)||(path.startsWith('/study/practice-feedback/')?'practice_feedback':null);
      if(!op)return handle(request);
      let seq;
      const ctx={};
      try{
        prune();
        const verb=['GET','HEAD','POST','DELETE'].includes(request.method)?request.method:'OTHER';
        seq=db.prepare("INSERT INTO study_access_audit(scope_ref,at,operation,verb,outcome) VALUES(?,?,?,?,'pending')").run(scope,clock(),op,verb).lastInsertRowid;
        active.set(request,ctx);
        const response=await handle(request),status=response?.status||503;
        const outcome=ctx.changed?'denied':status<400?(ctx.limited?'limited':'allowed'):status===401?'unauthenticated':status===403?'denied':status===404&&ctx.referenceUnavailable?'unavailable_reference':status<500?'invalid':'unavailable';
        let ref=null;
        if(ctx.owner&&!ctx.changed){
          db.prepare('INSERT OR IGNORE INTO study_audit_aliases VALUES(?,?,?)').run(tenantId,ctx.owner,crypto.randomUUID());
          ref=alias(ctx.owner);
        }
        db.prepare('UPDATE study_access_audit SET actor_ref=?,outcome=? WHERE seq=?').run(ref,outcome,seq);
        return response;
      }catch{
        if(seq)try{db.prepare("UPDATE study_access_audit SET outcome='unavailable' WHERE seq=?").run(seq);}catch{}
        return unavailable();
      }finally{active.delete(request);}
    },
  };
}
export function privacyPage(audit,owner){
  const rows=audit.recent(owner);
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>书房隐私与访问记录</title><main><a href="/study">返回我的学习</a><h1>书房隐私与访问记录</h1>'+
    '<p>笔记、书签、位置和练习反馈按租户及账号保存。纠错报告由本人选择送审后，同租户的独立审核员才能阅读。书房不向模型传输这些资料。</p>'+
    '<p>引用保存版本、段落和校验信息。导出包含本人的学习资料，来源正文不在导出包中。<a href="/study#export">导出本人资料</a>或<a href="/study#delete-confirm">删除本人资料</a></p>'+
    '<h2>本账号最近的访问记录</h2><p>审计记录保存操作类型、时间、结果和随机账号代号。保留期为 '+audit.retentionDays+' 天。下次访问或定时清理时移除过期记录。这里最多显示 50 条。</p>'+
    (rows.length?'<ul>'+rows.map(row=>'<li>'+new Date(row.at).toISOString()+' · '+names[row.operation]+' · '+({POST:'提交',DELETE:'删除',GET:'读取',HEAD:'读取元信息',OTHER:'其他'}[row.verb])+' · '+outcomes[row.outcome]+'</li>').join('')+'</ul>':'<p>尚无访问记录。</p>')+'</main></html>';
}
