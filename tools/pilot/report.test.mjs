import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pilotReport,reviewCostChange} from './report.mjs';
const sample=()=>JSON.parse(readFileSync(new URL('./synthetic-receipts.json',import.meta.url)));
test('consent withdrawal, missing jobs, skips, and comprehension remain separate',()=>{
  const p=sample(),r=pilotReport(p),m=r.tasks['read-citation'];
  assert.equal(r.kind,'synthetic-development');assert.equal(r.consentingParticipants,3);
  assert.deepEqual([m.assigned,m.observed,m.attempted,m.success,m.failed,m.skipped,m.observedSuccessFraction],[3,3,2,1,1,1,.5]);
  assert.deepEqual(m.comprehension,{demonstrated:1,'needs-support':1,'not-assessed':1});
  assert.equal(m.barriers.citation,1);
  assert.equal(r.tasks['quiet-pause'].unobserved,3);assert.equal(r.tasks['quiet-pause'].observedSuccessFraction,null);
  const json=JSON.stringify(r);
  for(const c of p.consents){assert.ok(!json.includes(c.participant));assert.ok(!json.includes(c.receiptSha256));}
});
test('unauthorized, conflicting, post-withdrawal and free-text observations do not enter report',()=>{
  for(const mutation of [
    p=>p.consents.shift(),p=>p.observations.push({...p.observations[0],outcome:'failed'}),p=>p.consents[0].purpose='private-study',
    p=>p.consents[0].consentedAt=p.window.end,p=>p.observations[0].note='private synthetic notebook',
    p=>p.observations[0].comprehension='helpful',p=>p.consents[0].withdrawnAt=p.window.start,
    p=>p.observations[0].task='unassigned',
  ]){const p=sample();mutation(p);assert.throws(()=>pilotReport(p));}
});
test('exact transport retries preserve totals, and a replayed consent never undoes its withdrawal',()=>{
  const p=sample(),original=pilotReport(p);
  const first=p.consents[0],observed=p.observations[0];
  p.consents.push({...first,assigned:[...first.assigned].reverse()});
  p.observations.push(structuredClone(observed));
  assert.deepEqual(pilotReport(p),original);
  const withdrawn={...first,withdrawnAt:p.window.end};
  const expected=sample();expected.consents[0]=withdrawn;
  for(const ordered of [[...p.consents,withdrawn],[withdrawn,...p.consents]]){
    const report=pilotReport({...p,consents:ordered});
    assert.deepEqual(report,pilotReport(expected));
    assert.equal(report.tasks['read-citation'].attempted,1);
  }
  for(const conflict of [
    {...first,receiptSha256:'a'.repeat(64)},{...first,assigned:[first.assigned[0]]},
    {...withdrawn,withdrawnAt:p.asOf}
  ])assert.throws(()=>pilotReport({...p,consents:[...p.consents,withdrawn,conflict]}));
});
test('without opt-in, no participant or task enters the denominator',()=>{
  const empty={...sample(),consents:[],observations:[]};
  const r=pilotReport(empty);assert.equal(r.consentingParticipants,0);
  for(const task of Object.values(r.tasks)){
    assert.equal(task.assigned,0);assert.equal(task.attempted,0);assert.equal(task.observedSuccessFraction,null);
  }
  assert.throws(()=>pilotReport({...empty,observations:sample().observations.slice(0,1)}));
});
test('scope, native units, receipt quantity, measured zero and missing billing stay distinct',()=>{
  const p=sample(),m=pilotReport(p).costs;
  assert.equal(m.find(r=>r.meter==='model').amountMinor,12);
  for(const meter of ['processing','email','storage'])assert.equal(m.find(r=>r.meter===meter).amountMinor,null);
  for(const patch of [{unit:'tokens'},{quantity:4},{accountScopeSha256:'a'.repeat(64)},{cohortScopeSha256:'b'.repeat(64)},{periodEnd:p.asOf}]){
    const x=sample();Object.assign(x.billing[0].invoice,patch);assert.equal(pilotReport(x).costs[0].amountMinor,null);
  }
  p.billing[0].usage.amount=p.billing[0].invoice.quantity=p.billing[0].invoice.amountMinor=0;
  assert.equal(pilotReport(p).costs[0].amountMinor,0);p.billing[0].usage=null;
  assert.equal(pilotReport(p).costs[0].amountMinor,null);
});

