import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startStewardPreview} from '../../../tools/cloud-practice/steward-preview.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {stewardStatement} from '../src/earth/steward-page.mjs';

import {createAdminCsrf} from '../src/resource-admin-csrf.mjs';
const tokens=()=>createAdminCsrf(crypto.getRandomValues(new Uint8Array(32)));
const getToken=html=>html.match(/name="requestId" value="([^"]+)"/)[1];
const origin='https://dharmagate.us';
function form(path,statement,requestId,headers={}){
  return new Request(origin+path,{method:'POST',headers:{origin,'sec-fetch-site':'same-origin',...headers},
    body:new URLSearchParams({statement,requestId})});
}
test('each language retains its site, separates validation errors and offers a retry for a failed write',async()=>{
  for(const [id,lang] of [['DG-01','zh'],['DG-28','en']]){
    const path='/monastery/earth/sites/'+id+'/steward?lang='+lang;
    const store=createMemoryOperationsStore();
    const commit=store.commit;let failure=true;store.commit=async(...args)=>{if(failure)throw Error('private DB details');return commit(...args);};
    const actor={allowed:true,subject:'apply',sessionRevision:'s1',scope:'own',expiresAt:Date.now()+60000};
    const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,readEvidence:()=>null,stewardFormTokens:await tokens(),authorize:()=>actor});
    const host=createMonasteryEntry({fetch:req=>app.fetch(req).then(r=>r||new Response(null,{status:404}))},{enabled:true});
    const html=await (await host.fetch(new Request(origin+path.replace('/steward?','?')))).text();
    assert.ok(html.includes('href="'+path+'"'));
    const response=await host.fetch(new Request(origin+path));
    assert.equal(response.headers.get('referrer-policy'),'same-origin');
    const page=await response.text();
    assert.match(page,new RegExp(id));assert.match(page,/20.*1000/);
    assert.ok(page.indexOf(lang==='en'?'operations team reviews':'运营人员会')<page.indexOf('<textarea'));
    const key=getToken(page),observed=new Set();
    for(const value of ['  ','x'.repeat(19),'x'.repeat(1001)]){
      const r=await host.fetch(form(path,value,key));assert.equal(r.status,422);
      const error=await r.text();observed.add(error.match(/role="alert">([^<]+)/)[1]);
      assert.ok(error.includes('aria-invalid="true"'));assert.match(error,new RegExp('lang="'+(lang==='en'?'en':'zh-CN')+'"'));
    }
    assert.equal(observed.size,3);
    const statement='<draft>🙂'.repeat(4);
    const failed=await host.fetch(form(path,statement,key));assert.equal(failed.status,503);
    const text=await failed.text();assert.match(text,/&lt;draft&gt;/);assert.doesNotMatch(text,/private DB details/);
    assert.match(text,lang==='en'?/Retry shortly/:/稍后重试/);
    assert.equal((await host.fetch(form(path,statement,key,{origin:'https://elsewhere.invalid'}))).status,403);
    failure=false;assert.equal((await host.fetch(form(path,statement,key))).status,303);
    const saved=(await store.list({category:'steward'}))[0];assert.equal(saved.siteId,id);assert.equal(saved.owner,'apply');assert.equal(saved.statement,statement);
    assert.deepEqual(await store.list({}),[]);
    assert.equal((await app.fetch(new Request(origin+'/api/operations/tasks/'+saved.id))).status,404);
  }
  assert.equal(stewardStatement(' '+ '🙂'.repeat(20)+' ').statement.length,40);
  assert.equal(stewardStatement('x'.repeat(1000)).statement.length,1000);
});

