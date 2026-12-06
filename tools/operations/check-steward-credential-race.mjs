// Complement the workerd D1 drill with the same routes and host-issued E02 accounts.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from '../cloud-practice/steward-preview.mjs';

const dir=await mkdtemp(join(tmpdir(),'steward-race-')),database=join(dir,'main.sqlite'),keys=join(dir,'accounts');
let host,db;
try{
  await provisionDevelopmentAccounts(keys);
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database,{readOnly:true});
  const origin=host.origin,site='DG-01',application='/monastery/earth/sites/'+site+'/steward?lang=en',queue='/admin/stewards?site='+site;
  const writes={origin,'sec-fetch-site':'same-origin'};
  async function login(subject){
    const secret=(await readFile(join(keys,subject+'.key'),'utf8')).trim();
    const response=await fetch(origin+'/zh/login',{method:'POST',headers:writes,body:new URLSearchParams({credential:secret})});
    assert.equal(response.status,200);
    return response.headers.getSetCookie()[0].split(';')[0];
  }
  const member=await login('local-demo'),reviewers=await Promise.all([login('local-reviewer'),login('local-reviewer')]);
  const get=(path,cookie)=>fetch(origin+path,{headers:{cookie}});
  const form=await (await get(application,member)).text();
  const requestId=/name="requestId" value="([^"]+)"/.exec(form)[1];
  const deposit=await fetch(origin+application,{method:'POST',redirect:'manual',headers:{...writes,cookie:member},
    body:new URLSearchParams({requestId,statement:'An isolated development proposal to check the existing source records.'})});
  assert.equal(deposit.status,303);
  const task=db.prepare("SELECT id,owner FROM dg_ops_tasks WHERE json_extract(payload,'$.category')='steward'").get();
  assert.equal(task.owner,'local-demo');
  const review='/api/operations/stewards/'+task.id+'/review';
  const views=await Promise.all(reviewers.map(async cookie=>/data-view="([^"]+)"/.exec(await(await get(queue,cookie)).text())[1]));
  const decide=(cookie,view,i,choice)=>fetch(origin+review,{method:'POST',headers:{...writes,cookie,'content-type':'application/json',
    'x-dg-operations':'1','x-dg-steward-view':view},body:JSON.stringify({requestId:'local-review-'+i,expectedRevision:1,status:choice})});
  assert.equal((await decide('',views[0],0,'approved')).status,401);
  assert.equal((await decide(member,views[0],0,'approved')).status,403);
  assert.equal((await decide(reviewers[1],views[0],1,'rejected')).status,403);
  const choices=['approved','rejected'];
  const results=await Promise.all(reviewers.map((cookie,i)=>decide(cookie,views[i],i,choices[i])));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const winner=results.findIndex(r=>r.status===200);
  assert.equal((await decide(reviewers[winner],views[winner],winner,choices[winner])).status,200);
  host.setReviewAccess('local-reviewer',false);
  assert.equal((await decide(reviewers[winner],views[winner],winner,choices[winner])).status,403);
  host.expireSession(reviewers[winner].split('=')[1]);
  assert.equal((await decide(reviewers[winner],views[winner],winner,choices[winner])).status,401);
  const history=db.prepare('SELECT revision FROM dg_ops_events WHERE task_id=? ORDER BY revision').all(task.id).map(e=>e.revision);
  const receipts=db.prepare("SELECT actor FROM dg_ops_requests WHERE request_id LIKE 'local-review-%'").all();
  assert.deepEqual(history,[1,2]);assert.deepEqual(receipts.map(r=>r.actor),['local-reviewer']);
  console.log(JSON.stringify({engine:'E02 credential login / HTTP / SQLite, same D1 store contract',applicant:task.owner,
    reviewer:receipts[0].actor,independentSessions:2,anonymous:401,member:403,foreignSessionView:403,
    concurrent:results.map(r=>r.status),exactRetry:200,revoked:403,expired:401,history,decisionReceipts:receipts.length}));
}finally{db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
