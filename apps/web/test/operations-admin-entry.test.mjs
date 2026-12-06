import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouter} from '../src/create-router.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {startStewardPreview} from '../../../tools/cloud-practice/steward-preview.mjs';

test('the opted-in admin entry lists reachable modules for the current account and recovers from role loss',async()=>{
  const dev=await startStewardPreview({fixtureAccounts:true});
  try{
    const get=(path,cookie='')=>fetch(dev.origin+path,{headers:{cookie}});
    const login=async role=>(await fetch(dev.origin+'/zh/login?as='+role,{method:'POST',headers:{origin:dev.origin,'sec-fetch-site':'same-origin'}})).headers.get('set-cookie').split(';')[0];
    const guest=await get('/admin');assert.equal(guest.status,401);assert.match(await guest.text(),/href="\/zh\/login"/);
    const member=await login('primary');
    const forbidden=await get('/admin',member);assert.equal(forbidden.status,403);
    assert.match(await forbidden.text(),/切换登录账户/);
    const staff=await login('reviewer');
    const home=await get('/admin',staff),html=await home.text();assert.equal(home.status,200);
    assert.match(html,/<h1>运营后台<\/h1>/);assert.match(html,/id="submit-task"/);
    const links=[...html.match(/<nav aria-label="运营模块">(.+?)<\/nav>/s)[1].matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(links,['/admin/stewards','/institutions/submit','/admin/waymarks']);
    for(const path of links)assert.equal((await get(path,staff)).status,200);
    assert.equal((await get('/api/operations/tasks',staff)).status,200);
    assert.doesNotMatch(html,/采集队列|课程审稿工作台|来源权利与清退/);
    dev.setReviewAccess('local-reviewer',false);
    assert.equal((await get('/admin',staff)).status,403);
    dev.expireSession(staff.split('=')[1]);
    assert.equal((await get('/admin',staff)).status,401);
  }finally{await dev.close();}
});

test('the shared router preserves the legacy admin unless selected and exposes a recovery path after an outage',async()=>{
  const req=(headers={})=>new Request('https://dharmagate.us/admin',{headers});
  const legacy={fetch:()=>new Response('legacy')};
  const config={enabled:true,allowSyntheticStore:true,store:createMemoryOperationsStore(),readEvidence:()=>null,
    authorize:()=>{throw Error('synthetic service unavailable');}};
  const router=adminHome=>createRouter(legacy,'',{operationsWorkbench:createOperationsWorkbench({...config,adminHome})});
  assert.equal(await (await router(false).fetch(req())).text(),'legacy');
  assert.equal(await (await router(true).fetch(req({rsc:'1'}))).text(),'legacy');
  const failure=await router(true).fetch(req());assert.equal(failure.status,503);
  const html=await failure.text();assert.match(html,/href="\/admin">重试/);assert.doesNotMatch(html,/synthetic service unavailable/);
});

test('a slow intake binding is cancelled and leaves the other admin modules usable',async()=>{
  let cancelled=false;
  const wb=createOperationsWorkbench({enabled:true,adminHome:true,allowSyntheticStore:true,
    store:createMemoryOperationsStore(),readEvidence:()=>null,
    authorize:()=>({allowed:true,subject:'staff',sessionRevision:'session',scope:'all',expiresAt:Date.now()+60000}),
    intakeBinding:{fetch:req=>new Promise((_,reject)=>req.signal.addEventListener('abort',()=>{
      cancelled=true;reject(new Error('cancelled'));
    },{once:true}))}});
  const home=await wb.fetch(new Request('https://dharmagate.us/admin'));
  assert.equal(home.status,200);assert.equal(cancelled,true);
  const body=await home.text();assert.match(body,/href="\/admin\/rights"/);assert.doesNotMatch(body,/href="\/admin\/workbench\/intake"/);
});

test('reissued admin sessions require a fresh form, expired and downgraded grants cannot reuse the open workspace',async()=>{
  const dev=await startStewardPreview({fixtureAccounts:true});
  try{
    const path=dev.origin+'/admin';
    const status=(cookie='',method='GET')=>fetch(path,{method,headers:{cookie}});
    const login=async alias=>(await fetch(dev.origin+'/en/login?as='+alias,{method:'POST',
      headers:{origin:dev.origin,'sec-fetch-site':'same-origin'}})).headers.getSetCookie()[0].split(';')[0];
    const first=await login('reviewer'),page=await status(first),mark=page.headers.get('x-dg-workbench-session');
    assert.match(mark,/^[a-f0-9]{64}$/);assert.ok((await page.text()).includes('data-workbench-session="'+mark+'"'));
    assert.equal((await status(first,'HEAD')).headers.get('x-dg-workbench-session'),mark);
    const second=await login('reviewer'),renewed=(await status(second,'HEAD')).headers.get('x-dg-workbench-session');
    assert.notEqual(renewed,mark);
    const post=(cookie,pin)=>fetch(dev.origin+'/api/operations/tasks',{method:'POST',headers:{cookie,origin:dev.origin,
      'sec-fetch-site':'same-origin','x-dg-operations':'1','content-type':'application/json','x-dg-workbench-session':pin},body:'{}'});
    assert.equal((await post(second,mark)).status,403);
    assert.equal((await post(second,renewed)).status,400); // Admitted to ordinary form validation.
    dev.setReviewAccess('local-reviewer',false);
    assert.equal((await status(second,'HEAD')).status,403);
    assert.equal((await post(second,renewed)).status,403);
    dev.expireSession(second.split('=')[1]);
    const expired=await status(second);assert.equal(expired.status,401);
    const body=await expired.text();assert.match(body,/href="\/zh\/login" target="_blank"/);assert.match(body,/href="\/admin">重新读取此页/);
    assert.equal(expired.headers.get('x-dg-workbench-session'),null);
  }finally{await dev.close();}
});

test('the main router discovers the retained feedback reviewer through its own authorized queue',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const {readFile}=await import('node:fs/promises');
  const {createFeedbackStore}=await import('../src/feedback-store.mjs');
  const {createFeedbackWorker}=await import('../src/feedback-worker.mjs');
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  await db.exec(await readFile(new URL('../migrations/0001-feedback.sql',import.meta.url),'utf8'));
  const prepare=(q,args=[])=>({bind:(...v)=>prepare(q,v),run:()=>({meta:db.prepare(q).run(...args)}),
    first:()=>db.prepare(q).get(...args),all:()=>({results:db.prepare(q).all(...args)})});
  let canReview=true;
  const actor=r=>['staff','member'].includes(r.headers.get('cookie'))?r.headers.get('cookie'):null;
  const legacy={fetch:()=>new Response('retained')};
  const worker=createFeedbackWorker(legacy,{store:createFeedbackStore({prepare}),
    github:{publish(){assert.fail('An offline rejection must not publish');}},
    resolveAdmin:r=>canReview&&actor(r)==='staff'?{id:'staff'}:null});
  const ops=createOperationsWorkbench({enabled:true,adminHome:true,allowSyntheticStore:true,store:createMemoryOperationsStore(),readEvidence:()=>null,
    authorize:r=>actor(r)?{allowed:true,subject:actor(r),sessionRevision:'session',expiresAt:Date.now()+60000,scope:actor(r)==='staff'?'all':'own'}:null});
  const router=createRouter(legacy,'',{operationsWorkbench:ops,feedbackWorkbench:worker});
  const req=(path,cookie,method='GET',body)=>new Request('https://dharmagate.us'+path,{method,headers:{cookie:cookie||'',origin:'https://dharmagate.us','sec-fetch-site':'same-origin','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const id='00000000-0000-4000-8000-000000000001';
  await createFeedbackStore({prepare}).insert({id,title:'synthetic',description:'private review fixture',category:'content',page_path:'/zh',created_at:new Date().toISOString()});
  assert.equal((await router.fetch(req('/admin'))).status,401);
  const ordinary=await router.fetch(req('/admin','member'));assert.equal(ordinary.status,403);assert.doesNotMatch(await ordinary.text(),/feedback|private review fixture/);
  assert.equal((await router.fetch(req('/api/feedback','member'))).status,403);
  for(const compound of [router,createRouter(worker,'',{operationsWorkbench:ops})]){
    const home=await compound.fetch(req('/admin','staff'));assert.equal(home.status,200);assert.match(await home.text(),/href="\/admin\/feedback">用户反馈审核/);
  }
  const page=await router.fetch(req('/admin/feedback','staff'));assert.equal(page.status,200);assert.match(await page.text(),/href="\/admin">返回运营后台/);
  const head=await router.fetch(req('/admin/feedback','staff','HEAD'));assert.equal(head.status,200);assert.equal(await head.text(),'');
  const queued=await router.fetch(req('/api/feedback?status=pending','staff'));
  assert.deepEqual((await queued.json()).items.map(x=>x.id),[id]);
  assert.equal((await router.fetch(req('/api/feedback/'+id+'/reject','staff','POST',{note:'fixture'}))).status,200);
  assert.equal(db.prepare('SELECT status FROM feedback WHERE id=?').get(id).status,'rejected');
  canReview=false;
  assert.doesNotMatch(await (await router.fetch(req('/admin','staff'))).text(),/href="\/admin\/feedback"/);
  assert.equal((await router.fetch(req('/admin/feedback','staff'))).status,403);
  canReview=true;db.exec('DROP TABLE feedback');
  assert.doesNotMatch(await (await router.fetch(req('/admin','staff'))).text(),/href="\/admin\/feedback"/);
  assert.equal((await router.fetch(req('/admin/feedback','staff'))).status,503);
});
