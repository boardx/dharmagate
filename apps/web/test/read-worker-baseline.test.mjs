import assert from 'node:assert/strict';
import test from 'node:test';
import {readBaseline} from '../ops/read-worker-baseline.mjs';
const scope={account:'local-demo',worker:'sample',since:'2026-01-01T00:00:00Z',asOf:'2026-01-01T01:00:00Z'};
const base='https://api.cloudflare.com/client/v4/accounts/local-demo/workers/scripts/sample';
function get(path,result){return {method:'GET',url:base+path,status:200,capturedAt:'2026-01-01T00:30:00Z',body:{success:true,result}};}
const deployment=get('/deployments?page=1',{deployments:[{id:'local-rollout',strategy:'percentage',versions:[
  {version_id:'local-old',percentage:80},{version_id:'local-new',percentage:20}]}]});
function version(id){return get('/versions/'+id,{id,resources:{bindings:[
  {name:'DB',type:'d1',id:'fixture-db'},{name:'ROOM',type:'durable_object_namespace',namespace_id:'fixture-ns',class_name:'Room'},
  {name:'TOKEN',type:'secret_text',text:'fixture-hidden'},{name:'SETTINGS',type:'json',json:{key:'fixture-hidden'}}],
  script_runtime:{migration_tag:'test-migration'}}});}
test('split deployment, exact per-version bindings and migration tag are retained locally',()=>{
  const r=readBaseline(scope,[deployment,version('local-old'),version('local-new')]);
  assert.equal(r.status,'observed');assert.deepEqual(r.versions.map(v=>v.percentage),[80,20]);
  assert.equal(r.versions[0].bindings.entries[0].identifiers.id,'fixture-db');
  assert.equal(r.versions[1].migrationTag,'test-migration');assert.ok(!JSON.stringify(r).includes('fixture-hidden'));
});
test('version observations alone, latest history on page two, out-of-scope reads and stale checks cannot identify active traffic',()=>{
  for(const extra of [null,{...deployment,method:'POST'},{...deployment,url:base+'/deployments?page=2'},
    {...deployment,url:base.replace('local-demo','different')+'/deployments'},{...deployment,capturedAt:'2025-01-01T00:00:00Z'}]){
    const result=readBaseline(scope,[version('local-old'),...(extra?[extra]:[])]);
    assert.equal(result.status,'unknown');assert.equal(result.activeDeployment,null);
  }
});
test('partially described, missing and mismatched bindings stay unknown',()=>{
  const record=version('local-old');record.body.result.resources={bindings:[{type:'d1',name:'no-id'},{type:'assets',name:'STATIC'},
    {type:'constructor',name:'EXTRA',opaque:'fixture-hidden'}]};
  const result=readBaseline(scope,[deployment,record]);
  assert.equal(result.status,'partial');assert.equal(result.versions[0].bindings.status,'partial');
  assert.equal(result.versions[0].migrationTag,null);assert.equal(result.versions[1].versionReadback,null);
  assert.ok(!JSON.stringify(result).includes('fixture-hidden'));
  assert.equal(readBaseline(scope,[deployment,version('local-old'),version('local-old')]).versions[0].versionReadback,null);
});

test('previous deployment is read from the same capture, including reused and split versions after rollback',()=>{
  const d=structuredClone(deployment);
  const prior={id:'prior-rollout',strategy:'percentage',versions:[
    {version_id:'local-new',percentage:30},{version_id:'prior-only',percentage:70}]};
  const ignored={...prior,id:'older-still',versions:[{version_id:'unused',percentage:100}]};
  d.body.result.deployments.push(prior,ignored);
  const receipts=[d,version('local-old'),version('local-new'),version('prior-only')];
  receipts[3].body.result.resources.bindings[0].id='prior-db';
  const r=readBaseline(scope,receipts);
  assert.equal(r.status,'observed');assert.equal(r.previousDeploymentStatus,'observed');
  assert.equal(r.previousDeployment.id,prior.id);
  assert.deepEqual(r.previousDeployment.versions.map(v=>[v.id,v.percentage]),[['local-new',30],['prior-only',70]]);
  assert.equal(r.previousDeployment.versions[1].bindings.entries[0].identifiers.id,'prior-db');
  assert.deepEqual(r.versionComparisons.find(c=>c.previousVersion==='prior-only').changedBindingDescriptors,['DB']);
  assert.ok(!JSON.stringify(r.previousDeployment).includes('fixture-hidden'));
  const partial=readBaseline(scope,receipts.slice(0,3));
  assert.equal(partial.status,'observed');assert.equal(partial.previousDeploymentStatus,'partial');
  assert.equal(partial.previousDeployment.versions[1].versionReadback,null);
  for(const item of [null,{...prior,id:'local-rollout'},{...prior,versions:[]}]){
    d.body.result.deployments[1]=item;
    const missing=readBaseline(scope,receipts);
    assert.equal(missing.previousDeploymentStatus,'unknown');
    assert.equal(missing.previousDeployment,null);
  }
});

