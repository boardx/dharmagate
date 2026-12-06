import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';
import {createPublicPortalApplication} from '../src/portal-routes.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';
import {createEvidenceSearchHandler} from '../src/evidence-search/http.mjs';
import {fixture} from './evidence-search-synthetic-fixture.mjs';

test('one portal and audit store reconcile private export/erase, withdrawn reading, citation denial and the consented provider envelope',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const tenantId='synthetic-tenant',origin='https://dharmagate.us';
  const session='fake-cookie-for-first-reader',owner='reader-1@example.invalid',note='SYNTHETIC-NOTE-DO-NOT-SEND';
  const subjects=new Map([[session,owner],['other-cookie','other-user']]);
  const identity=createIdentityBoundary({readLegacySession:req=>{
    const id=subjects.get(req.headers.get('cookie'));
    return id && {user:{id},expires:new Date(Date.now()+120000).toISOString()};
  },lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
  const transfers=[];
  let record;
  const privateStudy=createPrivateStudyApplication({enabled:true,identity,db,tenantId,
    resolveCitation:({versionId,segmentKey})=>record.rights.status==='active' && versionId===record.editionId && segmentKey==='mn2:1.1'?
      {segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:record.sourceSha256}:null,
    readStudySegment:async ({versionId,segmentKey,savedPosition,sourceSha256})=>({
      display:record.rights.status==='active',versionId,segmentKey,savedPosition,sourceSha256,codePointOffset:savedPosition,text:record.text})});
  const f=await fixture({privacyAudit:privateStudy.evidenceAudit,authorizeRequest:async(request,{editionId})=>{
    const a=await identity.resolve(request,tenantId);
    return {allow:a.authenticated,principalId:a.subjectId,revision:'test-1',resourceAuthorized:editionId==='fixture-a'};
  },modelProvider:{processingLocation:'external',recipient:'本机模拟接收方',version:'mock-1',async generate(input){
    transfers.push(input);return {claims:[{text:'合成解释',evidence:[{id:input.evidence[0].id,quote:input.evidence[0].text.slice(0,4)}]}]};
  }}});
  record=f.sources.get('fixture-a');
  const portal=createPublicPortalApplication({privateStudy,evidenceSearch:createEvidenceSearchHandler({enabled:true,service:f.service})});
  const send=(path,body,cookie=session,method=body?'POST':'GET')=>portal.fetch(new Request(origin+path,{method,
    headers:{origin,cookie,authorization:'Bearer SYNTHETIC-AUTH','sec-fetch-site':'same-origin','x-dg-study-request':'1','x-dg-evidence-request':'1',
      'content-type':'application/json'},body:body?JSON.stringify(body):undefined}));
  const item={versionId:record.editionId,segmentKey:'mn2:1.1',position:3,note,bookmarked:true,expectedRevision:0,requestId:'study-request-private'};
  const saved=await send('/api/study/items',item);assert.equal(saved.status,200);const {id}=await saved.json(),link='/study/resume/'+id;
  assert.equal((await send(link)).status,200);
  const question='每天阅读',answer='/api/evidence-search/answer';
  assert.match(await(await send('/resources/search')).text(),/本机模拟接收方/);
  assert.equal((await send(answer,{question})).status,403);assert.equal(transfers.length,0);
  const consent={...f.service.modelDisclosure,question,mode:'keyword',filters:{}};
  const reply=await send(answer,{question,consent});assert.equal(reply.status,200);const result=await reply.json();
  assert.equal(result.citations[0].editionId,record.editionId);assert.equal(transfers.length,1);
  const [out]=transfers;assert.deepEqual(Object.keys(out).sort(),['evidence','maxOutputCharacters','question','signal']);
  assert.equal(out.question,question);assert.deepEqual(out.evidence,[{id:'E1',text:record.text}]);
  record.rights.status='withdrawn';
  const mine=await send(link),theirs=await send(link,null,'other-cookie');assert.equal(mine.status,404);assert.equal(theirs.status,404);
  assert.equal(await mine.text(),await theirs.text());
  assert.equal((await send('/api/evidence-search/citation',{citation:result.citations[0]})).status,403);
  assert.match(await(await send('/study/privacy')).text(),/本人保存的引用当前不可读/);
  assert.doesNotMatch(await(await send('/study/privacy',null,'other-cookie')).text(),/本人保存的引用当前不可读/);
  const exported=await(await send('/api/study/export')).json();assert.equal(exported.items[0].note,note);
  assert.deepEqual((await(await send('/api/study/export',null,'other-cookie')).json()).items,[]);
  assert.equal((await send('/api/study/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},session,'DELETE')).status,200);
  assert.deepEqual((await(await send('/api/study/export')).json()).items,[]);
  const audit=db.prepare('SELECT * FROM study_access_audit ORDER BY seq').all();
  assert.deepEqual(audit.filter(r=>r.operation==='external_transfer').map(r=>r.outcome),['pending','allowed']);
  assert.ok(audit.some(r=>r.operation==='study_resume'&&r.outcome==='unavailable_reference'));
  assert.ok(audit.some(r=>r.operation==='citation'&&r.outcome==='denied'));
  assert.ok(audit.some(r=>r.operation==='erase'&&r.outcome==='allowed'));
  const logs=JSON.stringify(audit),wire=JSON.stringify(out);
  for(const value of [session,owner,note,'SYNTHETIC-AUTH',id,item.requestId,tenantId,record.sourceURL]){
    assert.ok(!logs.includes(value));assert.ok(!wire.includes(value));
  }
  assert.ok(!logs.includes(question));assert.ok(!logs.includes(record.text));
});
