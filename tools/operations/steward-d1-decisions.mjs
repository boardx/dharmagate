// Run inside the existing local workerd drill using its real D1 binding and cookie authority.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createD1OperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';
import {localD1Authority} from './local-d1-authority.mjs';

export async function exerciseStewardDecisions({db,q,send,status,mf,origin,sessions,failNext}){
  const site='DG-01',application='/monastery/earth/sites/'+site+'/steward?lang=en';
  const queue='/admin/stewards?site='+site+'&lang=en';
  await status(send(application,'anon'),401);
  // The first resolution succeeds; the same authenticated account changes session revision before the second.
  await failNext('rotate-on-read');
  await status(send(application,'reader'),403);
  const html=await status(send(application,'reader'),200);
  const requestId=/name="requestId" value="([^"]+)"/.exec(html)[1];
  const response=await mf.dispatchFetch(origin+application,{method:'POST',redirect:'manual',
    headers:{'content-type':'application/x-www-form-urlencoded',cookie:'dg_ops_dev='+sessions.reader,origin,'sec-fetch-site':'same-origin'},
    body:new URLSearchParams({requestId,statement:'Local development plan for the listed sources.'}).toString(),
  });
  await response.arrayBuffer();
  assert.equal(response.status,303);
  const task=await db.prepare("SELECT id FROM dg_ops_tasks WHERE json_extract(payload,'$.category')='steward'").first();
  const api='/api/operations/stewards/'+task.id+'/review';
  sessions.reviewer2=randomBytes(16).toString('hex');
  await q('INSERT INTO dev_ops_sessions VALUES(?,?,?,?,?)',sessions.reviewer2,'reviewer2','v1',Date.now()+60000,'demo').run();
  await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)','reviewer2','demo','operations.review','all').run();
  const reviewers=['reviewer','reviewer2'];
  const views=await Promise.all(reviewers.map(async who=>/data-view="([^"]+)"/.exec(await status(send(queue,who),200))[1]));
  const choices=['approved','rejected'];
  function decide(who,view,claim,choice){
    return mf.dispatchFetch(origin+api,{method:'POST',headers:{cookie:'dg_ops_dev='+(sessions[who]||''),origin,
      'sec-fetch-site':'same-origin','x-dg-operations':'1','content-type':'application/json','x-dg-steward-view':view},
      body:JSON.stringify({requestId:claim,expectedRevision:1,status:choice})});
  }
  const execute=i=>decide(reviewers[i],views[i],'steward-decision-'+i,choices[i]);
  await status(decide('anon',views[0],'unauth','approved'),401);
  await status(decide('reader',views[0],'member','approved'),403);
  await status(decide('reviewer2',views[0],'stale-view','approved'),403);
  await failNext('role');
  await status(execute(0),403);
  await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)','reviewer','demo','operations.review','all').run();
  const results=await Promise.all(reviewers.map((_,i)=>execute(i)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const winner=results.findIndex(r=>r.status===200),loser=1-winner;
  const result=await status(results[winner],200);
  assert.equal((await status(results[loser],409)).error,'STALE_REVISION');
  assert.deepEqual(await status(execute(winner),200),result);
  assert.equal((await status(decide(reviewers[winner],views[winner],'steward-decision-'+winner,choices[loser]),409)).error,'IDEMPOTENCY_CONFLICT');
  const changed=()=>decide(reviewers[winner],views[winner],'steward-decision-'+winner,choices[loser]);
  await failNext('drop-grant-on-receipt');
  await status(changed(),403);
  await q('INSERT INTO dev_ops_grants VALUES(?,?,?,?)',reviewers[winner],'demo','operations.review','all').run();
  await failNext('expire-on-receipt');
  await status(changed(),401);
  // At commit time a peer may already have written a receipt. Test the D1 store's
  // own replay branch independently of the HTTP handler's earlier receipt read.
  const actorName=reviewers[winner],action='operations.review';
  const request=new Request(origin+api,{headers:{cookie:'dg_ops_dev='+sessions[actorName]}});
  await q('UPDATE dev_ops_sessions SET expires=? WHERE token=?',Date.now()+60000,sessions[actorName]).run();
  const authority=localD1Authority(db,'demo'),store=createD1OperationsStore(db,authority);
  const actor=await authority.authorize(request,{action}),readReceipt=store.receipt.bind(store);
  store.receipt=async(...args)=>{
    const receipt=await readReceipt(...args);
    assert.ok(receipt);
    await q('DELETE FROM dev_ops_grants WHERE subject=? AND action=?',actorName,action).run();
    return receipt;
  };
  const revalidate=async()=>{
    const now=await authority.authorize(request,{action});
    if(!now?.allowed)throw Object.assign(Error('review access changed'),{status:now?403:401});
  };
  await assert.rejects(store.commit({requestId:'steward-decision-'+winner,digest:'conflicting-digest'},
    {actor,action,request,taskId:task.id,evidencePins:[],revalidate}),{status:403});
  const stored=await q('SELECT status,revision FROM dg_ops_tasks WHERE id=?',task.id).first();
  const history=(await q('SELECT revision FROM dg_ops_events WHERE task_id=? ORDER BY revision',task.id).all()).results;
  const receipts=(await q("SELECT actor FROM dg_ops_requests WHERE request_id LIKE 'steward-decision-%'").all()).results;
  assert.deepEqual(stored,{status:choices[winner],revision:2});
  assert.deepEqual(history.map(e=>e.revision),[1,2]);
  assert.deepEqual(receipts,[{actor:reviewers[winner]}]);
  return {engine:'local workerd D1',site,anonymous:401,authenticatedSessionRotated:403,member:403,otherReviewerView:403,
    grantLostBeforeBatch:403,concurrent:results.map(r=>r.status),winner:reviewers[winner],stored,exactRetry:200,
    changedRetry:409,revokedWhileReadingReceipt:403,expiredWhileReadingReceipt:401,revokedDuringStoreReplay:403,historyRevisions:history.map(e=>e.revision),decisionReceipts:receipts.length};
}
