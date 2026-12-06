import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAnswerBudget} from '../src/evidence-search/answer-budget.mjs';
import {createEvidenceSearchHandler} from '../src/evidence-search/http.mjs';
import {fixture} from './evidence-search-synthetic-fixture.mjs';

test('real HTTP answer charges measured bytes, protects previous results and isolates persistent task receipts',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'dg-budget-')),file=join(dir,'meter.db');
  const db=new DatabaseSync(file),peer=new DatabaseSync(file);t.after(()=>{db.close();peer.close();rmSync(dir,{recursive:true,force:true});});
  const config={tenantId:'synthetic-site',maxCalls:3,maxConcurrent:1};
  const budget=createAnswerBudget({db,...config}),other=createAnswerBudget({db:peer,...config});
  const f=await fixture({budget}),http=createEvidenceSearchHandler({service:f.service,enabled:true});
  const origin='https://dharmagate.us',send=(path,body)=>http.fetch(new Request(origin+'/api/evidence-search/'+path,{method:'POST',
    headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify(body)}));
  const body={question:'每天阅读',taskId:'usage-test-1'};
  const answer=await(await send('answer',body)).json();assert.ok(answer.ok);assert.equal(answer.taskId,body.taskId);
  const u=(await(await send('usage',{taskId:body.taskId})).json()).usage;
  assert.equal(u.providerCalls,1);assert.equal(u.attempts[0].status,'succeeded');assert.ok(u.knownInputBytes>0&&u.knownOutputBytes>0);
  assert.equal(u.billedTokens,null);assert.equal(u.emailDeliveries,null);assert.deepEqual(other.usage(f.state.actor,body.taskId),u);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM dg_model_attempts').all()),/每天阅读|synthetic-reader|这是一条/);
  other.setCallLimit(0);
  const cached=await(await send('answer',body)).json();assert.equal(cached.cacheHit,true);assert.equal(f.state.modelCalls,1);
  const denied=await send('answer',{question:'每天阅读。',taskId:'second'});assert.equal(denied.status,429);assert.ok(denied.headers.get('retry-after'));
  assert.deepEqual((await(await send('usage',{taskId:body.taskId})).json()).usage,u);
  assert.ok((await(await send('search',{query:'每天阅读'})).json()).items.length>0);
  f.state.actor='synthetic-reader-b';assert.equal((await send('usage',{taskId:body.taskId})).status,404);
});

test('explicit IDs for cached HTTP answers keep their own zero-call receipts and reject changed inputs',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const budget=createAnswerBudget({db,tenantId:'cache-test',maxCalls:9});
  const f=await fixture({budget}),http=createEvidenceSearchHandler({service:f.service,enabled:true});
  const origin='https://dharmagate.us';
  async function post(path,data){
    const response=await http.fetch(new Request(origin+'/api/evidence-search/'+path,{method:'POST',
      headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify(data)}));
    return response.json();
  }
  const first=await post('answer',{question:'每天阅读',taskId:'one'});
  assert.equal(first.taskId,'one');
  assert.ok((await post('answer',{question:'每天阅读。',taskId:'other-input'})).ok);
  budget.setCallLimit(0);
  const aliases=await Promise.all([1,2].map(()=>post('answer',{question:'每天阅读',taskId:'two'})));
  assert.ok(aliases.every(x=>x.ok&&x.taskId==='two'&&x.cacheHit));
  assert.equal(f.state.modelCalls,2);
  const usage=(await post('usage',{taskId:'two'})).usage;
  assert.equal(usage.attempts.length,1);
  assert.equal(usage.attempts[0].status,'cached');
  assert.equal(usage.providerCalls,0);
  assert.equal(usage.knownInputBytes,0);
  assert.equal(usage.knownOutputBytes,0);
  assert.equal((await post('usage',{taskId:'one'})).usage.providerCalls,1);
  assert.equal((await post('answer',{question:'每天阅读。',taskId:'two'})).error,'TASK_INPUT_CHANGED');
  assert.deepEqual((await post('usage',{taskId:'two'})).usage,usage);
  f.state.actor='synthetic-reader-b';
  assert.equal((await post('usage',{taskId:'two'})).error,'TASK_NOT_FOUND');
});

