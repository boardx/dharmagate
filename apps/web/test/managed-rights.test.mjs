import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createPracticeApplication} from '../src/practice/application.mjs';
import {createRouter} from '../src/create-router.mjs';
import {evaluateRights,purposes} from '../src/rights-policy.mjs';

const origin='https://dharmagate.us',root='/api/operations/rights';
const rec='recorded-bowl-struck',raw='/practice/audio/55f8b4c1884a-bowl-struck.mp3';
function fixture(){
  const store=createMemoryOperationsStore(),state={admin:true,inventory:undefined,adapters:{},valid:true};
  const wb=createOperationsWorkbench({store,enabled:true,allowSyntheticStore:true,authorize:async()=>({
    allowed:true,scope:state.admin?'all':'own',subject:state.admin?'editor':'reader',sessionRevision:'session',expiresAt:Date.now()+60000}),
    readEvidence:async ref=>({...ref,workId:'proof',current:state.valid,published:true,actions:{read:true},contentSha256:'a'.repeat(64),privateBody:'NEVER_EXPOSE'}),
    readRightsInventory:async pin=>state.inventory?state.inventory(pin):null,cleanupAdapters:state.adapters,
    authorizeMediaRead:async(_id,request)=>request.headers.get('X-Dev-Access')==='fixture'});
  const practice=createPracticeApplication({media:{managedRecordings:[{id:rec,assetId:'bowl'}],ledger:wb.managedRightsLedger}});
  const router=createRouter({fetch:async req=>(await practice.fetch(req))||new Response(null,{status:404})},'',{operationsWorkbench:wb});
  const get=(path,method='GET',headers={})=>router.fetch(new Request(origin+path,{method,headers}));
  const post=(id,op,body)=>router.fetch(new Request(origin+root+'/'+id+'/'+op,{method:'POST',headers:{origin,'content-type':'application/json',
    'sec-fetch-site':'same-origin','x-dg-operations':'1'},body:JSON.stringify(body)}));
  const grant=(id,version,dependsOn=[])=>({expectedRevision:version,requestId:crypto.randomUUID(),registration:{sourceId:'fixture-'+id,
    sourceVersion:'fixture-v1',contact:'private-contact@example.invalid',permissions:{public_display:'allowed'},expiresAt:null,
    proof:{versionId:'test-proof-v1',locator:'clause'},dependsOn}});
  const withdraw=(id,revision)=>post(id,'withdraw',{expectedRevision:revision,requestId:crypto.randomUUID(),reason:'开发夹具撤回',dueAt:new Date(Date.now()+86400000).toISOString()});
  const change=(id,op,r,rest)=>post(id,op,{expectedRevision:r,requestId:crypto.randomUUID(),...rest});
  return {get,post,grant,withdraw,change,state,store,ledger:wb.managedRightsLedger};
}

test('operator grant and withdrawal protect an existing packaged recording, Range, HEAD, catalogue and dependency links',async()=>{
  const f=fixture(),access={'X-Dev-Access':'fixture',range:'bytes=0-2'};
  assert.equal((await f.get('/admin/rights')).status,200);
  assert.match(await (await f.get('/admin/workbench')).text(),/href="\/admin\/rights"/);
  assert.equal((await f.get(raw,'GET',access)).status,404);
  const parent=f.grant('publisher',0);f.state.valid=false;
  assert.equal((await f.post('publisher','register',parent)).status,409);
  f.state.valid=true;
  assert.equal((await f.post('publisher','register',parent)).status,200);
  const initial=f.grant('bowl',0,['publisher']);
  assert.equal((await f.post('bowl','register',initial)).status,200);
  assert.equal((await (await f.post('bowl','register',initial)).json()).revision,1);
  const row=await f.ledger.getCurrent('bowl');
  assert.deepEqual(purposes.filter(p=>evaluateRights(row,p).allowed),['public_display']);
  assert.doesNotMatch(JSON.stringify(row),/private-contact|NEVER_EXPOSE/);
  const sample=await f.get(raw,'GET',access);
  assert.equal(sample.status,206);assert.equal(sample.headers.get('cache-control'),'private, no-store');assert.equal((await sample.arrayBuffer()).byteLength,3);
  assert.match(await (await f.get('/practice/media/'+rec,'GET',access)).text(),new RegExp(raw));
  assert.equal((await f.get(raw)).status,404);
  assert.equal((await f.withdraw('publisher',1)).status,200);
  for(const [path,method] of [[raw,'GET'],[raw,'HEAD'],['/practice/media/'+rec,'GET']])assert.equal((await f.get(path,method,access)).status,404);
  assert.doesNotMatch(await (await f.get('/practice/media','GET',access)).text(),new RegExp('href="/practice/media/'+rec+'"'));
  const record=await (await f.get(root+'/publisher')).json();
  assert.equal(record.record.cleanup.groups.length,7);
  assert.match(record.events[0].registration.contact,/example.invalid/);assert.equal(record.events[0].proof.contentSha256,'a'.repeat(64));
  assert.equal((await f.get('/api/operations/tasks/rights.publisher')).status,404);
  assert.doesNotMatch(await (await f.get('/api/operations/tasks')).text(),/private-contact/);
  f.state.admin=false;assert.equal((await f.get(root+'/publisher')).status,403);
});

