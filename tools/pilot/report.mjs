import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {instant} from './receipt-time.mjs';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {practicePaths,pathFeedbackChoices} from '../../apps/web/src/learning-paths.mjs';

const count=(n)=>Number.isSafeInteger(n)&&n>=0;
const pin=(s)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const uuid=(s)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const valid=(condition,msg)=>{if(!condition)throw new Error(msg);};
const fields=(obj,keys)=>valid(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&
  keys.every(k=>Object.hasOwn(obj,k)),'Unexpected or missing fields');
const items=(x)=>Array.isArray(x)&&x.length<=10000;
const tasks=practicePaths.map(x=>x.id);
const blocks=['navigation','access','citation','instructions','other'];
const tally=keys=>Object.fromEntries(keys.map(k=>[k,0]));


function validateEmailTaskReceipts(row){
  const events=row.usage.taskReceipts;
  valid(row.meter==='email'&&items(events)&&events.length===row.usage.amount,'Email task receipts must match measured deliveries');
  const deliveries=new Set(),receipts=new Set();
  for(const event of events){
    fields(event,['taskScopeSha256','deliveryScopeSha256','receiptSha256','status','deliveredAt']);
    valid([event.taskScopeSha256,event.deliveryScopeSha256,event.receiptSha256].every(pin)&&event.status==='delivered'&&
      instant(event.deliveredAt)&&event.deliveredAt>=row.periodStart&&event.deliveredAt<row.periodEnd,'Invalid email delivery evidence');
    valid(!deliveries.has(event.deliveryScopeSha256)&&!receipts.has(event.receiptSha256),'Duplicate email delivery evidence');
    deliveries.add(event.deliveryScopeSha256);receipts.add(event.receiptSha256);
  }
}

function costs(rows,window,cohort){
  const meters=new Set();
  const result=rows.map(row=>{
    fields(row,['meter','unit','periodStart','periodEnd','accountScopeSha256','cohortScopeSha256','usage','invoice']);
    valid(['model','processing','storage','email'].includes(row.meter)&&!meters.has(row.meter),'Duplicate or unknown meter');
    meters.add(row.meter);
    valid(['tokens','calls','processing-units','byte-hours','deliveries'].includes(row.unit)&&
      ({model:['tokens','calls'],processing:['processing-units'],storage:['byte-hours'],email:['deliveries']})[row.meter].includes(row.unit)&&
      row.periodStart===window.start&&row.periodEnd===window.end&&pin(row.accountScopeSha256)&&row.cohortScopeSha256===cohort,'Unmatched billing scope');
    if(row.usage!==null){
      const byTask=Object.hasOwn(row.usage,'taskReceipts');
      fields(row.usage,byTask?['amount','receiptSha256','taskReceipts']:['amount','receiptSha256']);
      valid(count(row.usage.amount)&&pin(row.usage.receiptSha256),'Invalid measured usage');
      if(byTask)validateEmailTaskReceipts(row);
    }
    if(row.invoice!==null){
      const i=row.invoice;
      fields(i,['accountScopeSha256','cohortScopeSha256','periodStart','periodEnd','meter','unit','quantity','amountMinor','currency','receiptSha256']);
      valid(pin(i.accountScopeSha256)&&pin(i.cohortScopeSha256)&&instant(i.periodStart)&&instant(i.periodEnd)&&i.periodStart<i.periodEnd&&
        count(i.quantity)&&count(i.amountMinor)&&/^[A-Z]{3}$/.test(i.currency)&&pin(i.receiptSha256),'Invalid invoice');
    }
    const matched=row.usage!==null&&row.invoice!==null&&['accountScopeSha256','cohortScopeSha256','periodStart','periodEnd','meter','unit'].every(k=>row[k]===row.invoice[k])&&
      row.invoice.quantity===row.usage.amount;
    return {meter:row.meter,unit:row.unit,measuredQuantity:row.usage?.amount??null,
      reconciliation:matched?'matched':row.invoice===null?'invoice-unavailable':row.usage===null?'usage-unavailable':'scope-or-quantity-mismatch',
      amountMinor:matched?row.invoice.amountMinor:null,currency:matched?row.invoice.currency:null};
  });
  for(const meter of ['model','processing','storage','email']){
    if(!meters.has(meter))result.push({meter,unit:null,measuredQuantity:null,reconciliation:'no-receipts',amountMinor:null,currency:null});
  }
  return result;
}

