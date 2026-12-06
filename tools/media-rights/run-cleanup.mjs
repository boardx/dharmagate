import {setTimeout as sleep} from 'node:timers/promises';
import {runDueCleanup} from '../../apps/web/src/operations-workbench/cleanup-schedule.mjs';

const [base,id,rawVersion,mode,...extra]=process.argv.slice(2);
if(!base||!id||!/^\d+$/.test(rawVersion)||!Number.isSafeInteger(Number(rawVersion))||
 !/^[a-zA-Z0-9_-]{1,90}$/.test(id)||!['--once','--watch'].includes(mode)||extra.length)throw Error('Usage: node tools/media-rights/run-cleanup.mjs <loopback-origin> <asset-id> <withdrawn-version> --once|--watch');
const origin=new URL(base);
if(origin.origin!==base||origin.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(origin.hostname))throw Error('Explicit loopback HTTP origin required');
const withdrawnVersion=Number(rawVersion),endpoint=base+'/api/operations/rights/'+id;
async function request(op,body){
 const headers=process.env.DG_DEV_RIGHTS_COOKIE?{cookie:process.env.DG_DEV_RIGHTS_COOKIE}:{};
 if(body)Object.assign(headers,{origin:base,'content-type':'application/json','sec-fetch-site':'same-origin','x-dg-operations':'1'});
 const response=await fetch(endpoint+(op?'/'+op:''),{method:body?'POST':'GET',headers,redirect:'error',signal:AbortSignal.timeout(20000),body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw Object.assign(Error('Local rights API returned '+response.status),{status:response.status});
 return response.json();
}
while(true){
 try{
  const result=await runDueCleanup({load:()=>request(),submit:request,withdrawnVersion});
  const detail=await request(),current=detail.cleanupSchedules.find(s=>s.withdrawnVersion===withdrawnVersion);
  console.log(JSON.stringify({assetId:id,withdrawnVersion,revision:detail.record.revision,steps:result.steps,state:current.state,remaining:current.remaining,deadline:current.deadline,overdue:current.overdue,nextAttemptAt:current.next?.at||null}));
  if(mode==='--once'||current.state==='complete')break;
  await sleep(current.state==='retry_wait'?Math.max(100,Math.min(60000,current.next.at-Date.now())):100);
 }catch(error){
  if(mode==='--once'||![409,429,500,502,503,504].includes(error.status)&&!(error instanceof TypeError||error.name==='TimeoutError'))throw error;
  // A stale revision or uncertain transport outcome is reconciled through a fresh read.
  await sleep(5000);
 }
}
