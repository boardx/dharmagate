const handled=new Set(['quarantined','already_absent','retained_newer','retained_shared']);
export const cleanupHandled=status=>handled.has(status);

// Keep retrying after a missed deadline, while exposing the miss to operators.
export function nextCleanupAttempt(at,attempts,dueAt){
 const delay=Math.min(900000,30000*2**Math.min(5,Math.max(0,attempts-1)));
 return dueAt>at?Math.min(dueAt,at+delay):at+delay;
}

export function cleanupSchedule(cleanup,now){
 const deadline=Date.parse(cleanup.dueAt);
 let next=null,remaining=0;
 function consider(row,step){
  remaining++;
  const at=row.nextAttemptAt??0;
  if(next===null||at<next.at)next={...step,at};
 }
 for(const group of cleanup.groups){
  if(group.status!=='inventoried'){
   consider(group,{operation:'inventory',kind:group.kind});
  }else{
   group.items.forEach((item,index)=>{
    if(!cleanupHandled(item.status))consider(item,{operation:'process',kind:group.kind,index});
   });
  }
 }
 const finished=cleanup.finishedAt!==undefined;
 return {remaining,deadline:cleanup.dueAt,overdue:(finished?cleanup.finishedAt:now)>deadline,
  state:finished?'complete':next?.at>now?'retry_wait':'due',
  next:finished||!next?null:{...next,withdrawnVersion:cleanup.withdrawnVersion}};
}

// Used by the authenticated operator UI and by a host-supplied worker tick.
// Keep the same request ID if transport is retried by the caller at the same revision.
export async function runDueCleanup({load,submit,withdrawnVersion,limit=32}){
 if(!Number.isInteger(limit)||limit<1||limit>64)throw RangeError('Invalid cleanup batch size');
 let steps=0;
 while(steps<limit){
  const data=await load(),schedule=data.cleanupSchedules.find(s=>s.withdrawnVersion===withdrawnVersion);
  if(!schedule)throw Error('UNKNOWN_WITHDRAWAL');
  if(schedule.state!=='due'||!schedule.next)return {steps,state:schedule.state};
  const {operation,kind,index}=schedule.next;
  const requestId='cleanup-'+data.record.assetId+'-'+withdrawnVersion+'-'+data.record.revision;
  // The asset is already scoped by its URL. Hash it to fit the existing ID limit.
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(requestId));
  const key=Array.from(new Uint8Array(hash),value=>value.toString(16).padStart(2,'0')).join('');
  await submit(operation,{kind,...(index===undefined?{}:{index}),withdrawnVersion,expectedRevision:data.record.revision,requestId:key});
  steps++;
 }
 return {steps,state:'batch_limit'};
}
