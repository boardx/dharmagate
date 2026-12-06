// Local/dedicated synchronous SQLite adapter for the existing reserve/commit/release contract.
// The counters measure application work, never vendor tokens, currency or email delivery.
import {createHmac,randomBytes} from 'node:crypto';

export function createAnswerBudget({db,tenantId,windowMs=86400000,maxCalls,maxConcurrent=4,maxAttempts=3,clock=Date.now}){
  if(!db?.prepare||typeof tenantId!=='string'||!tenantId||![windowMs,maxConcurrent,maxAttempts].every(n=>Number.isSafeInteger(n)&&n>0)||
    !Number.isSafeInteger(maxCalls)||maxCalls<0)throw Error('INVALID_BUDGET_CONFIGURATION');
  db.exec(`CREATE TABLE IF NOT EXISTS dg_model_budget_keys(tenant TEXT PRIMARY KEY,secret BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS dg_model_limits(tenant TEXT PRIMARY KEY,window_ms INTEGER NOT NULL,max_calls INTEGER NOT NULL,max_concurrent INTEGER NOT NULL,max_attempts INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS dg_model_tasks(tenant TEXT NOT NULL,owner TEXT NOT NULL,task TEXT NOT NULL,window_at INTEGER NOT NULL,allowance INTEGER NOT NULL,PRIMARY KEY(tenant,owner,task));
    CREATE TABLE IF NOT EXISTS dg_model_attempts(tenant TEXT NOT NULL,owner TEXT NOT NULL,task TEXT NOT NULL,attempt INTEGER NOT NULL,
    fingerprint TEXT NOT NULL,started INTEGER NOT NULL,window_at INTEGER NOT NULL,stage TEXT NOT NULL,active INTEGER NOT NULL,
    sent INTEGER NOT NULL DEFAULT 0,input_bytes INTEGER,output_bytes INTEGER,completed INTEGER,retry_at INTEGER,failure_code TEXT,
    PRIMARY KEY(tenant,owner,task,attempt));
    CREATE TABLE IF NOT EXISTS dg_model_evidence_versions(tenant TEXT NOT NULL,owner TEXT NOT NULL,task TEXT NOT NULL,
    attempt INTEGER NOT NULL,model_version TEXT NOT NULL,index_version TEXT NOT NULL,PRIMARY KEY(tenant,owner,task,attempt));
    CREATE INDEX IF NOT EXISTS dg_model_budget_window ON dg_model_attempts(tenant,window_at,stage);`);
  db.prepare('INSERT OR IGNORE INTO dg_model_budget_keys VALUES(?,?)').run(tenantId,randomBytes(32));
  db.prepare('INSERT OR IGNORE INTO dg_model_limits VALUES(?,?,?,?,?)').run(tenantId,windowMs,maxCalls,maxConcurrent,maxAttempts);
  const key=db.prepare('SELECT secret FROM dg_model_budget_keys WHERE tenant=?').get(tenantId).secret;
  const digest=(kind,value)=>createHmac('sha256',key).update(kind+'\0'+value).digest('hex');
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}};
  const getOwner=id=>digest('actor',id);
  function identity({principalId,operation,taskId,inputFingerprint}){
    if(operation!=='evidence-answer'||typeof principalId!=='string'||!principalId||typeof taskId!=='string'||
      !/^[-a-zA-Z0-9]{1,100}$/.test(taskId)||typeof inputFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(inputFingerprint))throw Error('INVALID_RESERVATION');
    return {scope:[tenantId,getOwner(principalId),taskId],pin:digest('input',inputFingerprint)};
  }
  function recordVersions(args,modelVersion,indexVersion){
    if(modelVersion===undefined && indexVersion===undefined)return;
    if(![modelVersion,indexVersion].every(v=>typeof v==='string'&&v.length&&v.length<=120&&!/[\u0000-\u001f\u007f]/u.test(v)))throw Error('INVALID_EVIDENCE_VERSION');
    db.prepare('INSERT INTO dg_model_evidence_versions VALUES(?,?,?,?,?,?)').run(...args,modelVersion,indexVersion);
  }
  function settleAllowance(scope){
    db.prepare('UPDATE dg_model_tasks SET allowance=(SELECT COUNT(*) FROM dg_model_attempts WHERE tenant=? AND owner=? AND task=? AND sent=1) WHERE tenant=? AND owner=? AND task=?').run(...scope,...scope);
  }
  function reclaimUndispatched(now){
    // A dispatched call keeps its slot until its provider actually settles.
    const expired=db.prepare("UPDATE dg_model_attempts SET stage='released',active=0,completed=? WHERE tenant=? AND stage='reserved' AND sent=0 AND started<? RETURNING owner,task,attempt").all(now,tenantId,now-60000);
    for(const row of expired){
      const scope=[tenantId,row.owner,row.task];
      const task=db.prepare('SELECT allowance FROM dg_model_tasks WHERE tenant=? AND owner=? AND task=?').get(...scope);
      if(task && row.attempt>=task.allowance)settleAllowance(scope);
    }
  }
  function usage(principalId,taskId){
    const rows=db.prepare('SELECT attempt,stage,started,completed,sent,active,input_bytes,output_bytes,retry_at,failure_code,model_version,index_version FROM dg_model_attempts LEFT JOIN dg_model_evidence_versions USING(tenant,owner,task,attempt) WHERE tenant=? AND owner=? AND task=? ORDER BY attempt').all(tenantId,getOwner(principalId),taskId);
    if(!rows.length)return null;
    return {taskId,attempts:rows.map(r=>({attempt:r.attempt,status:r.stage,providerInFlight:!!r.active&&!!r.sent,providerCalls:r.sent,inputBytes:r.input_bytes,
      ...(r.model_version?{modelVersion:r.model_version,indexVersion:r.index_version}:{}),outputBytes:r.output_bytes,elapsedMs:r.completed===null?null:r.completed-r.started,retryAt:r.retry_at})),
      alerts:rows.filter(r=>r.failure_code).map(r=>({attempt:r.attempt,code:r.failure_code,at:r.completed})),
      providerCalls:rows.reduce((n,r)=>n+r.sent,0),knownInputBytes:rows.reduce((n,r)=>n+(r.input_bytes||0),0),
      knownOutputBytes:rows.reduce((n,r)=>n+(r.output_bytes||0),0),billedTokens:null,emailDeliveries:null};
  }
  return {usage,
    setCallLimit(value){
      if(!Number.isSafeInteger(value)||value<0)throw Error('INVALID_CALL_LIMIT');
      db.prepare('UPDATE dg_model_limits SET max_calls=? WHERE tenant=?').run(value,tenantId);
    },
    recordCacheHit(input){
      const {scope,pin}=identity(input);
      return tx(()=>{
        const now=clock();
        reclaimUndispatched(now);
        const last=db.prepare('SELECT fingerprint,stage,active,attempt FROM dg_model_attempts WHERE tenant=? AND owner=? AND task=? ORDER BY attempt DESC LIMIT 1').get(...scope);
        if(last && last.fingerprint!==pin)return {allowed:false,reason:'TASK_INPUT_CHANGED'};
        if(last?.active)return {allowed:false,reason:'TASK_IN_FLIGHT',retryAfter:1};
        if(last?.stage==='succeeded'||last?.stage==='cached')return {allowed:true};
        const args=[...scope,(last?.attempt||0)+1];
        db.prepare(`INSERT INTO dg_model_attempts(tenant,owner,task,attempt,fingerprint,started,window_at,stage,active,input_bytes,output_bytes,completed)
          VALUES(?,?,?,?,?,?,?,'cached',0,0,0,?)`).run(...args,pin,now,now,now);
        recordVersions(args,input.modelVersion,input.indexVersion);
        if(last)settleAllowance(scope);
        return {allowed:true};
      });
    },
    reserve(input){
    const {scope,pin}=identity(input);
    const {modelVersion,indexVersion}=input;
    return tx(()=>{
      const {window_ms:windowMs,max_calls:maxCalls,max_attempts:maxAttempts,max_concurrent:maxConcurrent}=db.prepare('SELECT * FROM dg_model_limits WHERE tenant=?').get(tenantId);
      const now=clock(),windowAt=Math.floor(now/windowMs)*windowMs;
      reclaimUndispatched(now);
      const last=db.prepare('SELECT * FROM dg_model_attempts WHERE tenant=? AND owner=? AND task=? ORDER BY attempt DESC LIMIT 1').get(...scope);
      const deny=(reason,retryAfter)=>({allowed:false,reason,...(retryAfter?{retryAfter}:{})});
      if(last?.fingerprint&&last.fingerprint!==pin)return deny('TASK_INPUT_CHANGED');
      if(last?.stage==='succeeded'||last?.stage==='cached')return deny('TASK_ALREADY_COMPLETED');
      if(last?.active)return deny('TASK_IN_FLIGHT',1);
      const admission=db.prepare('SELECT allowance,window_at FROM dg_model_tasks WHERE tenant=? AND owner=? AND task=?').get(...scope);
      const attempts=last?.attempt||0;
      if(admission&&attempts>=admission.allowance)return deny('RETRY_LIMIT');
      if(last?.retry_at>now)return deny('TASK_BACKOFF',Math.ceil((last.retry_at-now)/1000));
      if(db.prepare('SELECT COUNT(*) n FROM dg_model_attempts WHERE tenant=? AND active=1').get(tenantId).n>=maxConcurrent)return deny('CONCURRENT_LIMIT',1);
      let allowance=admission?.allowance;
      if(!admission){
        const reserved=db.prepare('SELECT COALESCE(SUM(allowance),0) n FROM dg_model_tasks WHERE tenant=? AND window_at=?').get(tenantId,windowAt).n;
        allowance=Math.min(maxAttempts,maxCalls-reserved);
        if(allowance<1)return deny('BUDGET_DENIED',Math.max(1,Math.ceil((windowAt+windowMs-now)/1000)));
        db.prepare('INSERT INTO dg_model_tasks VALUES(?,?,?,?,?)').run(...scope,windowAt,allowance);
      }
      const attempt=(last?.attempt||0)+1,args=[...scope,attempt];
      db.prepare("INSERT INTO dg_model_attempts(tenant,owner,task,attempt,fingerprint,started,window_at,stage,active) VALUES(?,?,?,?,?,?,?,'reserved',1)").run(...args,pin,now,admission?.window_at??windowAt);
      recordVersions(args,modelVersion,indexVersion);
      const update=(set,condition,...values)=>db.prepare('UPDATE dg_model_attempts SET '+set+
        ' WHERE tenant=? AND owner=? AND task=? AND attempt=? AND '+condition).run(...values,...args);
      return {allowed:true,
        start(inputBytes){if(!Number.isSafeInteger(inputBytes)||inputBytes<0)throw Error('INVALID_INPUT_MEASURE');if(!db.prepare("UPDATE dg_model_attempts SET stage='running',sent=1,input_bytes=? WHERE tenant=? AND owner=? AND task=? AND attempt=? AND stage='reserved' AND active=1").run(inputBytes,...args).changes)throw Error('RESERVATION_EXPIRED');},
        providerSettled(){update('active=0',"stage IN ('succeeded','failed') AND active=1");},
        commit({outcome,outputBytes,providerSettled=true,failureCode}){
          const ok=outcome==='provider-attempt-succeeded',finished=clock();
          return tx(()=>{
            const alert=ok?null:['PROVIDER_TIMEOUT','MODEL_UNAVAILABLE','MODEL_RESPONSE_INVALID','MODEL_CITATION_INVALID','ACCESS_CHANGED','SOURCE_UNAVAILABLE'].includes(failureCode)?failureCode:'ATTEMPT_FAILED';
            const delay=ok||attempt>=allowance?null:Math.min(60,2**Math.min(attempts,6));
            const changed=update('stage=?,active=?,output_bytes=?,completed=?,failure_code=?,retry_at=?',
              "stage='running' AND sent=1",ok?'succeeded':'failed',providerSettled?0:1,
              Number.isSafeInteger(outputBytes)&&outputBytes>=0?outputBytes:null,finished,alert,delay===null?null:finished+delay*1000);
            if(!changed.changes)return;
            if(ok||attempt>=allowance)settleAllowance(scope);
            if(!ok)return delay===null?{retryExhausted:true}:{retryAfter:delay};
          });
        },
        release(){
          tx(()=>{
            const released=update("stage='released',active=0,completed=?","stage='reserved' AND sent=0",clock());
            if(released.changes && attempt>=allowance)settleAllowance(scope);
          });
        }
      };
    });
  }};
}