test('cleanup retries address the pinned dependent object, record absence of adapters, and retain newly authorized generations',async()=>{
  const f=fixture();
  await f.post('bowl','register',f.grant('bowl',0));await f.withdraw('bowl',1);
  let rev=2;
  async function apply(op,body,status){
    const res=await f.change('bowl',op,rev,body);const data=await res.json();
    assert.equal(res.status,200,JSON.stringify(data));rev=data.revision;
    if(status)assert.equal(data.cleanupStatus,status);
    return data;
  }
  await apply('inventory',{kind:'copy'},'inventory_failed');
  f.state.inventory=pin=>{
    assert.equal(pin.rightsVersion,1);assert.equal(pin.withdrawnVersion,2);
    return {complete:true,targets:[{assetId:'derivative',objectId:'object',generation:'bytes-v1'}]};
  };
  await apply('inventory',{kind:'copy'},'inventoried');
  await apply('inventory',{kind:'index'},'inventoried');
  await apply('process',{kind:'copy',index:0},'adapter_unavailable');
  let attempts=0,token;
  f.state.adapters.copy={quarantineIfUnreferenced:async p=>{
    assert.equal(p.targetAssetId,'derivative');assert.equal(p.generation,'bytes-v1');
    if(!token)token=p.token;assert.equal(p.token,token);
    attempts++;
    if(attempts===1)throw Error('outcome unknown');
    return {token:p.token,generation:p.generation,receiptId:'checked-v1',status:'quarantined'};
  }};
  await apply('process',{kind:'copy',index:0},'processing');
  assert.equal((await f.post('bowl','register',f.grant('bowl',rev))).status,409);
  await apply('process',{kind:'copy',index:0},'quarantined');
  assert.equal(attempts,2);
  const reg=await (await f.post('bowl','register',f.grant('bowl',rev))).json();rev=reg.revision;
  f.state.adapters.index={quarantineIfUnreferenced:()=>assert.fail('cannot quarantine same reauthorized version')};
  await apply('process',{kind:'index',index:0,withdrawnVersion:2},'retained_newer');
  const info=await (await f.get(root+'/bowl')).json();
  assert.equal(info.record.status,'approved');assert.equal(info.record.rightsVersion,3);
  assert.ok(info.events.some(e=>e.receiptId==='checked-v1'));
  assert.ok(info.events.some(e=>e.activeRightsVersion===3));
});

test('concurrent rights changes use one revision and expired parent rights deny dependent grants',async()=>{
  const f=fixture();
  const a=f.grant('parent',0),b=f.grant('parent',0);b.registration.sourceVersion='alternate';
  const rr=await Promise.all([f.post('parent','register',a),f.post('parent','register',b)]);assert.deepEqual(rr.map(r=>r.status).sort(),[200,409]);
  const expiry=Date.now()+3600000,update=f.grant('parent',1);update.registration.expiresAt=new Date(expiry).toISOString();
  assert.equal((await f.post('parent','register',update)).status,200);
  await f.post('bowl','register',f.grant('bowl',0,['parent']));
  const row=await f.ledger.getCurrent('bowl');assert.ok(evaluateRights(row,'public_display',expiry-1).allowed);assert.equal(evaluateRights(row,'public_display',expiry).allowed,false);
});

test('review dates survive legacy edits and remain independent of expiry, authoritative proof and the six original purposes',async()=>{
  const f=fixture(),id='reviewed',api=root+'/'+id;
  const original=['download','preserve_original','public_display','derive','rag_quote','model_training'];
  const legacy=f.grant(id,0);
  legacy.registration.permissions={};
  // Persist a historical record in the exact pre-reviewOn shape.
  const key='rights.'+id,proof={...legacy.registration.proof,workId:'fixture',contentSha256:'a'.repeat(64)};
  const task={category:'asset-rights',id:key,assetId:id,revision:1,rightsVersion:1,owner:'editor',reviewedBy:'editor',
    status:'approved',updatedAt:0,registration:legacy.registration,proof};
  await f.store.commit({task,event:{op:'register',registration:legacy.registration,proof,at:0,actor:'editor',rightsVersion:1},
    expectedRevision:0,requestId:'fixture-insert',digest:'fixture-digest',result:{}},{actor:{subject:'editor'},revalidate:async()=>{}});
  assert.equal((await (await f.get(api)).json()).record.registration.reviewOn,null);
  const list=()=>f.get(root).then(r=>r.json());
  assert.equal((await list()).rows[0].reviewOn,null);
  assert.match(await (await f.get('/admin/rights')).text(),/复审日待补录/);
  const check=async allowed=>{
    const row=await f.ledger.getCurrent(id);
    assert.deepEqual(original.filter(p=>evaluateRights(row,p).allowed),allowed);
    assert.equal(evaluateRights(row,'redistribution').allowed,false);
  };
  await check([]);
  for(const invalid of ['2030-02-30','2030-2-01',null]){
    const b=f.grant(id,1);b.registration.reviewOn=invalid;
    assert.equal((await f.post(id,'register',b)).status,400);
  }
  for(const [i,purpose] of original.entries()){
    const body=f.grant(id,i+1);
    body.registration.permissions={[purpose]:'allowed'};
    body.registration.reviewOn=i===0?'2000-02-29':'2099-04-12';
    f.state.valid=false;assert.equal((await f.post(id,'register',body)).status,409);
    f.state.valid=true;assert.equal((await f.post(id,'register',body)).status,200);
    await check([purpose]);
    assert.equal((await list()).rows[0].reviewDue,i===0);
  }
  const oldClient=f.grant(id,7);
  assert.equal((await f.post(id,'register',oldClient)).status,200);
  const detail=await (await f.get(api)).json();
  assert.equal(detail.record.registration.reviewOn,'2099-04-12');
  assert.equal(detail.record.registration.expiresAt,null);
  assert.deepEqual(detail.events.slice(0,3).map(e=>e.registration.reviewOn),[undefined,'2000-02-29','2099-04-12']);
  assert.match(await (await f.get('/admin/rights')).text(),/复审日 2099-04-12/);
});
