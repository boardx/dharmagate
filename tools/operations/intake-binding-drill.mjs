// Exercise the normal Worker form through a private service binding, no remote fetch.
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {originalIntakePin} from '../canon/first-batch-intake.mjs';
const [deps,originalDirectory]=process.argv.slice(2);if(!deps)throw Error('Expected local dependency directory');
const {Miniflare}=await import(resolve(deps,'miniflare/dist/src/index.js'));
const {build}=await import(resolve(deps,'esbuild/lib/main.js'));
const dir=await mkdtemp(join(tmpdir(),'dg-intake-binding-')),db=join(dir,'queue.db'),worker=join(dir,'worker.mjs');
const origin='https://local.invalid',path='/admin/workbench/intake',unit='T08n0251';
const users=['staff','viewer','member'];
const tokens=Object.fromEntries(users.map(id=>[id,randomBytes(16).toString('hex')]));
const stamp=id=>createHash('sha256').update(JSON.stringify([origin,'intake',id,'r1-'+id])).digest('hex');
function py(script,args,input=''){
  return new Promise((resolve,reject)=>{
    const p=spawn('python3',['tools/canon/'+script,db,...args],{stdio:['pipe','pipe','pipe']});let out='',err='';
    p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);p.on('error',reject);
    p.on('close',code=>code?reject(Error(err)):resolve(out));p.stdin.end(input);
  });
}
const fixture=(...args)=>py('intake_workbench_fixture.py',args);
let outbound=0,mf;
try{
  await fixture('setup',...['staff','viewer'].map(id=>[id,stamp(id),id==='staff'?1:0].join(',')));
  const source=`
import {createOperationsWorkbench} from './apps/web/src/operations-workbench/application.mjs';
import {createD1OperationsStore} from './apps/web/src/operations-workbench/store.mjs';
import {createRouter} from './apps/web/src/create-router.mjs';
import {localD1Authority} from './tools/operations/local-d1-authority.mjs';
export default {fetch(request,e){
 const authority=localD1Authority(e.DB,'demo'),store=createD1OperationsStore(e.DB,{mutationGuard:authority.mutationGuard});
 const app=createOperationsWorkbench({enabled:true,adminHome:true,origin:${JSON.stringify(origin)},store,...authority,intakeBinding:e.INTAKE});
 return createRouter({fetch:()=>new Response(null,{status:404})},'',{operationsWorkbench:app}).fetch(request,e);
}};`;
  await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,platform:'browser',format:'esm',outfile:worker});
  mf=new Miniflare({modules:true,host:'127.0.0.1',port:0,modulesRoot:dir,scriptPath:worker,compatibilityDate:'2025-11-18',d1Databases:['DB'],
    outboundService:()=>{outbound++;return new Response(null,{status:503});},serviceBindings:{INTAKE:async r=>{
      assert.equal(r.url,'https://intake.internal/operations');assert.equal(r.headers.get('cookie'),null);
      const body=await r.text();for(const token of Object.values(tokens))assert.ok(!body.includes(token));
      const reply=JSON.parse(await py('intake_workbench.py',[],body));
      return Response.json(reply.body,{status:reply.status});
    }}});
  const d1=await mf.getD1Database('DB'),q=(sql,...args)=>d1.prepare(sql).bind(...args).run();
  for(const ddl of [
    'CREATE TABLE dev_ops_tenant(singleton INTEGER PRIMARY KEY,tenant TEXT)',
    'CREATE TABLE dev_ops_sessions(token TEXT PRIMARY KEY,subject TEXT,tenant TEXT,revision TEXT,expires INTEGER)',
    'CREATE TABLE dev_ops_grants(subject TEXT,tenant TEXT,action TEXT,scope TEXT,PRIMARY KEY(subject,tenant,action))',
    'CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,updated_at INTEGER,payload TEXT)',
  ])await d1.prepare(ddl).run();
  await q('INSERT INTO dev_ops_tenant VALUES(1,?)','demo');
  for(const id of users){
    await q('INSERT INTO dev_ops_sessions VALUES(?,?,?,?,?)',tokens[id],id,'demo','r1-'+id,Date.now()+600000);
    for(const action of id==='member'?[]:id==='viewer'?['intake.read']:['intake.manage','intake.read','operations.workbench'])
      await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)',id,'demo',action,'all');
  }
  const get=(user,route=path)=>mf.dispatchFetch(origin+route,{headers:{cookie:'dg_ops_dev='+tokens[user]}});
  const post=(user,session,action,revision,target=unit)=>mf.dispatchFetch(origin+path,{method:'POST',redirect:'manual',
    headers:{cookie:'dg_ops_dev='+tokens[user],origin,'sec-fetch-site':'same-origin','content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({session,action,revision:String(revision),unit:target}).toString()});
  const check=async(p,status)=>{const r=await p,body=await r.text();assert.equal(r.status,status,body);return body;};
  const adminHome=await check(get('staff','/admin'),200);
  assert.match(adminHome,/href="\/admin\/workbench\/intake"/);
  assert.doesNotMatch(adminHome,/href="\/admin\/feedback"|private-queue-url/);
  await check(get('viewer','/admin'),403);
  assert.match(await check(get('staff','/admin/workbench'),200),/href="\/admin\/workbench\/intake"/);
  const first=await check(get('staff'),200);assert.match(first,/重放/);assert.match(first,/本版本重试次数已用完/);
  assert.doesNotMatch(first,/T08n0252|T08n0254|private-queue-url/);
  const timeoutCard=first.match(/<article><h2>T08n0255<\/h2>[\s\S]*?<\/article>/)?.[0];
  assert.ok(timeoutCard?.includes('来源超时')&&timeoutCard.includes('重试时间'));
  const micros=Number(timeoutCard.match(/本修订：1 次处理；已知返回 0 B；返回字节未知 1 次；校验输入 0 B；已测处理耗时 (\d+) 微秒/)?.[1]);
  assert.ok(micros>=10000);
  const reread=await check(get('staff'),200);
  assert.ok(reread.match(/<article><h2>T08n0255<\/h2>[\s\S]*?<\/article>/)[0].includes('已测处理耗时 '+micros+' 微秒'));
  assert.match(first,/等待重试 · 修订 1 · 已尝试 1 次/);
  assert.match(first,/最早重试时间：<time datetime="/);
  assert.match(first,/未找到 1 项，记录不完整 0 项/);
  assert.doesNotMatch(await check(get('viewer'),200),/<form/);await check(get('member'),403);
  await check(post('viewer',stamp('viewer'),'replay',1),403);await check(post('staff',stamp('viewer'),'replay',1),400);
  await check(post('staff',stamp('staff'),'replay',1,'T08n0252'),403);
  await check(post('staff',stamp('staff'),'replay',1),303);await check(post('staff',stamp('staff'),'replay',1),303);
  assert.match(await check(get('staff'),200),/待处理 · 修订 2/);
  await fixture('run');const verified=await check(get('staff'),200);
  assert.match(verified,/已校验 · 修订 2/);assert.match(verified,/当前保留 7 B/);assert.match(verified,/任务累计：2 次处理；已知返回 7 B/);
  const readback=(unit,revision)=>path+'?'+new URLSearchParams({unit,revision});
  const syntheticPage=await check(get('viewer',readback(unit,2)),200);
  assert.match(syntheticPage,/本修订无写入回执/);
  assert.ok(syntheticPage.includes(createHash('sha256').update('fixture').digest('hex')));
  await check(get('member',readback(unit,2)),403);
  await check(get('viewer',readback('T08n0252',1)),403);
  await fixture('corrupt');
  const corrupt=await check(get('staff',readback(unit,2)),200);
  assert.match(corrupt,/与采集指纹不一致/);
  assert.doesNotMatch(corrupt,/<code>/);
  await check(post('staff',stamp('staff'),'withdraw',1),409);
  await check(post('staff',stamp('staff'),'withdraw',2),303);await check(post('staff',stamp('staff'),'withdraw',2),303);
  // The original successful replay's redirect was lost until after a withdrawal.
  await check(post('staff',stamp('staff'),'replay',1),303);
  await check(post('staff',stamp('staff'),'withdraw',3),409);
  assert.match(await check(get('staff'),200),/本地采集副本已撤回/);await fixture('check');
  await check(get('staff',readback(unit,2)),409);
  let licensedReceipt;
  if(originalDirectory){
    const dir=resolve(originalDirectory);
    const pin=await originalIntakePin('T01n0008',dir,'noncommercial-intact-original');
    await py('intake_workbench_fixture.py',['licensed',dir],JSON.stringify(pin));
    const list=await check(get('viewer'),200);
    assert.ok(list.includes('unit='+pin.unit+'&amp;revision=1'));
    const card=list.split('<h2>'+pin.unit+'</h2>')[1].split('</article>')[0];
    assert.ok(card.includes('当前保留 '+pin.bytes+' B')&&card.includes('校验输入 '+pin.bytes+' B'));
    const processingMicros=Number(card.match(/已测处理耗时 (\d+) 微秒/)?.[1]);
    assert.ok(Number.isSafeInteger(processingMicros)&&processingMicros>=0);
    const receipt=await check(get('viewer',readback(pin.unit,1)),200);
    assert.match(receipt,/原件与写入回执一致/);
    assert.ok(receipt.includes(pin.sha256)&&receipt.includes(pin.bytes+' 字节'));
    assert.ok(!receipt.includes(pin.sourceURL)&&!receipt.includes('<TEI'));
    await check(post('staff',stamp('staff'),'withdraw',1,pin.unit),303);
    await check(get('viewer',readback(pin.unit,1)),409);
    licensedReceipt={unit:pin.unit,sha256:pin.sha256,bytes:pin.bytes,processingMicros,postWithdrawal:409};
  }
  await fixture('revoke');assert.doesNotMatch(await check(get('staff','/admin'),200),/href="\/admin\/workbench\/intake"/);await check(get('staff'),403);await check(post('staff',stamp('staff'),'withdraw',3),403);
  assert.equal(outbound,0);
  console.log(JSON.stringify({normalWorkbench:true,unifiedAdminIntake:true,privateReadback:true,sameLengthCorruptionDetected:true,licensedReceipt,revokedModuleHidden:true,host:'local workerd D1 / private service / SQLite',sourceRequests:0,localSocketTimeoutMicros:micros,usageReread:true,outbound,
    states:['transient failure','pending','verified','withdrawn'],revisions:[1,2,3],duplicateCommandsAddedEvents:0,delayedReplayPreservedWithdrawal:true,backoffTimeAndAttemptsVisible:true,missingScopedRecordsReported:true,
    denied:['member','read-only operator','changed account form','unlisted unit','stale revision','revoked queue grant']}));
}finally{await mf?.dispose();await rm(dir,{recursive:true,force:true});}
