import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRouter} from '../src/create-router.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createD1OperationsStore,createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';

const origin='https://dharmagate.us',base='/api/teacher/courses';
const draft={title:'授课草稿',lesson:'<script>未审核</script>',draftOrigin:'ai',expectedRevision:0,requestId:'draft-1',evidence:{versionId:'book-1',locator:'p.4'}};
const decision={decision:'approved',reason:'核对教材并完成审阅',expectedRevision:1,requestId:'review-1'};
function sqliteStore(t,state){
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec(`CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT);
    CREATE TABLE dg_ops_events(task_id TEXT,revision INTEGER,payload TEXT,PRIMARY KEY(task_id,revision));
    CREATE TABLE dg_ops_requests(actor TEXT,request_id TEXT,digest TEXT,result TEXT,PRIMARY KEY(actor,request_id));
    CREATE TABLE grants(subject TEXT PRIMARY KEY,revision TEXT);
    INSERT INTO grants VALUES('writer','g1'),('reader','g1');`);
  function statement(sql,args=[]){
    const stmt=sqlite.prepare(sql);
    return {bind:(...values)=>statement(sql,values),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)};
  }
  const db={prepare:statement,batch(stmts){sqlite.exec('BEGIN IMMEDIATE');try{for(const s of stmts)s.run();sqlite.exec('COMMIT');}
    catch(error){sqlite.exec('ROLLBACK');throw error;}}};
  return createD1OperationsStore(db,{mutationGuard:()=>statement('SELECT 1'),teacherGrantGuard:pin=>{
    if(state.atomicRevoked)sqlite.prepare('DELETE FROM grants WHERE subject=?').run(pin.subject);
    return statement('SELECT CASE WHEN EXISTS(SELECT 1 FROM grants WHERE subject=? AND revision=?) THEN 1 ELSE abs(-9223372036854775808) END',
      [pin.subject,pin.revision]);
  }});
}
function fixture(t,durable=false){
  const state={who:'writer',teacherId:'mentor-a',valid:true,atomicRevoked:false,hash:'a'.repeat(64)};
  const store=durable?sqliteStore(t,state):createMemoryOperationsStore();
  const trust={enabled:true,allowSyntheticStore:!durable,store,clock:()=>10,
    authorize:()=>({allowed:true,subject:state.who,expiresAt:900,sessionRevision:'s1',scope:'all'}),
    readTeacherGrant:()=>({active:true,issuerVerified:state.valid,teacherId:state.teacherId,subject:state.who,
      revision:'g1',expiresAt:900,role:state.who==='writer'?'author-reviewer':'reviewer'}),
    readEvidence:r=>({...r,current:true,published:true,actions:{read:true},workId:'book',contentSha256:state.hash})};
  const app=createOperationsWorkbench(trust);
  const router=createRouter({fetch:()=>new Response('retained')},'home',{operationsWorkbench:app});
  async function send(path,body){
    const response=await router.fetch(new Request(origin+path,{method:body?'POST':'GET',
      headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-dg-operations':'1'},body:body&&JSON.stringify(body)}));
    return {status:response.status,data:response.headers.get('content-type')?.includes('json')?await response.json():await response.text()};
  }
  return {state,send,trust};
}
for(const durable of [false,true])test((durable?'SQLite':'memory')+' preserves authored versions and independent teacher review',async t=>{
  const {send,state}=fixture(t,durable);
  assert.match((await send('/admin/workbench')).data,/href="\/teacher\/workbench"/);
  const created=await send(base,draft);assert.equal(created.status,201);
  const {id}=created.data,course=base+'/'+id;
  assert.deepEqual((await send(base,draft)).data,created.data);
  assert.equal((await send(course+'/review',decision)).status,403);
  assert.deepEqual((await send('/api/operations/tasks')).data.items,[]);
  assert.equal((await send('/api/operations/tasks/'+id)).status,404);
  state.who='reader';
  assert.equal((await send(course+'/versions',{...draft,expectedRevision:1})).status,403);
  state.hash='b'.repeat(64);
  assert.equal((await send(course+'/review',decision)).status,409);
  state.hash='a'.repeat(64);
  const reviewed=await send(course+'/review',decision);
  assert.equal(reviewed.data.status,'approved');
  assert.deepEqual((await send(course+'/review',decision)).data,reviewed.data);
  state.who='writer';
  const next=await send(course+'/versions',{...draft,title:'修订课',draftOrigin:'human',lesson:'第二版教材讲解',expectedRevision:2,requestId:'draft-2'});
  assert.equal(next.data.version,2);assert.equal(next.data.status,'draft');
  const {history}= (await send(course)).data;
  assert.deepEqual(history.map(e=>[e.version,e.status]),[[1,'draft'],[1,'approved'],[2,'draft']]);
  assert.equal(history[0].lesson,draft.lesson);assert.equal(history[1].actor,'reader');
  const page=(await send('/teacher/workbench?course='+id)).data;
  assert.match(page,/AI 草稿/);assert.match(page,/人工草稿/);assert.match(page,/&lt;script&gt;/);
  assert.doesNotMatch(page,/href="\/study|\/api\/study|<script>未审核/);
  state.teacherId='different-authority';
  assert.equal((await send(course)).status,404);assert.deepEqual((await send(base)).data.courses,[]);
});
test('unset, unverified or transactionally revoked teacher grant cannot modify courses',async t=>{
  const {send,state,trust}=fixture(t,true),path='/teacher/workbench';
  assert.equal((await createOperationsWorkbench({...trust,readTeacherGrant:undefined}).fetch(new Request(origin+path))).status,503);
  state.valid=false;
  assert.equal((await send(path)).status,403);
  state.valid=true;
  assert.equal((await send(base,{...draft,privateStudyNote:'user-note'})).status,400);
  const {id}=(await send(base,draft)).data;
  state.who='reader';state.atomicRevoked=true;
  assert.equal((await send(base+'/'+id+'/review',decision)).status,503);
  assert.equal((await send(base+'/'+id)).data.history.length,1);
});

test('served draft form sends the displayed revision and reuses the receipt ID after a lost response',async t=>{
  const {runInNewContext}=await import('node:vm');
  const {send}=fixture(t);
  const script=(await send('/_dharmagate/operations/teacher.js')).data;
  const form={id:'draft',querySelector:()=>button},button={disabled:false},output={},destinations=[],requests=[];
  let attempt=0;
  const {id}=(await send(base,draft)).data;
  runInNewContext(script,{
    document:{querySelector:()=>({dataset:{course:id,revision:'1'}}),querySelectorAll:()=>[form],getElementById:()=>output},
    FormData:class extends Map{constructor(){super(Object.entries({title:'人工修订',lesson:'核对教材',versionId:'book-1',locator:'p.4',draftOrigin:'human'}));}},
    crypto,location:{assign:url=>destinations.push(url)},
    fetch:async(url,options)=>{
      const body=JSON.parse(options.body);requests.push({url,body});
      const res=await send(url,body);
      if(++attempt===1)throw Error('receipt lost');
      return {ok:res.status===200,json:async()=>res.data};
    }});
  await form.onsubmit({preventDefault(){}});
  assert.match(output.textContent,/回执/);
  await form.onsubmit({preventDefault(){}});
  assert.equal(requests[0].url,base+'/'+id+'/versions');
  assert.deepEqual(requests[0],requests[1]);
  assert.equal(requests[0].body.expectedRevision,1);
  assert.deepEqual(destinations,['/teacher/workbench?course='+id]);
  assert.equal((await send(base+'/'+id)).data.history.length,2);
});