test('manual model retries back off, terminal faults keep measured attempts without automatic loops',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=100000,count=0;
  const budget=createAnswerBudget({db,tenantId:'fixture',maxCalls:10,maxAttempts:2,clock:()=>now});
  const f=await fixture({budget,modelProvider:{version:'local-fixture',generate(){count++;throw Error('sensitive provider detail');}}});
  const body={request:f.request,question:'每天阅读',taskId:'retry-1'};
  let result=await f.service.answer(body);assert.equal(result.error,'MODEL_UNAVAILABLE');assert.equal(result.retryable,true);assert.equal(count,1);
  result=await f.service.answer(body);assert.equal(result.error,'TASK_BACKOFF');assert.equal(result.retryAfter,1);assert.equal(count,1);
  budget.setCallLimit(0);
  assert.equal((await f.service.answer({...body,taskId:'not-admitted'})).error,'BUDGET_DENIED');
  now+=1000;result=await f.service.answer(body);assert.equal(result.error,'MODEL_UNAVAILABLE');assert.equal(count,2);
  assert.equal(result.retryExhausted,true);assert.equal(result.retryAfter,undefined);
  result=await f.service.answer(body);assert.equal(result.error,'RETRY_LIMIT');assert.equal(count,2);
  const u=budget.usage(f.state.actor,'retry-1');assert.equal(u.providerCalls,2);assert.deepEqual(u.attempts.map(x=>x.status),['failed','failed']);
  assert.deepEqual(u.attempts.map(x=>x.outputBytes),[null,null]);assert.deepEqual(u.alerts.map(x=>x.code),['MODEL_UNAVAILABLE','MODEL_UNAVAILABLE']);
});

test('ignored abort keeps active provider capacity occupied across connections until actual settlement',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'dg-stuck-')),file=join(dir,'meter.db');
  const db=new DatabaseSync(file),peer=new DatabaseSync(file);t.after(()=>{db.close();peer.close();rmSync(dir,{recursive:true,force:true});});
  const config={tenantId:'fixture',maxCalls:10,maxConcurrent:1},budget=createAnswerBudget({db,...config}),other=createAnswerBudget({db:peer,...config});
  const started=Promise.withResolvers(), pending=Promise.withResolvers();
  const f=await fixture({budget,maxConcurrent:1,providerTimeoutMs:30,modelProvider:{version:'stuck',generate(){
    started.resolve();
    return pending.promise;
  }}});
  t.mock.timers.enable({apis:['setTimeout']});
  const body={request:f.request,question:'每天阅读',taskId:'timeout'};
  const answer=f.service.answer(body);
  await started.promise;
  t.mock.timers.tick(30);
  const result=await answer;assert.equal(result.error,'PROVIDER_TIMEOUT');assert(result.retryable);
  const another={principalId:f.state.actor,operation:'evidence-answer',inputFingerprint:'b'.repeat(64),taskId:'different'};
  assert.equal(other.reserve(another).reason,'CONCURRENT_LIMIT');
  assert.equal((await f.service.answer({...body,taskId:'new-task'})).error,'CONCURRENT_LIMIT');
  pending.resolve({});await new Promise(r=>setImmediate(r));
  const reserved=other.reserve(another);assert.equal(reserved.allowed,true);reserved.release();
  assert.equal(budget.usage(f.state.actor,'timeout').providerCalls,1);
});

test('late callbacks cannot replace a settled receipt or release an in-flight provider slot',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=100000;
  const budget=createAnswerBudget({db,tenantId:'dev',maxCalls:6,maxConcurrent:1,clock:()=>now});
  const task={principalId:'local',operation:'evidence-answer',taskId:'guarded',inputFingerprint:'f'.repeat(64)};
  const first=budget.reserve(task);
  first.start(11);
  first.release();
  assert.equal(budget.usage('local','guarded').attempts[0].status,'running');
  first.commit({outcome:'provider-attempt-failed',outputBytes:3,providerSettled:false,failureCode:'PROVIDER_TIMEOUT'});
  const failed=budget.usage('local','guarded');
  now+=2000;
  first.commit({outcome:'provider-attempt-succeeded',outputBytes:999});
  first.release();
  assert.deepEqual(budget.usage('local','guarded'),failed);
  assert.equal(budget.reserve({...task,taskId:'other'}).reason,'CONCURRENT_LIMIT');
  first.providerSettled();
  const second=budget.reserve(task);
  assert.equal(second.allowed,true);
  second.start(12);
  second.commit({outcome:'provider-attempt-succeeded',outputBytes:15});
  const final=budget.usage('local','guarded');
  second.release();
  second.commit({outcome:'provider-attempt-failed',failureCode:'MODEL_UNAVAILABLE'});
  assert.deepEqual(budget.usage('local','guarded'),final);
  assert.deepEqual(final.attempts.map(row=>row.status),['failed','succeeded']);
  assert.equal(final.providerCalls,2);
  assert.equal(final.knownOutputBytes,18);
  assert.equal(budget.reserve(task).reason,'TASK_ALREADY_COMPLETED');
});