test('only a matching scoped route-detail GET can establish the owner of the exact pattern',()=>{
  const route={zone:'zone-a',id:'route-a',pattern:'example.invalid/map/*'};
  const url='https://api.cloudflare.com/client/v4/zones/zone-a/workers/routes/route-a';
  const check=(receipt)=>readBaseline({...scope,route},[deployment,receipt]).route.status;
  const receipt={...get('',{id:route.id,pattern:route.pattern,script:scope.worker}),url};
  assert.equal(check(receipt),'assigned-to-worker');
  for(const [script,status] of [['other','assigned-to-other-worker'],[null,'unassigned'],[undefined,'unknown']]){
    assert.equal(check({...receipt,body:{success:true,result:{...receipt.body.result,script}}}),status);
  }
  for(const changed of [{url:url.replace('zone-a','zone-b')},{method:'POST'},
    {body:{success:true,result:{...receipt.body.result,pattern:'another.invalid/*'}}},{url:url+'?page=1'}]){
    assert.equal(check({...receipt,...changed}),'unknown');
  }
});

test('an impossible capture date cannot establish a deployment or binding readback',()=>{
  const march={...scope,since:'2026-03-01T00:00:00Z',asOf:'2026-03-04T00:00:00Z'};
  const capturedAt='2026-03-02T00:30:00.123456Z';
  const d={...deployment,capturedAt};
  const v={...version('local-old'),capturedAt};
  const impossible='2026-02-30T00:30:00Z';
  assert.equal(readBaseline(march,[{...d,capturedAt:impossible}]).activeDeployment,null);
  const observed=readBaseline(march,[d,{...v,capturedAt:impossible}]);
  assert.equal(observed.activeDeployment.id,'local-rollout');
  assert.equal(observed.versions[0].bindings.status,'unknown');
  assert.equal(observed.versions[0].migrationTag,null);
  assert.equal(readBaseline(march,[d,v]).versions[0].versionReadback,capturedAt);
  assert.throws(()=>readBaseline({...march,since:impossible},[]),/observation window/);
});

test('whitespace placeholders do not identify a binding, migration or active deployment',()=>{
  const missing=version('local-old');
  missing.body.result.resources.bindings[0].id='  ';
  missing.body.result.resources.script_runtime.migration_tag='  ';
  const result=readBaseline(scope,[deployment,missing,version('local-new')]);
  assert.equal(result.status,'partial');
  assert.equal(result.versions[0].bindings.entries[0].status,'unknown');
  assert.equal(result.versions[0].migrationTag,null);
  const malformed=structuredClone(deployment);
  malformed.body.result.deployments[0].id=' ';
  assert.equal(readBaseline(scope,[malformed]).activeDeployment,null);
});

test('a newer unsuccessful receipt for the same route supersedes stale ownership evidence',()=>{
  const route={zone:'zone-1',id:'route-1',pattern:'example.invalid/earth/*'};
  const url='https://api.cloudflare.com/client/v4/zones/zone-1/workers/routes/route-1';
  const prior={...get('',{id:route.id,pattern:route.pattern,script:scope.worker}),url};
  const read=(...captures)=>readBaseline({...scope,route},captures).route;
  for(const status of [403,404,503]){
    const later={...prior,status,body:{success:false},capturedAt:'2026-01-01T00:45:00Z'};
    for(const order of [[prior,later],[later,prior]]){
      assert.equal(read(...order).status,'unknown');
      assert.equal(read(...order).script,null);
    }
    assert.equal(read(prior,{...later,url:url+'-another'}).status,'assigned-to-worker');
    assert.equal(read(prior,{...later,capturedAt:'2026-01-01T00:15:00Z'}).status,'assigned-to-worker');
  }
});

test('latest failed deployment or detail read only invalidates that endpoint',()=>{
  const missing=r=>({...r,status:404,capturedAt:'2026-01-01T00:45:00Z',body:{success:false}});
  const old=version('local-old'),current=version('local-new');
  assert.equal(readBaseline(scope,[deployment,missing(deployment),old,current]).activeDeployment,null);
  const report=readBaseline(scope,[deployment,old,current,missing(old)]);
  assert.equal(report.activeDeployment.id,'local-rollout');
  assert.deepEqual(report.versions.map(v=>v.bindings.status),['unknown','listed']);
});