// Explicit opt-in research receipts only. No database access, personal journals, browsing history or private feedback imports.
export function pilotReport(packet){
  fields(packet,['kind','cohortScopeSha256','window','asOf','consents','observations','billing']);
  valid(pin(packet.cohortScopeSha256)&&['synthetic-development','supplied-pilot-receipts'].includes(packet.kind),'Explicit evidence type required');
  fields(packet.window,['start','end']);
  const w=packet.window;
  valid(instant(w.start)&&instant(w.end)&&instant(packet.asOf)&&w.start<w.end&&w.end<=packet.asOf,'Invalid observation window');
  valid(items(packet.consents)&&items(packet.observations)&&items(packet.billing),'Bounded collections required');
  const subjects=new Map(),proofs=new Set(),active=new Set(),seen=new Map();
  const metrics=Object.fromEntries(tasks.map(t=>[t,{assigned:0,observed:0,success:0,failed:0,skipped:0,
    comprehension:tally(['demonstrated','needs-support','not-assessed']),feedback:tally([...Object.keys(pathFeedbackChoices),'not-provided']),barriers:tally(blocks)}]));
  for(const c of packet.consents){
    fields(c,['participant','purpose','receiptSha256','consentedAt','withdrawnAt','assigned']);
    valid(uuid(c.participant)&&c.purpose==='task-observation-and-aggregate-report'&&pin(c.receiptSha256)&&
      instant(c.consentedAt)&&c.consentedAt<=packet.asOf&&
      (c.withdrawnAt===null||instant(c.withdrawnAt)&&c.withdrawnAt>=c.consentedAt&&c.withdrawnAt<=packet.asOf)&&
      Array.isArray(c.assigned)&&c.assigned.length>0&&c.assigned.every(t=>tasks.includes(t))&&
      new Set(c.assigned).size===c.assigned.length,'Invalid consent or assignment');
    const prior=subjects.get(c.participant);
    if(prior){
      valid(c.receiptSha256===prior.receiptSha256&&c.consentedAt===prior.consentedAt&&
        c.assigned.length===prior.assigned.length&&c.assigned.every(task=>prior.assigned.includes(task))&&
        (!prior.withdrawnAt||!c.withdrawnAt||prior.withdrawnAt===c.withdrawnAt),'Conflicting consent or assignment');
      if(c.withdrawnAt)subjects.set(c.participant,c);
    }else{
      valid(!proofs.has(c.receiptSha256),'Consent receipt reused for another participant');
      subjects.set(c.participant,c);proofs.add(c.receiptSha256);
    }
  }
  // Resolve every withdrawal before adding assignments, regardless of packet order.
  for(const c of subjects.values()){
    if(c.withdrawnAt===null&&c.consentedAt<w.end){
      active.add(c.participant);
      for(const t of c.assigned)metrics[t].assigned++;
    }
  }
  const observers=new Set(),attempting=new Set();
  for(const o of packet.observations){
    fields(o,['participant','task','at','outcome','comprehension','feedback','barrier']);
    const c=subjects.get(o.participant), key=o.participant+'/'+o.task;
    valid(c&&c.assigned.includes(o.task)&&instant(o.at)&&o.at>=w.start&&o.at<w.end&&o.at>=c.consentedAt&&
      (c.withdrawnAt===null||o.at<c.withdrawnAt)&&['success','failed','skipped'].includes(o.outcome)&&
      ['demonstrated','needs-support','not-assessed'].includes(o.comprehension)&&
      (Object.hasOwn(pathFeedbackChoices,o.feedback)||o.feedback==='not-provided')&&
      (o.barrier===null||blocks.includes(o.barrier)),'Invalid task observation');
    if(seen.has(key)){
      valid(isDeepStrictEqual(seen.get(key),o),'Conflicting task observations');
      continue;
    }
    seen.set(key,o);
    if(!active.has(o.participant))continue;
    observers.add(o.participant);
    if(o.outcome!=='skipped')attempting.add(o.participant);
    const m=metrics[o.task];m.observed++;m[o.outcome]++;m.comprehension[o.comprehension]++;m.feedback[o.feedback]++;
    if(o.barrier!==null)m.barriers[o.barrier]++;
  }
  let attemptedTasks=0,successfulTasks=0;
  for(const m of Object.values(metrics)){
    m.unobserved=m.assigned-m.observed;
    const attempted=m.success+m.failed;
    attemptedTasks+=attempted;successfulTasks+=m.success;
    m.attempted=attempted;m.observedSuccessFraction=attempted?m.success/attempted:null;
  }
  return {kind:packet.kind,window:{...w},asOf:packet.asOf,consentingParticipants:active.size,tasks:metrics,
    overall:{observedParticipants:observers.size,attemptingParticipants:attempting.size,attemptedTasks,successfulTasks,
      observedTaskSuccessFraction:attemptedTasks?successfulTasks/attemptedTasks:null},
    costs:costs(packet.billing,w,packet.cohortScopeSha256),receiptAuthenticity:'requires independent verification'};
}

