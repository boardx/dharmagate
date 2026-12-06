import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pilotReport} from './report.mjs';

const cli=fileURLToPath(new URL('./report.mjs',import.meta.url));
const run=async (...args)=>JSON.parse((await promisify(execFile)(process.execPath,[cli,...args])).stdout);
const proof=c=>c.repeat(64);
async function packet(){
  const p=JSON.parse(await readFile(new URL('./synthetic-receipts.json',import.meta.url)));
  p.billing=[{meter:'email',unit:'deliveries',accountScopeSha256:proof('a'),cohortScopeSha256:p.cohortScopeSha256,
    periodStart:p.window.start,periodEnd:p.window.end,invoice:null,usage:{amount:2,receiptSha256:proof('b'),taskReceipts:[
      {taskScopeSha256:proof('c'),deliveryScopeSha256:proof('d'),receiptSha256:proof('e'),status:'delivered',deliveredAt:p.window.start},
      {taskScopeSha256:proof('c'),deliveryScopeSha256:proof('1'),receiptSha256:proof('2'),status:'delivered',deliveredAt:p.window.start},
    ]}}];
  return p;
}

test('existing report checks scoped deliveries and retains aggregate-only and unknown rows',async()=>{
  const p=await packet(),row=p.billing[0],aggregate=()=>pilotReport(p).costs.find(c=>c.meter==='email');
  assert.equal(aggregate().measuredQuantity,2);assert.equal(aggregate().amountMinor,null);
  assert.ok(!JSON.stringify(pilotReport(p)).includes(proof('c')));
  for(const change of [
    e=>{e[0].status='queued';},e=>{e[0].status='accepted';},e=>{e[0].status='bounced';},
    e=>{e[0].deliveredAt=p.window.end;},e=>{e[0].recipient='example.invalid';},
    e=>{e[1].receiptSha256=e[0].receiptSha256;},e=>{e[1].deliveryScopeSha256=e[0].deliveryScopeSha256;},e=>{e.pop();},
  ]){
    const copy=structuredClone(p);change(copy.billing[0].usage.taskReceipts);assert.throws(()=>pilotReport(copy));
  }
  delete row.usage.taskReceipts;assert.equal(aggregate().measuredQuantity,2);
  row.usage=null;assert.equal(aggregate().measuredQuantity,null);
});

test('CLI ledger persists across processes, deduplicates concurrent imports and rolls back conflicting assignments',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-mail-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const db=join(dir,'meter.sqlite'),path=join(dir,'packet.json'),p=await packet(),r=p.billing[0];
  const query=(kind=p.kind,account=r.accountScopeSha256,cohort=r.cohortScopeSha256,task=proof('c'))=>run('--email-task',db,kind,account,cohort,task);
  const load=()=>run('--import-email-usage',db,path);
  await writeFile(path,JSON.stringify(p));
  const [a,b]=await Promise.all([load(),load()]);
  assert.equal(a.imported+b.imported,2);assert.equal(a.alreadyRecorded+b.alreadyRecorded,2);
  assert.equal((await query()).recordedDeliveries,2);
  assert.equal((await query('supplied-pilot-receipts')).recordedDeliveries,null);
  assert.equal((await query(p.kind,proof('f'))).recordedDeliveries,null);
  assert.equal((await query(p.kind,r.accountScopeSha256,proof('f'))).recordedDeliveries,null);
  const [one,two]=r.usage.taskReceipts;
  r.usage.taskReceipts=[{...one,taskScopeSha256:proof('3'),deliveryScopeSha256:proof('4'),receiptSha256:proof('5')},
    {...two,taskScopeSha256:proof('3')}];
  await writeFile(path,JSON.stringify(p));await assert.rejects(load(),/Conflicting email delivery receipt/);
  assert.equal((await query()).recordedDeliveries,2);
  assert.equal((await query(p.kind,r.accountScopeSha256,r.cohortScopeSha256,proof('3'))).recordedDeliveries,null);
  delete r.usage.taskReceipts;await writeFile(path,JSON.stringify(p));
  await assert.rejects(load(),/Email task receipts unavailable/);
});

test('per-task CLI separates adjoining receipt periods without assigning a price or inferring zero',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-task-windows-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const db=join(dir,'meter.sqlite'),path=join(dir,'input'),first=await packet();
  const second=structuredClone(first),row=second.billing[0],start=first.window.start,boundary=first.window.end,end=first.asOf;
  second.window={start:boundary,end};second.consents=[];second.observations=[];
  row.periodStart=boundary;row.periodEnd=end;
  row.usage.taskReceipts=row.usage.taskReceipts.map((event,i)=>({...event,deliveredAt:boundary,
    deliveryScopeSha256:proof(['3','4'][i]),receiptSha256:proof(['5','6'][i])}));
  for(const p of [first,second]){
    await writeFile(path,JSON.stringify(p));await run('--import-email-usage',db,path);
  }
  const query=(...dates)=>run('--email-task',db,first.kind,row.accountScopeSha256,row.cohortScopeSha256,proof('c'),...dates);
  assert.equal((await query()).recordedDeliveries,4);
  assert.equal((await query(start,boundary)).recordedDeliveries,2);
  const next=await query(boundary,end);
  assert.deepEqual(next.window,second.window);assert.equal(next.recordedDeliveries,2);
  assert.equal(Object.hasOwn(next,'amountMinor'),false);
  assert.equal((await query(end,'2026-11-04T00:00:00.000Z')).recordedDeliveries,null);
  await assert.rejects(query(boundary,boundary),/Invalid email attribution period/);
});