test('an expired undispatched reservation cannot overwrite a later attempt',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=0;
  const budget=createAnswerBudget({db,tenantId:'dev',maxCalls:3,clock:()=>now});
  const task={principalId:'local',operation:'evidence-answer',taskId:'expired',inputFingerprint:'a'.repeat(64)};
  const old=budget.reserve(task);
  now=61000;
  const live=budget.reserve(task);
  assert.equal(live.allowed,true);
  assert.throws(()=>old.start(3),/RESERVATION_EXPIRED/);
  const before=budget.usage('local','expired');
  old.commit({outcome:'provider-attempt-succeeded',outputBytes:99});
  old.release();
  assert.deepEqual(budget.usage('local','expired'),before);
  live.start(5);
  live.commit({outcome:'provider-attempt-succeeded',outputBytes:7});
  assert.deepEqual(budget.usage('local','expired').attempts.map(a=>a.status),['released','succeeded']);
});

test('a final undispatched release or expiry returns unused new-task capacity',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let now=100;
  const budget=createAnswerBudget({db,tenantId:'unused',maxCalls:1,maxAttempts:1,clock:()=>now});
  const input={principalId:'local',operation:'evidence-answer',inputFingerprint:'a'.repeat(64)};
  const first=budget.reserve({...input,taskId:'first'});
  first.release();
  assert.equal(budget.reserve({...input,taskId:'first'}).reason,'RETRY_LIMIT');
  const expires=budget.reserve({...input,taskId:'second'});
  assert.ok(expires.allowed);
  now+=61000;
  const final=budget.reserve({...input,taskId:'third'});
  assert.ok(final.allowed);
  assert.throws(()=>expires.start(5),/RESERVATION_EXPIRED/);
  final.start(5);final.commit({outcome:'provider-attempt-succeeded',outputBytes:6});
  assert.equal(budget.reserve({...input,taskId:'fourth'}).reason,'BUDGET_DENIED');
  assert.deepEqual(['first','second','third'].map(id=>budget.usage('local',id).providerCalls),[0,0,1]);
});

test('rejected citation output is metered before a bounded retry succeeds',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  let now=100000;
  const drafts=[];
  const budget=createAnswerBudget({db,tenantId:'citation-retry',maxCalls:2,maxAttempts:2,clock:()=>now});
  const f=await fixture({budget,modelProvider:{version:'fixture',processingLocation:'local',generate({evidence}){
    const draft={claims:[{text:'开发样本',evidence:[{id:evidence[0].id,quote:drafts.length?evidence[0].text:'缺少原文依据的样本'}]}]};
    drafts.push(draft);return draft;
  }}});
  const app=createEvidenceSearchHandler({service:f.service,enabled:true}),origin='https://dharmagate.us',taskId='bad-citation';
  const post=async(path,body)=>(await app.fetch(new Request(origin+'/api/evidence-search/'+path,{method:'POST',
    headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify(body)}))).json();
  const input={taskId,question:'每天阅读'};
  assert.equal((await post('answer',input)).error,'MODEL_CITATION_INVALID');
  const first=(await post('usage',{taskId})).usage;
  assert.equal(first.attempts[0].outputBytes,Buffer.byteLength(JSON.stringify(drafts[0])));
  assert.equal(first.alerts[0].code,'MODEL_CITATION_INVALID');
  assert.equal((await post('answer',input)).error,'TASK_BACKOFF');
  budget.setCallLimit(0);now+=1000;
  assert.equal((await post('answer',input)).ok,true);
  const final=(await post('usage',{taskId})).usage;
  assert.deepEqual(final.attempts.map(a=>a.status),['failed','succeeded']);
  assert.equal(final.providerCalls,2);
  assert.equal(final.knownOutputBytes,drafts.reduce((n,d)=>n+Buffer.byteLength(JSON.stringify(d)),0));
  assert.equal(final.billedTokens,null);
  assert.doesNotMatch(JSON.stringify(final),/缺少原文依据的样本/);
});
