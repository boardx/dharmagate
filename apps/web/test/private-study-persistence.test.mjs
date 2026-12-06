import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';
import {createPublicPortalApplication} from '../src/portal-routes.mjs';
import {createRouter} from '../src/create-router.mjs';

const origin='https://dharmagate.us';
const note={versionId:'mn2-pli-ms',segmentKey:'mn2:1.1',position:42,note:'私人反思',bookmarked:true,expectedRevision:0,requestId:'attempt-1'};
const sessions=new Map([['alice-session','alice'],['bob-session','bob']]);
function fixture(t,{readStudySegment}={}) {
  const dir=mkdtempSync(join(tmpdir(),'dg-study-'));
  let db,router,sourceHash='a'.repeat(64),tenant='one',duringRead;
  const identity=createIdentityBoundary({readLegacySession(request){
    const id=sessions.get(request.headers.get('cookie'));
    return id && {user:{id},expires:new Date(Date.now()+60000).toISOString()};
  },lookupMembership(subjectId,tenantId){return {subjectId,tenantId,role:'member'};}});
  function open(){
    db?.close();
    db=new DatabaseSync(join(dir,'study.db'));
    const privateStudy=createPrivateStudyApplication({enabled:true,db,identity,tenantId:tenant,readStudySegment,
      async resolveCitation({versionId,segmentKey}) {
        duringRead?.();
        return sourceHash && versionId===note.versionId && segmentKey===note.segmentKey
          ?{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:sourceHash,raw:'不应保存或导出'}:null;
      }});
    const portal=createPublicPortalApplication({privateStudy});
    router=createRouter({async fetch(req){return await portal.fetch(req)||new Response('retained');}},'home',{privateStudy});
  }
  open();
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  async function send(path,body,{session='alice-session',method,headers={},raw}={}) {
    const res=await router.fetch(new Request(origin+path,{method:method||(body?'POST':'GET'),
      headers:{cookie:session,origin,'x-dg-study-request':'1','content-type':'application/json',...headers},
      body:raw??(body && JSON.stringify(body))}));
    return {status:res.status,location:res.headers.get('location'),data:res.headers.get('content-type')?.includes('application/json')?await res.json():await res.text()};
  }
  return {send,open,setTenant(value){tenant=value;open();},setSource(value){sourceHash=value;},onRead(fn){duringRead=fn;}};
}
test('study uses authenticated page and durable owner-scoped writes, retries and revisions',async t=>{
  const f=fixture(t);
  assert.equal((await f.send('/study')).status,200);
  assert.equal((await f.send('/study/client.js',null,{session:'untrusted'})).status,401);
  const [a,b]=await Promise.all([f.send('/api/study/items',note),f.send('/api/study/items',note)]);
  assert.equal(a.status,200);assert.deepEqual(a,b);
  assert.equal((await f.send('/api/study/items',{...note,note:'changed'})).status,409);
  assert.equal((await f.send('/api/study/items',{...note,requestId:'attempt-2'})).status,409);
  f.open();
  const [restored]=(await f.send('/api/study/items')).data.items;
  assert.equal(restored.position,42);assert.equal(restored.note,note.note);assert.equal(restored.citationAvailable,true);
  assert.equal(restored.citation.raw,undefined);
  const edit={...note,note:'修订',requestId:'attempt-3',expectedRevision:1};
  assert.equal((await f.send('/api/study/items',edit)).data.revision,2);
  assert.deepEqual((await f.send('/api/study/items',null,{session:'bob-session'})).data.items,[]);
  f.setTenant('two');assert.deepEqual((await f.send('/api/study/items')).data.items,[]);
});
test('withdrawal and replacement hide obsolete reference while signed-in owner can export and erase only their records',async t=>{
  const f=fixture(t),bob={session:'bob-session'};
  await f.send('/api/study/items',note);
  await f.send('/api/study/items',note,bob);
  const report={versionId:note.versionId,segmentKey:note.segmentKey,category:'rights',complaint:'请复核此段',requestId:'report1'};
  assert.deepEqual(await f.send('/api/study/reports',report),await f.send('/api/study/reports',report));
  for (const hash of ['b'.repeat(64),null]) {
    f.setSource(hash);
    const [item]=(await f.send('/api/study/items')).data.items;
    assert.equal(item.citationAvailable,false);assert.equal(item.citation,null);assert.equal(item.note,note.note);
    assert.ok([403,409].includes((await f.send('/api/study/items',{...note,expectedRevision:1,requestId:'change'})).status));
  }
  const exported=(await f.send('/api/study/export')).data;
  assert.equal(exported.reports.length,1);assert.equal(exported.sourceTextIncluded,false);assert.equal(exported.items[0].citation,undefined);
  assert.equal((await f.send('/api/study/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},{method:'DELETE'})).data.deleted,true);
  assert.equal((await f.send('/api/study/export')).data.reports.length,0);
  assert.equal((await f.send('/api/study/items')).data.items.length,0);
  assert.equal((await f.send('/api/study/items',null,bob)).data.items.length,1);
});
test('write validation, session expiry during lookup and opt-in routing preserve privacy',async t=>{
  const f=fixture(t);
  assert.equal((await f.send('/api/study/items',note,{headers:{origin:'https://example.org'}})).status,403);
  assert.equal((await f.send('/api/study/items',{...note,owner:'bob'})).status,400);
  assert.equal((await f.send('/api/study/items',note,{raw:'x'.repeat(17000)})).status,413);
  f.onRead(()=>sessions.delete('alice-session'));
  try{assert.equal((await f.send('/api/study/items',note)).status,401);}
  finally{sessions.set('alice-session','alice');}
  assert.equal((await f.send('/api/study/export')).data.items.length,0);
  const retained=createRouter({fetch:()=>new Response('original')},'home');
  assert.equal(await (await retained.fetch(new Request(origin+'/study'))).text(),'original');
  assert.equal((await createPrivateStudyApplication().fetch(new Request(origin+'/api/study/items'))).status,503);
});

test('practice portal exposes the study link only when its authenticated application serves the destination',async()=>{
  const {createPublicPortalApplication}=await import('../src/portal-routes.mjs');
  const configured={enabled:true,fetch:r=>new URL(r.url).pathname==='/study'?new Response('session required',{status:401}):null};
  const request=path=>new Request(origin+path);
  assert.doesNotMatch(await(await createPublicPortalApplication().fetch(request('/zh/practice'))).text(),/href="\/study"/);
  const app=createPublicPortalApplication({privateStudy:configured});
  assert.match(await(await app.fetch(request('/zh/practice'))).text(),/href="\/study"/);
  assert.equal((await app.fetch(request('/study'))).status,401);
});

test('each optional learning path can be skipped, exited or privately submitted through the actual portal',async t=>{
  const f=fixture(t),portal=(await f.send('/zh/practice')).data;
  const paths=[...portal.matchAll(/href="(\/study\/practice-feedback\/[a-z-]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(paths).size,3);
  assert.equal((portal.match(/跳过练习，直接反思/g)||[]).length,3);
  assert.equal((portal.match(/结束本条路径/g)||[]).length,3);
  assert.match(portal,/感到不适时可直接结束/);
  const getForm=async(path,session='alice-session')=>{
    const page=await f.send(path,null,{session});
    assert.equal(page.status,200);assert.match(page.data,/仅本人可见/);
    return Object.fromEntries([...page.data.matchAll(/name="(requestId|formOwner)" value="([^"]+)"/g)].map(m=>[m[1],m[2]]));
  };
  const submit=(path,fields,session='alice-session',extra={})=>f.send(path,{},{
    method:'POST',raw:new URLSearchParams(fields).toString(),session,headers:{
      'content-type':'application/x-www-form-urlencoded','sec-fetch-site':'same-origin',...extra}});
  for (const path of paths) await getForm(path);
  assert.deepEqual((await f.send('/api/study/export')).data.practiceFeedback,[]);
  assert.equal((await f.send(paths[0],null,{session:'unknown'})).status,401);
  const path=paths[1],fields={...await getForm(path),choice:'unsure',comment:'<私人反馈>'};
  assert.equal((await submit(path,fields,'bob-session')).status,409);
  assert.equal((await submit(path,fields,'alice-session',{origin:'https://example.org'})).status,403);
  assert.equal((await submit(path,{...fields,choice:'score-100'})).status,400);
  const results=await Promise.all([submit(path,fields),submit(path,fields)]);
  assert.equal(results[0].status,303);assert.equal(results[0].location,results[1].location);
  assert.equal((await submit(path,{...fields,comment:'另一次'})).status,409);
  f.open();
  const receipt=await f.send(results[0].location);
  assert.match(receipt.data,/已保存/);assert.match(receipt.data,/&lt;私人反馈&gt;/);
  assert.equal((await f.send(results[0].location,null,{session:'bob-session'})).status,404);
  const [feedback]=(await f.send('/api/study/export')).data.practiceFeedback;
  assert.equal(feedback.path,'quiet-pause');assert.equal(feedback.comment,fields.comment);
  const untouched=await getForm(paths[2]);
  await f.send('/api/study/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},{method:'DELETE'});
  assert.deepEqual((await f.send('/api/study/export')).data.practiceFeedback,[]);
  assert.equal((await f.send(results[0].location)).status,404);
  assert.equal((await submit(paths[2],{...untouched,choice:'helpful'})).status,409);
});

test('saved locations require a current matching reader, owner and page scope',async t=>{
  let calls=0, drift=false;
  const f=fixture(t,{readStudySegment:async ({versionId,segmentKey,savedPosition,sourceSha256})=>({
    versionId,segmentKey,savedPosition,sourceSha256,display:true,
    codePointOffset:1,text:drift && ++calls===2?'changed':'<𠮷五>'
  })});
  const {data:page}=await f.send('/study');
  const workspace=page.match(/data-study-workspace="([a-f0-9-]{36})"/)[1];
  const headers={'x-dg-study-workspace':workspace};
  assert.equal((await f.send('/api/study/items',note,{session:'bob-session',headers})).status,403);
  const {data:{id}}=await f.send('/api/study/items',note,{headers});
  const url='/study/resume/'+id;
  const result=await f.send(url);
  assert.equal(result.status,200);
  assert.match(result.data,/&lt;<mark[^>]+>𠮷<\/mark>五&gt;/);
  assert.ok(!result.data.includes(note.note));
  assert.equal((await f.send(url,null,{session:'bob-session'})).status,404);
  drift=true;
  assert.equal((await f.send(url)).status,404);
  drift=false;f.setSource('b'.repeat(64));
  assert.equal((await f.send(url)).status,404);
});

test('scene report pin rejects changed source bytes before creating a private report',async t=>{
  const f=fixture(t);
  const report={versionId:note.versionId,segmentKey:note.segmentKey,complaint:'合成问题',category:'typo',requestId:'scene-report',expectedSourceSha256:'a'.repeat(64)};
  f.setSource('b'.repeat(64));assert.equal((await f.send('/api/study/reports',report)).status,409);
  assert.deepEqual((await f.send('/api/study/reports')).data.reports,[]);
  f.setSource('a'.repeat(64));assert.equal((await f.send('/api/study/reports',report)).status,200);
});

test('two legacy accounts can export only their own private text on the normal route',async t=>{
  const f=fixture(t);
  const callers=[['alice-session','Synthetic first owner note'],['bob-session','Synthetic second owner note']];
  for(const [session,text] of callers){
    assert.equal((await f.send('/api/study/items',{...note,note:text},{session})).status,200);
  }
  for(const [session,text] of callers){
    const other=callers.find(([key])=>key!==session)[1];
    const result=await f.send('/api/study/export',null,{session});
    assert.equal(result.status,200);assert.deepEqual(result.data.items.map(item=>item.note),[text]);
    assert.ok(!JSON.stringify(result.data).includes(other));
  }
  assert.equal((await f.send('/api/study/export',null,{session:''})).status,401);
});