test('before/after observations keep lower costs pending without pinned rights and citation regressions',()=>{
  const before=sample(),after=JSON.parse(JSON.stringify(before).replaceAll('2026-11-0','2026-12-0'));
  after.billing[0].invoice.amountMinor=8;
  const seals={baselineArtifactSha256:'a'.repeat(64),candidateArtifactSha256:'b'.repeat(64)};
  const guard={...seals,receiptSha256:'c'.repeat(64),outcome:'regression-check-passed'};
  let r=reviewCostChange(before,after,{...seals,rights:guard,citations:null});
  assert.equal(r.status,'insufficient-evidence');assert.equal(r.measures[0].beforeMinorPerUnit,6);assert.equal(r.measures[0].afterMinorPerUnit,4);
  assert.equal(reviewCostChange(before,after,{...seals,rights:guard,citations:guard}).status,'insufficient-evidence');
  function checkReceipt(checks,metadata={}){
    const bytes=Buffer.from(JSON.stringify({format:'pilot-regression-v1',kind:before.kind,...seals,checks,...metadata}));
    const sha=createHash('sha256').update(bytes).digest('hex');
    const entry={...guard,receiptSha256:sha};
    return reviewCostChange(before,after,{...seals,rights:entry,citations:entry},new Map([[sha,bytes]]));
  }
  const pass='regression-check-passed';
  assert.equal(checkReceipt({rights:pass}).regressionReceipts.citations,'purpose-not-passed');
  assert.equal(checkReceipt({rights:pass,citations:'failed'}).status,'insufficient-evidence');
  assert.equal(checkReceipt({rights:pass,citations:pass}).status,'available-for-review');
  assert.equal(checkReceipt({rights:pass,citations:pass},{candidateArtifactSha256:'d'.repeat(64)}).status,'insufficient-evidence');
  assert.equal(checkReceipt({rights:pass,citations:pass},{kind:'supplied-pilot-receipts'}).status,'insufficient-evidence');
  assert.equal(reviewCostChange(before,after,{...seals,rights:guard,citations:guard},new Map([[guard.receiptSha256,Buffer.from('{}')]])).regressionReceipts.rights,'receipt-mismatch');
  assert.equal(reviewCostChange(before,after,{...seals,rights:guard,citations:{...guard,candidateArtifactSha256:'d'.repeat(64)}}).status,'insufficient-evidence');
  const overlap=reviewCostChange(before,before,{...seals,rights:guard,citations:guard});assert.deepEqual(overlap.measures,[]);
});

test('assignments at the exclusive end and later consent do not inflate participant or missing-task counts',()=>{
  const p=sample(),before=pilotReport(p);
  for(const at of [p.window.end,p.asOf]){
    const candidate={...p.consents[0],participant:'33333333-3333-4333-8333-333333333333',receiptSha256:'7'.repeat(64),consentedAt:at};
    assert.deepEqual(pilotReport({...p,consents:[...p.consents,candidate]}),before);
  }
});

test('compare CLI checks supplied usage and invoice originals for each period before reporting a price',async t=>{
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const {fileURLToPath}=await import('node:url');
  const {execFileSync}=await import('node:child_process');
  const dir=await mkdtemp(join(tmpdir(),'pilot-originals-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const before=sample(),after=JSON.parse(JSON.stringify(before).replaceAll('2026-11-0','2026-12-0'));
  const seals={baselineArtifactSha256:'a'.repeat(64),candidateArtifactSha256:'b'.repeat(64)};
  const pass='regression-check-passed',kind='supplied-pilot-receipts';
  const guard=JSON.stringify({format:'pilot-regression-v1',kind,...seals,checks:{rights:pass,citations:pass}});
  const entry={...seals,receiptSha256:sha(guard),outcome:pass};
  await writeFile(join(dir,sha(guard)+'.json'),guard);
  await writeFile(join(dir,'checks.json'),JSON.stringify({...seals,rights:entry,citations:entry}));
  for(const [period,packet] of [['before',before],['after',after]]){
    packet.kind=kind;
    for(const type of ['usage','invoice']){
      const body='development-only fictitious '+type+' '+period;
      packet.billing[0][type].receiptSha256=sha(body);
      await writeFile(join(dir,sha(body)+'.receipt'),body);
    }
    await writeFile(join(dir,period+'.json'),JSON.stringify(packet));
  }
  const report=()=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('./report.mjs',import.meta.url)),'--compare',
    ...['before.json','after.json','checks.json'].map(f=>join(dir,f)),dir],{encoding:'utf8'}));
  const ready=report();assert.equal(ready.status,'available-for-review');assert.equal(ready.measures.length,1);
  await rm(join(dir,before.billing[0].usage.receiptSha256+'.receipt'));
  await writeFile(join(dir,after.billing[0].invoice.receiptSha256+'.receipt'),'changed');
  const pending=report();assert.equal(pending.status,'insufficient-evidence');assert.deepEqual(pending.measures,[]);
  assert.deepEqual(pending.billingEvidence,[{meter:'model',before:{usage:false,invoice:true},after:{usage:true,invoice:false}}]);
  assert.equal(pending.rightsAndCitationChecksMatched,true);
});

