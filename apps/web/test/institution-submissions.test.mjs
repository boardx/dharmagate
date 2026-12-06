import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouter} from '../src/create-router.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';

const origin='https://dharmagate.us',base='/api/operations/tasks';
const proof={versionId:'fixture-proof',locator:'clause-1'},hash='a'.repeat(64);
function fixture() {
  const store=createMemoryOperationsStore();
  const state={subject:'member',now:Date.parse('2026-11-29T10:00Z'),permissions:{metadata_index:'allowed',preserve_original:'allowed'},
    rightsVersion:1,proofHash:hash,ledgerHash:hash};
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,clock:()=>state.now,
    authorize:async(request,{action})=>{
      if(!state.subject)return null;
      const admin=state.subject==='reviewer';
      return {subject:state.subject,allowed:admin||action!=='operations.review',scope:admin?'all':'own',sessionRevision:'r1',expiresAt:state.now+60000};
    },
    readEvidence:async ref=>({...ref,published:true,current:true,actions:{read:true},contentSha256:state.proofHash,workId:'proof-work'}),
    rightsLedger:{getCurrent:async assetId=>({assetId,status:'approved',evidence:{snapshotSha256:state.ledgerHash,reviewedBy:'fixture-only'},
      rightsVersion:state.rightsVersion,permissions:state.permissions,expiresAt:null})}});
  const router=createRouter({fetch:async()=>new Response('delegated')},'home',{operationsWorkbench:app});
  const get=(path,method='GET')=>router.fetch(new Request(origin+path,{method}));
  const post=(path,body)=>router.fetch(new Request(origin+path,{method:'POST',headers:{origin,'sec-fetch-site':'same-origin',
    'x-dg-operations':'1','content-type':'application/json'},body:JSON.stringify(body)}));
  const input=(mode='metadata')=>({title:'机构书目 '+mode,category:'institution',description:'题名和版本说明',requestId:'submit-'+mode,
    evidence:proof,institution:{name:'fixture institution',mode,assetId:'source-1',reviewOn:'2027-03-01',agreement:'按季复核',
    ...(mode==='link'?{sourceUrl:'https://example.invalid/catalogue/1'}:{})}});
  return {state,get,post,input};
}
const decision=revision=>({status:'resolved',requestId:'approve-'+revision,expectedRevision:revision,reason:'核对所附证明',
  institutionReview:{proof,agreement:'按季核对版本及权利',reviewOn:'2027-03-01'}});

test('member route submits each kind with private proof references, owner scope, idempotency and no uploads',async()=>{
  const f=fixture();
  f.state.subject=null;
  assert.equal((await f.get('/institutions/submit')).status,401);
  f.state.subject='member';
  const page=await f.get('/institutions/submit');
  assert.equal(page.status,200);
  const html=await page.text();
  for(const mode of ['metadata','link','fulltext'])assert.ok(html.includes('value="'+mode+'"'));
  assert.doesNotMatch(html,/type="file"/);
  assert.equal((await f.get('/other')).status,200);
  const script=await (await f.get('/_dharmagate/operations/institution.js')).text();
  assert.doesNotThrow(()=>new Function(script));
  for(const mode of ['metadata','link','fulltext']){
    const input=f.input(mode);
    const res=await f.post(base,input);assert.equal(res.status,201);
    const task=await res.json();
    const again=await (await f.post(base,input)).json();assert.equal(again.id,task.id);assert.equal(again.idempotent,true);
    const mine=await (await f.get(base+'/'+task.id)).json();
    assert.equal(mine.task.institution.mode,mode);assert.equal(mine.sourceAccessGranted,false);
    assert.equal(mine.events[0].institutionReview.proof.contentSha256,hash);
    f.state.subject='other';assert.equal((await f.get(base+'/'+task.id)).status,404);
    assert.doesNotMatch(await (await f.get('/institutions/submit')).text(),new RegExp(task.id));
    f.state.subject='member';assert.match(await (await f.get('/institutions/submit')).text(),new RegExp(task.id));
  }
  const input=f.input('fulltext');input.institution.fullText='raw body';
  assert.equal((await f.post(base,input)).status,400);
  const link=f.input('link');link.institution.sourceUrl='javascript:void(0)';
  assert.equal((await f.post(base,link)).status,400);
});

for (const mode of ['metadata','link','fulltext']) test('independent '+mode+' reviews pin current rights and surface scheduled and rights-change re-review',async()=>{
  const f=fixture(),create=await (await f.post(base,f.input(mode))).json();
  const route=base+'/'+create.id,review=route+'/review';
  const triage={status:'triaged',reason:'登记',requestId:'assign',expectedRevision:1};
  assert.equal((await f.post(review,triage)).status,403);
  f.state.subject='reviewer';
  assert.equal((await f.post(review,triage)).status,200);
  const approve=decision(2);
  const required=mode==='fulltext'?'preserve_original':'metadata_index';
  f.state.permissions[required]='deny';assert.equal((await f.post(review,approve)).status,409);
  f.state.permissions[required]='allowed';if(mode!=='fulltext')f.state.permissions.preserve_original='deny';f.state.ledgerHash='b'.repeat(64);assert.equal((await f.post(review,approve)).status,409);
  f.state.ledgerHash=hash;assert.equal((await f.post(review,approve)).status,200);
  assert.equal((await (await f.post(review,approve)).json()).idempotent,true);
  let data=await (await f.get(route)).json();
  assert.equal(data.institutionReviewState,'current');assert.equal(data.task.institution.approval.rightsVersion,1);
  assert.equal(data.sourceAccessGranted,false);assert.equal(data.events[2].institutionReview.agreement,'按季核对版本及权利');
  f.state.now=Date.parse('2027-03-01T00:00Z');assert.equal((await (await f.get(route)).json()).institutionReviewState,'due');
  f.state.now=Date.parse('2026-12-01T00:00Z');f.state.rightsVersion=2;
  assert.match(await (await f.get('/admin/workbench')).text(),/权利变更，需复审/);
  assert.equal((await f.post(review,{...triage,requestId:'reopen',expectedRevision:3})).status,200);
  assert.equal((await f.post(review,decision(4))).status,200);
  data=await (await f.get(route)).json();
  assert.equal(data.events[3].institutionReview.trigger,'rights_changed');
  assert.equal(data.events[3].institutionReview.previousApproval.rightsVersion,1);
  assert.equal(data.events[4].institutionReview.rights.rightsVersion,2);
  assert.equal(data.institutionReviewState,'current');
});

test('unreadable or private proof cannot enter the application through a submitter reference',async()=>{
  const store=createMemoryOperationsStore();
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,
    authorize:async()=>({allowed:true,subject:'member',sessionRevision:'one',scope:'own',expiresAt:Date.now()+60000}),
    readEvidence:async()=>({current:true,published:false,actions:{read:false},privateOriginal:'PRIVATE_CANARY'})});
  const r=await app.fetch(new Request(origin+base,{method:'POST',headers:{origin,'content-type':'application/json',
    'x-dg-operations':'1','sec-fetch-site':'same-origin'},body:JSON.stringify(fixture().input())}));
  assert.equal(r.status,409);assert.doesNotMatch(await r.text(),/PRIVATE_CANARY/);
  assert.deepEqual(await store.list({owner:'member'}),[]);
});
