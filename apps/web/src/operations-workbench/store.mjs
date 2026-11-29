import {fail} from './model.mjs';
const copy = value => structuredClone(value);
/** Explicit synthetic/test adapter. Never use as durable production persistence. */
export function createMemoryOperationsStore() {
  const tasks=new Map(),events=new Map(),receipts=new Map();let tail=Promise.resolve();
  return {kind:'synthetic-memory',async get(id){return tasks.has(id)?copy(tasks.get(id)):null;},async events(id){return copy(events.get(id)||[]);},
    async list({owner,offset=0,limit=25,status}){return [...tasks.values()].filter(x=>(!owner||x.owner===owner)&&(!status||x.status===status)).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id)).slice(offset,offset+limit).map(copy);},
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
export function createD1OperationsStore(db,{mutationGuard}={}) {
  if(!db?.prepare||!db?.batch||typeof mutationGuard!=='function')throw Error('D1_ATOMIC_AUTHORIZATION_GUARD_REQUIRED');
  const q=(sql,...args)=>db.prepare(sql).bind(...args),decode=row=>row?JSON.parse(row.payload):null;
  return {kind:'d1',async get(id){return decode(await q('SELECT payload FROM dg_ops_tasks WHERE id=?',id).first());},async events(id){return ((await q('SELECT payload FROM dg_ops_events WHERE task_id=? ORDER BY revision',id).all()).results||[]).map(decode);},
    async list({owner,offset=0,limit=25,status}){return ((await q('SELECT payload FROM dg_ops_tasks WHERE (? IS NULL OR owner=?) AND (? IS NULL OR status=?) ORDER BY updated_at DESC,id LIMIT ? OFFSET ?',owner||null,owner||null,status||null,status||null,limit,offset).all()).results||[]).map(decode);},
    async receipt(actor,requestId){const r=await q('SELECT digest,result FROM dg_ops_requests WHERE actor=? AND request_id=?',actor,requestId).first();return r?{digest:r.digest,result:JSON.parse(r.result)}:null;},
    async commit(change,context){
      await context.revalidate();const guard=await mutationGuard(context);const guards=Array.isArray(guard)?guard:[guard];if(!guards.length||guards.some(g=>!g||typeof g.bind!=='function'))throw Error('D1_ATOMIC_AUTHORIZATION_GUARD_REQUIRED');
      const previous=await this.receipt(context.actor.subject,change.requestId);if(previous){if(previous.digest!==change.digest)fail(409,'IDEMPOTENCY_CONFLICT');await db.batch(guards);return previous.result;}
      const t=change.task,expected=change.expectedRevision;
      const statements=[...guards,...(expected===0?[q('SELECT CASE WHEN (SELECT count(*) FROM dg_ops_tasks WHERE owner=?)<200 THEN 1 ELSE abs(-9223372036854775808) END',t.owner)]:[]),q(expected===0?'SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM dg_ops_tasks WHERE id=?) THEN 1 ELSE abs(-9223372036854775808) END':'SELECT CASE WHEN EXISTS(SELECT 1 FROM dg_ops_tasks WHERE id=? AND revision=?) THEN 1 ELSE abs(-9223372036854775808) END',...(expected===0?[t.id]:[t.id,expected])),
        expected===0?q('INSERT INTO dg_ops_tasks(id,owner,status,revision,updated_at,payload) VALUES(?,?,?,?,?,?)',t.id,t.owner,t.status,t.revision,t.updatedAt,JSON.stringify(t)):q('UPDATE dg_ops_tasks SET status=?,revision=?,updated_at=?,payload=? WHERE id=? AND revision=?',t.status,t.revision,t.updatedAt,JSON.stringify(t),t.id,expected),
        q('INSERT INTO dg_ops_events(task_id,revision,payload) VALUES(?,?,?)',t.id,t.revision,JSON.stringify(change.event)),
        q('INSERT INTO dg_ops_requests(actor,request_id,digest,result) VALUES(?,?,?,?)',context.actor.subject,change.requestId,change.digest,JSON.stringify(change.result))];
      try{await db.batch(statements);}catch(error){const receipt=await this.receipt(context.actor.subject,change.requestId);if(receipt){if(receipt.digest!==change.digest)fail(409,'IDEMPOTENCY_CONFLICT');await context.revalidate();await db.batch(guards);return receipt.result;}const current=await this.get(t.id);if(expected===0?!!current:current?.revision!==expected)fail(409,'STALE_REVISION');throw error;}
      return change.result;
    }
  };
}