test('single quote and complete cost evidence are required for a scoped gross margin forecast',async()=>{
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {pilotForecast}=await import('./report.mjs');
  const dir=await mkdtemp(join(tmpdir(),'pilot-forecast-')),packet=sample();
  try{
    const amount=async(value,label)=>{
      const bytes=Buffer.from(label+' '+value);
      const sha=createHash('sha256').update(bytes).digest('hex');
      await writeFile(join(dir,sha+'.receipt'),bytes);
      return {amountMinor:value,receiptSha256:sha};
    };
    const terms={kind:packet.kind,cohortScopeSha256:packet.cohortScopeSha256,window:packet.window,currency:'CNY',
      quote:await amount(10000,'synthetic quote'),directCost:await amount(12000,'synthetic direct cost'),directCostCoverage:'complete'};
    const run=(over={})=>pilotForecast(packet,{...terms,...over},dir);
    const emptyHash=createHash('sha256').update('').digest('hex');
    await writeFile(join(dir,emptyHash+'.receipt'),'');
    const emptyReceipt={amountMinor:0,receiptSha256:emptyHash};
    for(const field of ['quote','directCost']){
      const unsupported=await run({[field]:emptyReceipt});
      assert.equal(unsupported.projectedGrossProfitMinor,null,'an empty file cannot support a zero '+field);
      assert.equal(unsupported.evidence.find(item=>item.sha256===emptyHash).bytesMatched,false);
    }
    const zeroCost=await run({directCost:await amount(0,'synthetic documented zero cost')});
    assert.equal(zeroCost.projectedGrossMarginFraction,1);
    const estimate=await run();assert.equal(estimate.projectedGrossProfitMinor,-2000);assert.equal(estimate.projectedGrossMarginFraction,-.2);
    assert.equal((await run({directCostCoverage:'partial'})).projectedGrossProfitMinor,null);
    assert.equal((await run({quote:null})).projectedGrossProfitMinor,null);
    assert.equal((await run({quote:await amount(0,'synthetic free pilot')})).projectedGrossMarginFraction,null);
    await assert.rejects(run({kind:'supplied-pilot-receipts'}),/scope/);
    await assert.rejects(run({cohortScopeSha256:'a'.repeat(64)}),/scope/);
    await writeFile(join(dir,terms.directCost.receiptSha256+'.receipt'),'changed');
    assert.equal((await run()).projectedGrossProfitMinor,null);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('cross-task success uses attempts while the participation denominator counts each active person once',()=>{
  const packet=sample();
  const secondTask={...packet.observations[0],task:'quiet-pause'};
  packet.observations.push(secondTask,{...secondTask});
  const repeated=pilotReport(packet);
  assert.deepEqual(repeated.overall,{observedParticipants:3,attemptingParticipants:2,
    attemptedTasks:3,successfulTasks:2,observedTaskSuccessFraction:2/3});
  // Same per-task results, different number of people who actually attempted a task.
  packet.observations.splice(-2,2,{...secondTask,participant:packet.observations[2].participant});
  const broader=pilotReport(packet);
  assert.deepEqual(broader.tasks,repeated.tasks);
  assert.deepEqual(broader.overall,{...repeated.overall,attemptingParticipants:3});
  packet.consents[0].withdrawnAt=packet.window.end;
  assert.deepEqual(pilotReport(packet).overall,{observedParticipants:2,attemptingParticipants:2,
    attemptedTasks:2,successfulTasks:1,observedTaskSuccessFraction:0.5});
  assert.deepEqual(pilotReport({...packet,consents:[],observations:[]}).overall,{observedParticipants:0,
    attemptingParticipants:0,attemptedTasks:0,successfulTasks:0,observedTaskSuccessFraction:null});
});
