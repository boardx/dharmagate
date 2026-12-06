import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';

test('garden scopes, revisions, export, stale forms, erasure and default-off routing',async t=>{
  const origin='https://dharmagate.us',db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const identity=createIdentityBoundary({readLegacySession:r=>({user:{id:r.headers.get('cookie')},expires:new Date(Date.now()+60000).toISOString()}),
    lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
  const build=(privateGarden,tenantId='tenant')=>createPrivateStudyApplication({enabled:true,privateGarden,db,identity,tenantId,resolveCitation:()=>null});
  let app=build(true);
  const get=(path,user='one',opts={})=>app.fetch(new Request(origin+path,{...opts,headers:{cookie:user,origin,'sec-fetch-site':'same-origin',...opts.headers}}));
  const path='/study/garden',post=(form,user,opts={})=>get(path,user,{method:'POST',body:new URLSearchParams(form),...opts});
  const fields=async(user='one')=>{
    const html=await(await get(path,user)).text();
    return Object.fromEntries(['workspace','revision'].map(k=>[k,html.match(new RegExp('name="'+k+'" value="([^"]+)"'))[1]]));
  };
  const form={...await fields(),action:'save',theme:'night',motion:'breeze',left:'pine',middle:'stone',right:'pool'};
  const scene=path+'?view=scene';
  assert.equal((await get(scene,'one',{method:'HEAD'})).status,200);
  assert.equal((await get(scene,'one',{method:'POST',body:new URLSearchParams(form)})).status,405);
  assert.equal((await get(scene+'&owner=two')).status,400);
  assert.doesNotMatch(await(await get(scene)).text(),/href="\/study\/world-route"/);
  const own=async(user='one')=>(await(await get('/api/study/export',user)).json()).privateGarden;
  assert.equal((await post(form,'two')).status,403);
  assert.equal((await post(form,'one',{headers:{origin:'https://other.invalid'}})).status,403);
  assert.equal((await post({...form,left:'<script>'})).status,400);
  assert.equal((await post(form)).status,303);assert.equal((await post(form)).status,409);
  assert.equal((await own()).theme,'night');assert.equal(await own('two'),null);
  app=build(true,'second');assert.equal(await own(),null);
  app=build(true);
  assert.equal((await post({...await fields(),action:'clear'})).status,303);
  assert.equal(await own(),null);assert.equal((await post(form)).status,409);
  assert.equal((await post({...form,...await fields()})).status,303);
  app=build(false);assert.equal((await get(scene)).status,404);assert.equal((await get(path)).status,404);assert.equal((await own()).theme,'night');
  await get('/api/study/private-data','one',{method:'DELETE',headers:{'x-dg-study-request':'1','content-type':'application/json'},body:JSON.stringify({confirm:'DELETE_MY_PRIVATE_STUDY'})});
  assert.equal(await own(),null);
});
