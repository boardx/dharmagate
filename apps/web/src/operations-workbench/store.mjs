import {m9PilotProgram,eventDuration} from './event-programs.mjs';
import {fail} from './model.mjs';
const copy = value => structuredClone(value);
/** Explicit synthetic/test adapter. Never use as durable production persistence. */
export function createMemoryOperationsStore() {
  const tasks=new Map(),events=new Map(),receipts=new Map();let tail=Promise.resolve();
  return {kind:'synthetic-memory',async get(id){return tasks.has(id)?copy(tasks.get(id)):null;},async events(id){return copy(events.get(id)||[]);},
    async eventMeasurements(id,before){
      return copy((events.get(id)||[]).filter(e=>e.measurement&&e.revision<before).slice(-21).reverse());
    },
    async eventCalendar(offset,now,owner=null){
      const upcoming=t=>['scheduled','live'].includes(t.status)&&t.start+eventDuration(t)>now;
      return [...tasks.values()].filter(t=>t.category==='hosted-event'&&(t.program!==m9PilotProgram||t.owner===owner)).sort((a,b)=>Number(upcoming(b))-Number(upcoming(a))||
        (upcoming(a)?a.start-b.start:b.start-a.start)).slice(offset,offset+21).map(copy);
    },
    async guideHistory(id,before){
      return copy((events.get(id)||[]).filter(e=>['approve','withdraw','return'].includes(e.action)&&e.revision<before).slice(-21).reverse());
    },
    async guideReleases(offset,withdrawn=false){
      return [...tasks.values()].filter(t=>t.category==='community-guide'&&(withdrawn?!t.published&&t.lastWithdrawn:t.published)).sort((a,b)=>a.id.localeCompare(b.id))
        .slice(offset,offset+21).map(t=>({id:t.id,title:(withdrawn?t.lastWithdrawn:t.published).title}));
    },
    async stewardDecisions({site,after}){
      return [...tasks.values()].filter(t=>t.category==='steward'&&['approved','rejected'].includes(t.status)&&
        (!site||t.siteId===site)&&(!after||t.updatedAt<after.time||t.updatedAt===after.time&&t.id>after.id))
        .sort((a,b)=>b.updatedAt-a.updatedAt||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,26)
        .map(({id,siteId,revision,updatedAt,status})=>({id,siteId,revision,updatedAt,status}));
    },
    async stewardQueue({site,after,details=true}){
      const pending=[...tasks.values()].filter(t=>t.category==='steward'&&t.status==='pending')
        .sort((a,b)=>a.createdAt-b.createdAt||(a.id<b.id?-1:a.id>b.id?1:0));
      const counts=new Map();
      for(const task of pending){
        if(!counts.has(task.siteId))counts.set(task.siteId,{siteId:task.siteId,count:0,oldest:task.createdAt});
        counts.get(task.siteId).count++;
      }
      const rows=pending.filter(t=>details&&site===t.siteId&&(!after||t.createdAt>after.time||t.createdAt===after.time&&t.id>after.id))
        .slice(0,26).map(({id,siteId,statement,supplement,revision,createdAt})=>({id,siteId,statement,...(supplement?{supplement}:{}),revision,createdAt}));
      return {groups:[...counts.values()],rows};
    },
    async list({owner,offset=0,limit=25,status,category,teacherId,siteId,version}){return [...tasks.values()].filter(x=>(!siteId||x.siteId===siteId)&&(!version||x.version===version)&&(!owner||x.owner===owner)&&(!status||x.status===status)&&(category?x.category===category:!['course','asset-rights','steward','waymark','waymark-submission','community-guide','hosted-event'].includes(x.category))&&(!teacherId||x.teacherId===teacherId)).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id)).slice(offset,offset+limit).map(copy);},
    async receipt(actor,requestId){return copy(receipts.get(actor+':'+requestId)||null);},
    async commit(change,context){const prior=tail;let release;tail=new Promise(resolve=>{release=resolve;});await prior;try{await context.revalidate();const key=context.actor.subject+':'+change.requestId,previous=receipts.get(key);if(previous){if(previous.digest!==change.digest)fail(409,'IDEMPOTENCY_CONFLICT');return copy(previous.result);}
      const current=tasks.get(change.task.id);if(change.expectedRevision===0?!!current:(!current||current.revision!==change.expectedRevision))fail(409,'STALE_REVISION');
      if(change.expectedRevision===0&&[...tasks.values()].filter(t=>t.owner===change.task.owner).length>=200)fail(429,'TASK_CAPACITY_REACHED');
      tasks.set(change.task.id,copy(change.task));events.set(change.task.id,[...(events.get(change.task.id)||[]),copy(change.event)]);receipts.set(key,{digest:change.digest,result:copy(change.result)});return copy(change.result);
    }finally{release();}}
  };
}
/**
 * D1 adapter contract. Caller must supply a prepared SQL authorization assertion
 * that checks current DB session/identity/grants in this same atomic batch.
 * No schema is created here. The local fixture is not an approved migration.
 */
