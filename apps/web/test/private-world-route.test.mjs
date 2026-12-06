import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';

test('private route is ordered, owner-scoped, exported, removable and protected against stale writes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'private-camp-')),origin='https://dharmagate.us',path='/study/world-route';
  const identity=createIdentityBoundary({readLegacySession:req=>({user:{id:req.headers.get('cookie')},expires:new Date(Date.now()+60000).toISOString()}),
    lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
  let db,app;
  const open=(worldRoutes,tenantId='t')=>{db?.close();db=new DatabaseSync(join(dir,'study.db'));
    app=createPrivateStudyApplication({enabled:true,worldRoutes,tenantId,db,identity,resolveCitation:()=>null});};
  open(true);t.after(async()=>{db.close();await rm(dir,{recursive:true,force:true});});
  const send=(url,body,user='dev-a',opts={})=>app.fetch(new Request(origin+url,{method:opts.method||(body?'POST':'GET'),
    headers:{origin,cookie:user,'sec-fetch-site':'same-origin',...opts.headers},body}));
  const saved=new URLSearchParams({action:'save',revision:'new',workspace:'',stop1:'gallery',stop2:'temple-3',stop3:'',reflection:'private <script> marker'});
  const fields=async user=>{const html=await(await send(path,null,user)).text();return {workspace:html.match(/name="workspace" value="([^"]+)"/)[1],
    revision:html.match(/name="revision" value="([^"]+)"/)[1]};};
  saved.set('workspace',(await fields()).workspace);
  assert.equal((await send(path,saved,'dev-b')).status,403);assert.equal((await send(path,saved)).status,303);
  assert.equal((await send(path,saved)).status,409);open(true);
  assert.match(await(await send(path)).text(),/private &lt;script&gt; marker/);
  assert.doesNotMatch(await(await send(path,null,'dev-b')).text(),/private &lt;script&gt;/);
  const exp=()=>send('/api/study/export').then(r=>r.json());
  assert.deepEqual((await exp()).worldRoutes,[{scene:'DG-28/campus',stops:['gallery','temple-3'],reflection:'private <script> marker'}]);
  open(true,'other');assert.deepEqual((await exp()).worldRoutes,[]);open(true);
  const curr=await fields(),bad=new URLSearchParams(saved);bad.set('revision',curr.revision);bad.set('stop2','gallery');
  assert.equal((await send(path,bad)).status,400);
  assert.equal((await send(path,new URLSearchParams({...curr,action:'clear'}))).status,303);
  assert.equal((await send(path,saved)).status,409);assert.deepEqual((await exp()).worldRoutes,[]);
  saved.set('revision',(await fields()).revision);assert.equal((await send(path,saved)).status,303);
  open(false);assert.equal((await send(path)).status,404);assert.equal((await exp()).worldRoutes.length,1);
  const erase=await send('/api/study/private-data',JSON.stringify({confirm:'DELETE_MY_PRIVATE_STUDY'}),'dev-a',{
    method:'DELETE',headers:{'x-dg-study-request':'1','content-type':'application/json'}});
  assert.equal(erase.status,200);assert.deepEqual((await exp()).worldRoutes,[]);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM study_access_audit').all()),/private <script>|gallery|dev-a/);
});
