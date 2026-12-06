// node tools/operations/workbench-d1-drill.mjs <local node_modules with miniflare and esbuild>
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {exerciseStewardDecisions} from './steward-d1-decisions.mjs';
const [deps]=process.argv.slice(2);
if(!deps)throw Error('Explicit local dependency directory required');
const {Miniflare}=await import(resolve(deps,'miniflare/dist/src/index.js'));
const {build}=await import(resolve(deps,'esbuild/lib/main.js'));
const dir=await mkdtemp(join(tmpdir(),'dg-workbench-d1-')),worker=join(dir,'worker.mjs');
const origin='https://local.invalid';
const source=`
import {createOperationsWorkbench} from './apps/web/src/operations-workbench/application.mjs';
import {createD1OperationsStore} from './apps/web/src/operations-workbench/store.mjs';
import {createRouter} from './apps/web/src/create-router.mjs';
import {localD1Authority} from './tools/operations/local-d1-authority.mjs';
import {createAdminCsrf} from './apps/web/src/resource-admin-csrf.mjs';
let stewardFormTokens;
export default {async fetch(request,e){
  stewardFormTokens??=createAdminCsrf(crypto.getRandomValues(new Uint8Array(32)));
  const db=e.OPERATIONS,authority=localD1Authority(db,'demo',{courses:true});
  const store=createD1OperationsStore({prepare:sql=>db.prepare(sql),batch:async statements=>{
    // Host injects a concurrent committed change at the last possible point before D1 batch.
    const fault=await db.prepare("SELECT name FROM dev_fault WHERE id=1").first();
    if(fault){
      const sql={
        teacher:"UPDATE dev_teacher_grants SET active=0 WHERE subject='reviewer'",
        role:"DELETE FROM dev_ops_grants WHERE subject='reviewer' AND action='operations.review'",
        evidence:"UPDATE dev_ops_evidence SET current=0",
        session:"UPDATE dev_ops_sessions SET revision='rotated' WHERE subject='reader'",
      }[fault.name];
      await db.batch([db.prepare('DELETE FROM dev_fault WHERE id=1'),db.prepare(sql)]);
    }
    return db.batch(statements);
  }},{mutationGuard:authority.mutationGuard,teacherGrantGuard:authority.teacherGrantGuard});
  const readReceipt=store.receipt.bind(store);
  store.receipt=async(subject,id)=>{
    const previous=await readReceipt(subject,id);
    if(previous && id.startsWith('steward-decision-')){
      const fault=await db.prepare("DELETE FROM dev_fault WHERE name IN ('drop-grant-on-receipt','expire-on-receipt') RETURNING name").first();
      if(fault){
        const sql=fault.name==='expire-on-receipt'?"UPDATE dev_ops_sessions SET expires=0 WHERE subject=?":
          "DELETE FROM dev_ops_grants WHERE subject=? AND action='operations.review'";
        await db.prepare(sql).bind(subject).run();
      }
    }
    return previous;
  };
  const operationsWorkbench=createOperationsWorkbench({enabled:true,origin:${JSON.stringify(origin)},store,...authority,stewardFormTokens:await stewardFormTokens,
    authorize:async(req,context)=>{
      const actor=await authority.authorize(req,context);
      if(context.action==='operations.read'&&actor?.subject==='reader'){
        const fault=await db.prepare("DELETE FROM dev_fault WHERE name='rotate-on-read' RETURNING name").first();
        if(fault)await db.prepare("UPDATE dev_ops_sessions SET revision='after-rotation' WHERE subject='reader'").run();
      }
      return actor;
    }});
  return createRouter({fetch:()=>new Response(null,{status:404})},'',{operationsWorkbench}).fetch(request,e);
}};`;
let mf,outbound=0;
try{
  await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',outfile:worker});
  mf=new Miniflare({modules:true,modulesRoot:dir,scriptPath:worker,host:'127.0.0.1',port:0,compatibilityDate:'2025-11-18',
    d1Databases:['OPERATIONS'],outboundService:()=>{outbound++;return new Response(null,{status:503});}});
  const db=await mf.getD1Database('OPERATIONS');
  const ddl=[
    'CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT)',
    'CREATE TABLE dg_ops_events(task_id TEXT,revision INTEGER,payload TEXT,PRIMARY KEY(task_id,revision))',
    'CREATE TABLE dg_ops_requests(actor TEXT,request_id TEXT,digest TEXT,result TEXT,PRIMARY KEY(actor,request_id))',
    'CREATE TABLE dev_ops_tenant(singleton INTEGER PRIMARY KEY CHECK(singleton=1),tenant TEXT UNIQUE)',
    'CREATE TABLE dev_ops_sessions(token TEXT PRIMARY KEY,subject TEXT,revision TEXT,expires INTEGER,tenant TEXT)',
    'CREATE TABLE dev_ops_grants(subject TEXT,tenant TEXT,action TEXT,scope TEXT,PRIMARY KEY(subject,tenant,action))',
    'CREATE TABLE dev_ops_evidence(id TEXT PRIMARY KEY,tenant TEXT,version TEXT,locator TEXT,work TEXT,hash TEXT,current INTEGER,published INTEGER,UNIQUE(tenant,version,locator))',
    'CREATE TABLE dev_ops_evidence_read(evidence_id TEXT,subject TEXT,PRIMARY KEY(evidence_id,subject))',
    'CREATE TABLE dev_teacher_grants(subject TEXT,tenant TEXT,teacher TEXT,role TEXT,revision TEXT,expires INTEGER,verified INTEGER,active INTEGER,PRIMARY KEY(subject,tenant))',
    'CREATE TABLE dev_fault(id INTEGER PRIMARY KEY,name TEXT)',
  ];
  for(const sql of ddl)await db.prepare(sql).run();
  const q=(sql,...args)=>db.prepare(sql).bind(...args);
  await db.prepare("INSERT INTO dev_ops_tenant VALUES(1,'demo')").run();
  const sessions={};
  for(const who of ['reader','other','reviewer','foreign']){
    const token=randomBytes(16).toString('hex'),tenant=who==='foreign'?'elsewhere':'demo';
    sessions[who]=token;
    await q('INSERT INTO dev_ops_sessions VALUES(?,?,?,?,?)',token,who,'v1',Date.now()+60000,tenant).run();
    const actions=who==='reviewer'?['read','submit','workbench','review']:['read','submit'];
    for(const action of actions)await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)',who,tenant,'operations.'+action,who==='reviewer'?'all':'own').run();
  }
  await q('INSERT INTO dev_ops_evidence VALUES(?,?,?,?,?,?,1,1)','e1','demo','v1','p1','work','1'.repeat(64)).run();
  await q('INSERT INTO dev_ops_evidence_read VALUES(?,?)','e1','reader').run();
  const path='/api/operations/tasks';
  const body=id=>({requestId:id,category:'typo',title:'Synthetic issue',description:'Local development sample',evidence:{versionId:'v1',locator:'p1'}});
  const send=(url,who,body)=>mf.dispatchFetch(origin+url,{method:body?'POST':'GET',headers:{cookie:'dg_ops_dev='+(sessions[who]||''),origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-dg-operations':'1'},body:body&&JSON.stringify(body)});
  const status=async(p,n)=>{const r=await p;const raw=await r.text();assert.equal(r.status,n,raw);return r.headers.get('content-type')?.includes('json')?JSON.parse(raw):raw;};
  assert.match(await status(send('/admin/workbench','anon'),401),/请先登录/);
  assert.match(await status(send('/admin/workbench','reader'),403),/工作台权限/);
  await status(send('/admin/workbench','reviewer'),200);await status(send(path,'foreign'),401);
  const item=await status(send(path,'reader',body('first')),201);
  await status(send(path+'/'+item.id,'other'),404);await status(send(path+'/'+item.id,'reviewer'),200);
  const failNext=name=>q('INSERT INTO dev_fault VALUES(1,?)',name).run();
  await failNext('session');await status(send(path,'reader',body('stale-session')),403);
  await failNext('evidence');await status(send(path,'reader',body('old-evidence')),409);
  const review={requestId:'review-race',expectedRevision:1,status:'triaged',reason:'Synthetic review'};
  await failNext('role');await status(send(path+'/'+item.id+'/review','reviewer',review),403);
  const count=async table=>(await db.prepare('SELECT count(*) AS n FROM '+table).first()).n;
  for(const table of ['dg_ops_tasks','dg_ops_events','dg_ops_requests'])assert.equal(await count(table),1);
  await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)','reviewer','demo','operations.review','all').run();
  await status(send(path+'/'+item.id+'/review','reviewer',review),200);
  assert.equal(await count('dg_ops_events'),2);assert.equal(await count('dg_ops_requests'),2);
  // Separate local identities author and review a course in the served workbench.
  const courseAPI='/api/teacher/courses',teacherPage='/teacher/workbench';
  for(const [who,role,scope,actions] of [
    ['reader','author','own',['read','author']],['reviewer','reviewer','all',['read','review']],['other','author','own',['read','author']]
  ]){
    await q('INSERT INTO dev_teacher_grants VALUES(?,?,?,?,?,?,?,1)',who,'demo','mentor',role,'v1',Date.now()+60000,who==='other'?0:1).run();
    for(const action of actions)await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)',who,'demo','teacher.'+action,scope).run();
  }
  await q("UPDATE dev_ops_evidence SET current=1").run();
  await q("INSERT INTO dev_ops_evidence_read VALUES('e1','reviewer')").run();
  await status(send(teacherPage,'other'),403);
  const lesson={requestId:'teacher-write',expectedRevision:0,draftOrigin:'ai',title:'课程示例',lesson:'核对本地教材示例',evidence:{versionId:'v1',locator:'p1'}};
  // A writer cannot make an unreadable private reference into course evidence.
  await q('INSERT INTO dev_ops_evidence VALUES(?,?,?,?,?,?,1,1)','private','demo','journal','p1','private-study','2'.repeat(64)).run();
  await status(send(courseAPI,'reader',{...lesson,requestId:'private-reference',evidence:{versionId:'journal',locator:'p1'}}),409);
  const created=await status(send(courseAPI,'reader',lesson),201);
  const course=courseAPI+'/'+created.id,view=teacherPage+'?course='+created.id;
  const draftView=await status(send(view,'reviewer'),200);
  assert.match(draftView,/AI 草稿/);assert.match(draftView,/待审稿/);
  assert.doesNotMatch(draftView,/href="[^"]*(?:diary|private|journal)|\/api\/study/);
  await status(send(course+'/review','reader',{requestId:'self-review',expectedRevision:1,decision:'approved',reason:'核对示例'}),403);
  const approve={requestId:'teacher-review',expectedRevision:1,decision:'approved',reason:'已逐段校对'};
  await failNext('teacher');await status(send(course+'/review','reviewer',approve),403);
  assert.equal((await status(send(course,'reader'),200)).history.length,1);
  await q("UPDATE dev_teacher_grants SET revision='v2',active=1 WHERE subject='reviewer'").run();
  await status(send(course+'/review','reviewer',approve),200);
  assert.match(await status(send(view,'reader'),200),/人工审核通过/);
  const revised=await status(send(course+'/versions','reader',{...lesson,requestId:'teacher-revise',expectedRevision:2,draftOrigin:'human',lesson:'修订后的本地讲义'}),200);
  assert.equal(revised.version,2);
  const history=(await status(send(course,'reviewer'),200)).history;
  assert.deepEqual(history.map(e=>[e.version,e.status]),[[1,'draft'],[1,'approved'],[2,'draft']]);
  assert.equal(history[0].lesson,lesson.lesson);assert.equal(history[2].draftOrigin,'human');
  assert.equal((await status(send(path,'reviewer'),200)).items.some(row=>row.id===created.id),false);
  console.log(JSON.stringify({teacherCourse:{versions:2,history:history.map(e=>e.status),unverified:403,selfReview:403,revokedBeforeBatch:403},outbound}));
  console.log(JSON.stringify({steward:await exerciseStewardDecisions({db,q,send,status,mf,origin,sessions,failNext})}));
  assert.equal(outbound,0);
  console.log(JSON.stringify({host:'local workerd / D1',normalTaskCreated:true,independentReview:true,
    denials:{anonymous:401,foreignTenant:401,nonAdmin:403,otherOwner:404,sessionChangedBeforeBatch:403,evidenceWithdrawnBeforeBatch:409,reviewRoleRemovedBeforeBatch:403},
    failedMutationsLeftRows:0,successfulEvents:2,outbound}));
}finally{await mf?.dispose();await rm(dir,{recursive:true,force:true});}