// A normalized change is a measurement for review, not a claim of causation.
export function reviewCostChange(before,after,checks,receiptBytes=new Map(),billingOriginals=new Set()){
  const a=pilotReport(before),b=pilotReport(after);
  fields(checks,['baselineArtifactSha256','candidateArtifactSha256','rights','citations']);
  const baseline=checks.baselineArtifactSha256,candidate=checks.candidateArtifactSha256;
  const comparable=before.kind===after.kind&&before.cohortScopeSha256===after.cohortScopeSha256&&
    before.window.end<=after.window.start&&Date.parse(before.window.end)-Date.parse(before.window.start)===
    Date.parse(after.window.end)-Date.parse(after.window.start);
  function verifyCheck(purpose){
    const check=checks[purpose];
    if(!check)return 'missing-check';
    fields(check,['baselineArtifactSha256','candidateArtifactSha256','receiptSha256','outcome']);
    if(!pin(baseline)||!pin(candidate)||baseline===candidate||check.baselineArtifactSha256!==baseline||
      check.candidateArtifactSha256!==candidate||!pin(check.receiptSha256)||check.outcome!=='regression-check-passed')return 'unmatched-check';
    const bytes=receiptBytes.get(check.receiptSha256);
    if(!(bytes instanceof Uint8Array))return 'receipt-unavailable';
    if(bytes.length>131072||createHash('sha256').update(bytes).digest('hex')!==check.receiptSha256)return 'receipt-mismatch';
    let receipt;
    try{receipt=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return 'invalid-receipt';}
    if(receipt?.format!=='pilot-regression-v1'||receipt.kind!==before.kind||
      receipt.baselineArtifactSha256!==baseline||receipt.candidateArtifactSha256!==candidate)return 'unmatched-scope';
    return receipt.checks?.[purpose]==='regression-check-passed'?'matched':'purpose-not-passed';
  }
  const regressionReceipts={rights:verifyCheck('rights'),citations:verifyCheck('citations')};
  const guarded=Object.values(regressionReceipts).every(status=>status==='matched');
  const measures=[],billingEvidence=[];
  for(const left of a.costs){
    const right=b.costs.find(x=>x.meter===left.meter);
    const scope=before.billing.find(x=>x.meter===left.meter)?.accountScopeSha256;
    const sameAccount=scope&&scope===after.billing.find(x=>x.meter===left.meter)?.accountScopeSha256;
    if(!comparable||!sameAccount||left.reconciliation!=='matched'||right.reconciliation!=='matched'||
       left.unit!==right.unit||left.currency!==right.currency||left.measuredQuantity===0||right.measuredQuantity===0)continue;
    if(before.kind==='supplied-pilot-receipts'){
      const originals={meter:left.meter};
      for(const [period,packet] of [['before',before],['after',after]]){
        const row=packet.billing.find(item=>item.meter===left.meter);
        originals[period]={usage:billingOriginals.has(row.usage.receiptSha256),invoice:billingOriginals.has(row.invoice.receiptSha256)};
      }
      billingEvidence.push(originals);
      if(![originals.before,originals.after].every(item=>item.usage&&item.invoice))continue;
    }
    measures.push({meter:left.meter,unit:left.unit,currency:left.currency,
      beforeMinorPerUnit:left.amountMinor/left.measuredQuantity,afterMinorPerUnit:right.amountMinor/right.measuredQuantity});
  }
  return {kind:before.kind,rightsAndCitationChecksMatched:guarded,regressionReceipts,billingEvidence,measures,
    status:comparable&&guarded&&measures.length?'available-for-review':'insufficient-evidence'};
}

async function readBillingOriginals(directory,packets){
  const digests=new Set();
  for(const packet of packets){
    if(packet.kind!=='supplied-pilot-receipts')continue;
    for(const row of packet.billing){
      if(row.usage&&row.invoice){
        digests.add(row.usage.receiptSha256);
        digests.add(row.invoice.receiptSha256);
      }
    }
  }
  return matchingReceiptFiles(directory,digests);
}

async function matchingReceiptFiles(directory,digests){
  const verified=new Set();
  for(const digest of digests){
    const hash=createHash('sha256');
    let byteCount=0;
    try{
      for await(const chunk of createReadStream(join(directory,digest+'.receipt'))){
        byteCount+=chunk.length;hash.update(chunk);
      }
      if(byteCount>0&&hash.digest('hex')===digest)verified.add(digest);
    }catch(error){if(error.code!=='ENOENT')throw error;}
  }
  return verified;
}