test('loopback SQLite binding retains location across login, successful submission and a process restart',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-steward-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const database=join(dir,'dev.sqlite'),path='/monastery/earth/sites/DG-28/steward?lang=en';
  async function check(restart){
    const app=await startStewardPreview({fixtureAccounts:true,database});
    try{
      const guest=await fetch(app.origin+path);assert.equal(guest.status,401);
      const page=await guest.text();assert.match(page,/href="\/en\/login" target="_blank"/);assert.ok(page.includes('href="'+path+'"'));
      const headers={origin:app.origin,'sec-fetch-site':'same-origin'};
      const signed=await fetch(app.origin+'/en/login',{method:'POST',headers});
      headers.cookie=signed.headers.get('set-cookie').split(';')[0];
      const res=await fetch(app.origin+path,{headers});assert.equal(res.status,200);
      if(!restart){
        const body=await res.text();assert.match(body,/Nalanda/i);
        const key=body.match(/name="requestId" value="([^"]+)"/)[1];
        const saved=await fetch(app.origin+path,{method:'POST',headers,redirect:'manual',
          body:new URLSearchParams({statement:'I can verify sources and updates for this location.',requestId:key})});
        assert.equal(saved.status,303);assert.equal(saved.headers.get('location'),path);
      }else assert.match(await res.text(),/awaiting review/);
      const second=await fetch(app.origin+path.replace('DG-28','DG-02'),{headers});
      assert.match(await second.text(),/<textarea/);
    }finally{await app.close();}
  }
  await check(false);await check(true);
});

test('a private draft is bound to the opening account, session revision and site',async()=>{
  const store=createMemoryOperationsStore(),actor={allowed:true,subject:'first',sessionRevision:'s1',scope:'own',expiresAt:Date.now()+60000};
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,authorize:()=>actor,stewardFormTokens:await tokens()});
  const path='/monastery/earth/sites/DG-01/steward?lang=en';
  const key=getToken(await (await app.fetch(new Request(origin+path))).text()),statement='My private application for the first account.';
  for(const [subject,revision,site] of [['second','s1','DG-01'],['first','s2','DG-01'],['first','s1','DG-28']]){
    Object.assign(actor,{subject,sessionRevision:revision});
    const rejected=await app.fetch(form(path.replace('DG-01',site),statement,key));
    assert.equal(rejected.status,403);const html=await rejected.text();
    assert.ok(html.includes('This form is no longer valid'));assert.ok(!html.includes(statement));
    assert.deepEqual(await store.list({category:'steward'}),[]);
  }
  const result=await app.fetch(form(path,statement,key));assert.equal(result.status,303);
});

test('simultaneous submissions and reviewed repeat submissions read the sole durable decision',async()=>{
  const store=createMemoryOperationsStore(),app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,
    stewardFormTokens:await tokens(),authorize:(request,{action})=>{
      const reviewer=request.headers.get('x-fixture-role')==='reviewer';
      return {allowed:action!=='operations.review'||reviewer,subject:reviewer?'staff':'applicant',scope:reviewer?'all':'own',sessionRevision:'s1',expiresAt:Date.now()+60000};
    }});
  for(const [site,status] of [['DG-01','approved'],['DG-28','rejected']]){
    const path='/monastery/earth/sites/'+site+'/steward?lang=en';
    const keys=await Promise.all([1,2].map(async()=>getToken(await(await app.fetch(new Request(origin+path))).text())));
    const send=key=>app.fetch(form(path,'My maintenance plan for this location.',key));
    assert.deepEqual((await Promise.all(keys.map(send))).map(r=>r.status),[303,303]);
    const [task]=(await store.list({category:'steward'})).filter(t=>t.siteId===site);
    assert.equal((await store.events(task.id)).length,1);
    const decision=(as,requestId,choice=status)=>app.fetch(new Request(origin+'/api/operations/stewards/'+task.id+'/review',{method:'POST',
      headers:{origin,'sec-fetch-site':'same-origin','x-dg-operations':'1','x-fixture-role':as,'content-type':'application/json'},
      body:JSON.stringify({status:choice,requestId,expectedRevision:1})}));
    assert.equal((await decision('guest','attempt')).status,403);
    assert.equal((await decision('reviewer',site)).status,200);
    assert.equal((await decision('reviewer',site)).status,200);
    assert.equal((await decision('reviewer',site+'-other',status==='approved'?'rejected':'approved')).status,409);
    assert.equal((await send(keys[0])).status,303);
    const html=await(await app.fetch(new Request(origin+path))).text();
    assert.ok(html.includes(status==='approved'?'has been approved':'was not approved'));assert.ok(!html.includes(task.statement));
    assert.equal((await store.events(task.id)).length,2);
  }
});