export function createD1OperationsStore(db,{mutationGuard,institutionRightsGuard,teacherGrantGuard}={}) {
  if(!db?.prepare||!db?.batch||typeof mutationGuard!=='function')throw Error('D1_ATOMIC_AUTHORIZATION_GUARD_REQUIRED');
  const q=(sql,...args)=>db.prepare(sql).bind(...args),decode=row=>row?JSON.parse(row.payload):null;
  return {kind:'d1',async get(id){return decode(await q('SELECT payload FROM dg_ops_tasks WHERE id=?',id).first());},async events(id){return ((await q('SELECT payload FROM dg_ops_events WHERE task_id=? ORDER BY revision',id).all()).results||[]).map(decode);},
    async eventMeasurements(id,before){
      const rows=await q("SELECT payload FROM dg_ops_events WHERE task_id=? AND revision<? AND json_type(payload,'$.measurement')='object' ORDER BY revision DESC LIMIT 21",id,before).all();
      return (rows.results||[]).map(decode);
    },
    async eventCalendar(offset,now,owner=null){
      return (await q(`SELECT payload FROM (SELECT payload,id,status IN ('scheduled','live') AND json_extract(payload,'$.start')+
        CASE WHEN json_extract(payload,'$.program')=? THEN 1800000 ELSE 3600000 END>? AS upcoming
        FROM dg_ops_tasks WHERE json_extract(payload,'$.category')='hosted-event'
        AND (json_extract(payload,'$.program') IS NOT ? OR owner=?))
        ORDER BY upcoming DESC, CASE WHEN upcoming THEN id END ASC, id DESC LIMIT 21 OFFSET ?`,m9PilotProgram,now,m9PilotProgram,owner,offset).all()).results.map(decode);
    },
    async guideHistory(id,before){
      return (await q("SELECT payload FROM dg_ops_events WHERE task_id=? AND revision<? AND json_extract(payload,'$.action') IN ('approve','withdraw','return') ORDER BY revision DESC LIMIT 21",id,before).all()).results.map(decode);
    },
    async guideReleases(offset,withdrawn=false){
      const column=withdrawn?'$.lastWithdrawn':'$.published';
      return (await q("SELECT id,json_extract(payload,?) AS title FROM dg_ops_tasks WHERE json_extract(payload,'$.category')='community-guide' AND json_type(payload,?)='object' AND (?=0 OR json_extract(payload,'$.published') IS NULL) ORDER BY id LIMIT 21 OFFSET ?",column+'.title',column,withdrawn?1:0,offset).all()).results;
    },
    async stewardDecisions({site,after}){
      const rows=await q(`SELECT id,json_extract(payload,'$.siteId') siteId,revision,updated_at updatedAt,status
        FROM dg_ops_tasks WHERE json_extract(payload,'$.category')='steward' AND status IN ('approved','rejected')
        AND (? IS NULL OR json_extract(payload,'$.siteId')=?) AND
        (? IS NULL OR updated_at<? OR (updated_at=? AND id>?))
        ORDER BY updated_at DESC,id LIMIT 26`,site,site,after?.time??null,after?.time??null,after?.time??null,after?.id??null).all();
      return rows.results||[];
    },
    async stewardQueue({site,after,details=true}){
      if(!site||!details){
        const {results:groups}=await q(`SELECT json_extract(payload,'$.siteId') siteId,count(*) count,
          min(json_extract(payload,'$.createdAt')) oldest FROM dg_ops_tasks WHERE status='pending'
          AND json_extract(payload,'$.category')='steward' AND (? IS NULL OR json_extract(payload,'$.siteId')=?)
          GROUP BY siteId ORDER BY oldest,siteId`,site,site).all();
        return {groups,rows:[]};
      }
      // Aggregate and read the page in one snapshot; a decided row can disappear between pages.
      const sql=`WITH pending AS (
        SELECT id,revision,json_extract(payload,'$.siteId') siteId,json_extract(payload,'$.createdAt') createdAt
        FROM dg_ops_tasks WHERE status='pending' AND json_extract(payload,'$.category')='steward'
      ), page AS (
        SELECT * FROM pending WHERE (? IS NULL OR siteId=?) AND (? IS NULL OR (createdAt,id)>(?,?))
        ORDER BY createdAt,id LIMIT 26
      )
      SELECT 0 entry,siteId,count(*) count,min(createdAt) oldest,NULL id,NULL revision,NULL createdAt,NULL statement,NULL supplement
      FROM pending GROUP BY siteId
      UNION ALL SELECT 1,p.siteId,NULL,NULL,p.id,p.revision,p.createdAt,json_extract(t.payload,'$.statement'),json_extract(t.payload,'$.supplement')
      FROM page p JOIN dg_ops_tasks t ON t.id=p.id ORDER BY entry,oldest,createdAt,id,siteId`;
      const {results}=await q(sql,site,site,after?.time??null,after?.time??null,after?.id??null).all();
      const groups=[],rows=[];
      for(const record of results){
        if(record.entry===0){const {siteId,count,oldest}=record;groups.push({siteId,count,oldest});}
        else{const {id,siteId,revision,createdAt,statement,supplement}=record;rows.push({id,siteId,revision,createdAt,statement,...(supplement?{supplement}:{})});}
      }
      return {groups,rows};
    },
    async list({owner,offset=0,limit=25,status,category,teacherId,siteId,version}){return ((await q(`SELECT payload FROM dg_ops_tasks WHERE (? IS NULL OR owner=?) AND (? IS NULL OR status=?) AND ((? IS NULL AND json_extract(payload,'$.category') NOT IN ('course','asset-rights','steward','waymark','waymark-submission','community-guide','hosted-event')) OR json_extract(payload,'$.category')=?) AND (? IS NULL OR json_extract(payload,'$.teacherId')=?) AND (? IS NULL OR json_extract(payload,'$.siteId')=?) AND (? IS NULL OR json_extract(payload,'$.version')=?) ORDER BY updated_at DESC,id LIMIT ? OFFSET ?`,owner||null,owner||null,status||null,status||null,category||null,category||null,teacherId||null,teacherId||null,siteId||null,siteId||null,version||null,version||null,limit,offset).all()).results||[]).map(decode);},
    async receipt(actor,requestId){const r=await q('SELECT digest,result FROM dg_ops_requests WHERE actor=? AND request_id=?',actor,requestId).first();return r?{digest:r.digest,result:JSON.parse(r.result)}:null;},
    async commit(change,context){
      await context.revalidate();const guard=await mutationGuard(context);const guards=Array.isArray(guard)?[...guard]:[guard];
      if(context.teacherPin){
        if(typeof teacherGrantGuard!=='function')fail(503,'TEACHER_AUTHORITY_UNAVAILABLE');
        guards.push(await teacherGrantGuard(context.teacherPin,context));
      }
      if(context.institutionPin){
        if(typeof institutionRightsGuard!=='function')fail(503,'RIGHTS_SERVICE_UNAVAILABLE');
        // The supplied statement must assert the pin, applicable purposes and
        // expiry against the authority in this same atomic D1 batch.
        guards.push(await institutionRightsGuard(context.institutionPin,context));
      }
      if(!guards.length||guards.some(g=>!g||typeof g.bind!=='function'))throw Error('D1_ATOMIC_AUTHORIZATION_GUARD_REQUIRED');
      const replay=async receipt=>{
        await context.revalidate();
        if(receipt.digest!==change.digest)fail(409,'IDEMPOTENCY_CONFLICT');
        try{await db.batch(guards);}catch(error){await context.revalidate();throw error;}
        return receipt.result;
      };
      const previous=await this.receipt(context.actor.subject,change.requestId);
      if(previous)return replay(previous);
      const t=change.task,expected=change.expectedRevision;
      const statements=[...guards,...(expected===0?[q('SELECT CASE WHEN (SELECT count(*) FROM dg_ops_tasks WHERE owner=?)<200 THEN 1 ELSE abs(-9223372036854775808) END',t.owner)]:[]),q(expected===0?'SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM dg_ops_tasks WHERE id=?) THEN 1 ELSE abs(-9223372036854775808) END':'SELECT CASE WHEN EXISTS(SELECT 1 FROM dg_ops_tasks WHERE id=? AND revision=?) THEN 1 ELSE abs(-9223372036854775808) END',...(expected===0?[t.id]:[t.id,expected])),
        expected===0?q('INSERT INTO dg_ops_tasks(id,owner,status,revision,updated_at,payload) VALUES(?,?,?,?,?,?)',t.id,t.owner,t.status,t.revision,t.updatedAt,JSON.stringify(t)):q('UPDATE dg_ops_tasks SET status=?,revision=?,updated_at=?,payload=? WHERE id=? AND revision=?',t.status,t.revision,t.updatedAt,JSON.stringify(t),t.id,expected),
        q('INSERT INTO dg_ops_events(task_id,revision,payload) VALUES(?,?,?)',t.id,t.revision,JSON.stringify(change.event)),
        q('INSERT INTO dg_ops_requests(actor,request_id,digest,result) VALUES(?,?,?,?)',context.actor.subject,change.requestId,change.digest,JSON.stringify(change.result))];
      try{await db.batch(statements);}catch(error){
        const receipt=await this.receipt(context.actor.subject,change.requestId);
        if(receipt)return replay(receipt);
        const current=await this.get(t.id);
        await context.revalidate();
        if(expected===0?!!current:current?.revision!==expected)fail(409,'STALE_REVISION');
        throw error;
      }
      return change.result;
    }
  };
}
