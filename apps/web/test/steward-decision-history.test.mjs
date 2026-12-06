import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createD1OperationsStore,createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';

for(const kind of ['memory','sqlite'])test(kind+' history uses the decision time and a stable cursor across equal timestamps',async t=>{
  let store,add;
  if(kind==='memory'){
    store=createMemoryOperationsStore();
    add=task=>store.commit({requestId:task.id,digest:task.id,expectedRevision:0,task,event:{},result:{}},
      {actor:{subject:'test'},revalidate:async()=>{}});
  }else{
    const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
    sql.exec('CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,revision INTEGER,updated_at INTEGER,status TEXT,payload TEXT)');
    store=createD1OperationsStore({prepare:query=>({bind:(...args)=>({all:()=>({results:sql.prepare(query).all(...args)})})}),batch(){}},{mutationGuard(){}});
    add=task=>sql.prepare('INSERT INTO dg_ops_tasks VALUES(?,?,?,?,?)').run(task.id,task.revision,task.updatedAt,task.status,JSON.stringify(task));
  }
  for(let i=0;i<31;i++){
    const id='steward.'+i.toString(16).padStart(64,'0');
    await add({id,owner:'person-'+i,revision:2,category:i===30?'course':'steward',
      siteId:i===28?'DG-61':'DG-01',statement:'private statement',status:i===29?'pending':i%2?'approved':'rejected',
      createdAt:100-i,updatedAt:i>23?200:100});
  }
  const first=await store.stewardDecisions({site:'DG-01',after:null});
  assert.equal(first.length,26);
  assert.deepEqual(Object.keys(first[0]).sort(),['id','revision','siteId','status','updatedAt']);
  const last=first[24];
  const next=await store.stewardDecisions({site:'DG-01',after:{time:last.updatedAt,id:last.id}});
  const combined=[...first.slice(0,25),...next];
  assert.equal(combined.length,28);assert.equal(new Set(combined.map(r=>r.id)).size,28);
  for(let i=1;i<combined.length;i++)assert.ok(combined[i-1].updatedAt>combined[i].updatedAt||
    combined[i-1].updatedAt===combined[i].updatedAt&&combined[i-1].id<combined[i].id);
  assert.equal((await store.stewardDecisions({site:'DG-61',after:null})).length,1);
  assert.deepEqual(await store.stewardDecisions({site:'DG-02',after:null}),[]);
});