test('private queue revalidates the reviewer after reading and preserves the selected site on retry',async()=>{
  const store=createMemoryOperationsStore(),actor={allowed:true,subject:'staff',sessionRevision:'s1',scope:'all',expiresAt:Date.now()+60000};
  const queue='/admin/stewards?site=DG-01',app=createOperationsWorkbench({
    enabled:true,allowSyntheticStore:true,store,stewardFormTokens:await tokens(),authorize:()=>actor,
  });
  const get=path=>app.fetch(new Request(origin+path));
  assert.equal((await get(queue+'&site=DG-28')).status,400);
  const empty=await get(queue);assert.equal(empty.status,200);assert.ok((await empty.text()).includes('当前页没有待审申请'));
  store.stewardQueue=async()=>{throw Error('confidential query detail');};
  const failed=await get(queue);assert.equal(failed.status,503);
  const error=await failed.text();assert.ok(error.includes('href="'+queue+'"'));assert.ok(!error.includes('confidential'));
  store.stewardQueue=async()=>{
    actor.subject='replacement';
    return {groups:[],rows:[{statement:'private application from before the change'}]};
  };
  const changed=await get(queue);assert.equal(changed.status,403);
  assert.ok(!(await changed.text()).includes('private application'));
});

test('status projection contains only known site IDs, counts and oldest times and rejects a different reviewer session',async()=>{
  const store=createMemoryOperationsStore();
  store.stewardQueue=async({details})=>{
    assert.equal(details,false);
    return {groups:[
      {siteId:'DG-01',count:3,oldest:1000,statement:'private reason',owner:'private owner'},
      {siteId:'UNKNOWN',count:1,oldest:2000},
    ],rows:[]};
  };
  const actor={allowed:true,subject:'staff1',scope:'all',sessionRevision:'s1',expiresAt:Date.now()+60000};
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,authorize:()=>actor,stewardFormTokens:await tokens()});
  const get=(url,headers)=>app.fetch(new Request(origin+url,{headers}));
  const home=await(await get('/admin/stewards')).text();
  assert.doesNotMatch(home,/private reason|private owner|UNKNOWN|<blockquote/);
  const view=home.match(/data-view="([^"]+)"/)[1],url='/api/operations/stewards/status';
  assert.deepEqual(await(await get(url,{'x-dg-steward-view':view})).json(),{sites:[{siteId:'DG-01',count:3,oldest:1000}]});
  actor.subject='staff2';
  const changed=await get(url,{'x-dg-steward-view':view});
  assert.equal(changed.status,403);assert.deepEqual(await changed.json(),{error:'ACTION_DENIED'});
  actor.allowed=false;
  assert.equal((await get(url)).status,403);
});

test('map return survives a language change and submission, and a read-only account gets a reason',async()=>{
  let maySubmit=false;
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store:createMemoryOperationsStore(),
    stewardFormTokens:await tokens(),authorize:(_request,{action})=>({allowed:action!=='operations.submit'||maySubmit,
      subject:'member',sessionRevision:'same',scope:'own',expiresAt:Date.now()+60000})});
  const path='/monastery/earth/sites/DG-01/steward?lang=en&from=map&focus=list&mapState=11223344556677889900aabb&point=wannian&region=asia&view=text&returnTo=https://outside.invalid';
  const denied=await app.fetch(new Request(origin+path));assert.equal(denied.status,403);
  const blocked=await denied.text();assert.match(blocked,/This account cannot apply/);assert.doesNotMatch(blocked,/<textarea|outside\.invalid/);
  maySubmit=true;
  const html=await (await app.fetch(new Request(origin+path))).text();
  const href=pattern=>new URL(html.match(pattern)[1].replaceAll('&amp;','&'),origin);
  const map=href(/data-map-return href="([^"]+)"/),chinese=href(/hreflang="zh" href="([^"]+)"/);
  assert.equal(map.pathname,'/preview/globe');assert.equal(map.searchParams.get('site'),'DG-01');assert.equal(chinese.searchParams.get('lang'),'zh');
  const saved=await app.fetch(form(path,'I can check the source record for this site.',getToken(html)));
  assert.equal(saved.status,303);
  for(const target of [map,chinese,new URL(saved.headers.get('location'),origin)]){
    for(const [key,value] of Object.entries({focus:'list',mapState:'11223344556677889900aabb',point:'wannian',region:'asia',view:'text'}))
      assert.equal(target.searchParams.get(key),value);
    assert.equal(target.searchParams.has('returnTo'),false);
  }
  maySubmit=false;const state=await app.fetch(new Request(origin+path));
  assert.equal(state.status,200);assert.match(await state.text(),/awaiting review/);
});