// Only the supplied single quote and complete direct-cost forecast belong in this projection.
export async function pilotForecast(packet,terms,directory){
  const pilot=pilotReport(packet);
  fields(terms,['kind','cohortScopeSha256','window','currency','quote','directCost','directCostCoverage']);
  fields(terms.window,['start','end']);
  valid(terms.kind===packet.kind&&terms.cohortScopeSha256===packet.cohortScopeSha256&&
    terms.window.start===pilot.window.start&&terms.window.end===pilot.window.end,'Forecast scope mismatch');
  valid(typeof terms.currency==='string'&&/^[A-Z]{3}$/.test(terms.currency)&&
    ['complete','partial','unknown'].includes(terms.directCostCoverage),'Invalid forecast terms');
  const pins=new Set();
  for(const item of [terms.quote,terms.directCost]){
    if(item===null)continue;
    fields(item,['amountMinor','receiptSha256']);
    valid(count(item.amountMinor)&&pin(item.receiptSha256),'Invalid forecast amount or receipt');
    pins.add(item.receiptSha256);
  }
  const matched=await matchingReceiptFiles(directory,pins);
  const supported=item=>item&&matched.has(item.receiptSha256)?item.amountMinor:null;
  const offered=supported(terms.quote),direct=supported(terms.directCost);
  const gross=offered!==null&&direct!==null&&terms.directCostCoverage==='complete'?offered-direct:null;
  return {kind:pilot.kind,cohortScopeSha256:packet.cohortScopeSha256,window:pilot.window,currency:terms.currency,
    quoteMinor:offered,estimatedDirectCostMinor:direct,directCostCoverage:terms.directCostCoverage,
    projectedGrossProfitMinor:gross,projectedGrossMarginFraction:gross!==null&&offered>0?gross/offered:null,
    evidence:[...pins].map(sha256=>({sha256,bytesMatched:matched.has(sha256)})),
    receiptAuthenticity:pilot.receiptAuthenticity};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2);
  const load=async path=>{
    const input=await readFile(path);
    valid(input.length<=8*1024*1024,'Receipt packet too large');
    return JSON.parse(input);
  };
  let result;
  if(args.length===1){
    result=pilotReport(await load(args[0]));
  }else if(args.length===4&&args[0]==='--forecast'){
    result=await pilotForecast(await load(args[1]),await load(args[2]),args[3]);
  }else if([4,5].includes(args.length)&&args[0]==='--compare'){
    const [before,after,checks]=await Promise.all(args.slice(1,4).map(load));
    const receipts=new Map();
    if(args[4]){
      for(const check of [checks.rights,checks.citations]){
        const digest=check?.receiptSha256;
        if(!pin(digest)||receipts.has(digest))continue;
        try{receipts.set(digest,await readFile(join(args[4],digest+'.json')));}
        catch(error){if(error.code!=='ENOENT')throw error;}
      }
    }
    // Validate the receipt schemas and digest fields before using them for file lookup.
    pilotReport(before);pilotReport(after);
    const originals=args[4]?await readBillingOriginals(args[4],[before,after]):new Set();
    result=reviewCostChange(before,after,checks,receipts,originals);
  }else if(args.length===3&&args[0]==='--import-email-usage'){
    const packet=await load(args[2]);
    pilotReport(packet);
    const row=packet.billing.find(item=>item.meter==='email');
    valid(row?.usage?.taskReceipts,'Email task receipts unavailable');
    const {storeEmailTaskReceipts}=await import('./email-task-ledger.mjs');
    result=storeEmailTaskReceipts(args[1],packet.kind,row);
  }else if([6,8].includes(args.length)&&args[0]==='--email-task'){
    const {readEmailTaskUsage}=await import('./email-task-ledger.mjs');
    const [,db,kind,account,cohort,task,start,end]=args;
    result=readEmailTaskUsage(db,kind,account,cohort,task,start===undefined?null:{start,end});
  }else{
    throw Error('Usage: report.mjs PACKET | --forecast PACKET TERMS RECEIPT_DIRECTORY | --compare BASELINE FOLLOWUP CHECKS [RECEIPT_DIRECTORY] | --import-email-usage DB PACKET | --email-task DB KIND ACCOUNT_SHA256 COHORT_SHA256 TASK_SHA256 [START_UTC END_UTC]');
  }
  console.log(JSON.stringify(result,null,2));
}
