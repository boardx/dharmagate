import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';
import {createStudyAudit} from '../../../iterations-20261029/private-study-ui/access-audit.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';
import {createEvidenceSearchHandler} from '../src/evidence-search/http.mjs';
import {fixture} from './evidence-search-synthetic-fixture.mjs';

const origin='https://dharmagate.us';
test('private study logs only classifications, records access loss, scopes export/deletion and prunes old audit identities',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const secret='fictional-secret-cookie',owner='private_reader@example.invalid',note='SYNTHETIC_PRIVATE_DIARY';
  const subjects=new Map([[secret,owner],['second-session','second-account']]);
  const identity=createIdentityBoundary({
    readLegacySession:req=>subjects.get(req.headers.get('cookie'))&&{user:{id:subjects.get(req.headers.get('cookie'))},expires:new Date(Date.now()+60000).toISOString()},
    lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
  let granted=true;
  const app=createPrivateStudyApplication({enabled:true,identity,db,tenantId:'tenant-test',auditRetentionDays:5,
    resolveCitation:({versionId,segmentKey})=>granted?{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:'a'.repeat(64)}:null});
  const req=(path,body,cookie=secret,method)=>app.fetch(new Request(origin+path,{method:method||(body?'POST':'GET'),
    headers:{cookie,authorization:'Bearer fictional-access-token',origin,'content-type':'application/json','x-dg-study-request':'1'},body:body?JSON.stringify(body):undefined}));
  const body={versionId:'v1',segmentKey:'mn2:1.1',note,bookmarked:true,position:5,expectedRevision:0,requestId:'private-key'};
  assert.equal((await req('/api/study/items',body)).status,200);
  assert.equal((await req('/api/study/items',{...body,owner:'second-account'})).status,400);
  assert.equal((await req('/api/study/export',null,'not-a-session')).status,401);
  assert.equal((await req('/api/study/items?note='+note)).status,400);
  assert.equal((await (await req('/api/study/export')).json()).items[0].note,note);
  assert.deepEqual((await(await req('/api/study/export',null,'second-session')).json()).items,[]);
  granted=false;assert.equal((await(await req('/api/study/items')).json()).items[0].citationAvailable,false);
  assert.equal((await req('/api/study/items',{...body,requestId:'rejected',expectedRevision:1})).status,403);
  const privacy=await(await req('/study/privacy')).text();
  assert.match(privacy,/部分引用权限已失效/);assert.match(privacy,/保留期为 5 天/);assert.ok(!privacy.includes(note));
  assert.doesNotMatch(await(await req('/study/privacy',null,'second-session')).text(),/部分引用权限已失效/);
  assert.equal((await req('/api/study/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},secret,'DELETE')).status,200);
  assert.deepEqual((await(await req('/api/study/export')).json()).items,[]);
  const rows=db.prepare('SELECT * FROM study_access_audit ORDER BY seq').all(),dump=JSON.stringify(rows);
  for(const hidden of [secret,owner,note,'fictional-access-token','mn2:1.1','second-account','private-key','tenant-test'])assert.ok(!dump.includes(hidden));
  assert.ok(rows.some(r=>r.operation==='erase'&&r.outcome==='allowed'));
  assert.ok(rows.some(r=>r.outcome==='unauthenticated'&&r.actor_ref===null));
  db.prepare('UPDATE study_access_audit SET at=0').run();await req('/study/privacy');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM study_access_audit WHERE at=0').get().n,0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM study_audit_aliases WHERE owner='second-account'").get().n,0);
  db.exec('DROP TABLE study_access_audit');assert.equal((await req('/api/study/export')).status,503);
});

test('HTTP discloses the external recipient, binds consent to the question and sends only question and current excerpt aliases',async t=>{
  const transfers=[],db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const {evidenceAudit}=createStudyAudit(db,{tenantId:'dev-model'});
  const provider={processingLocation:'external',recipient:'Test language service',version:'v2',generate:async input=>{
    transfers.push(input);return {claims:[{text:'合成回答',evidence:[{id:input.evidence[0].id,quote:input.evidence[0].text.slice(0,4)}]}]};
  }};
  const f=await fixture({modelProvider:provider,privacyAudit:evidenceAudit});
  const http=createEvidenceSearchHandler({service:f.service,enabled:true});
  const html=await(await http.fetch(new Request(origin+'/resources/search'))).text();assert.match(html,/Test language service/);assert.match(html,/每段最多 360/);
  const question='每天阅读',consent={...f.service.modelDisclosure,question,mode:'keyword',filters:{}};
  const send=(body)=>http.fetch(new Request(origin+'/api/evidence-search/answer',{method:'POST',
    headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json',cookie:'fake-cookie',authorization:'Bearer not-for-provider'},
    body:JSON.stringify(body)}));
  for(const body of [{question},{question,consent:{...consent,recipient:'previous service'}},{question,consent:{...consent,question:'another question'}},{question,filters:{language:'zh'},consent}]){
    assert.equal((await send(body)).status,403);
  }
  assert.equal((await send({question,consent,privateNote:'never send'})).status,400);assert.equal(transfers.length,0);
  const answer=await(await send({question,consent})).json();assert.equal(answer.ok,true);assert.ok(answer.claims[0].evidence[0].citation.sourceURL);
  assert.equal(transfers.length,1);assert.deepEqual(Object.keys(transfers[0]).sort(),['evidence','maxOutputCharacters','question','signal']);
  for(const excerpt of transfers[0].evidence){assert.deepEqual(Object.keys(excerpt).sort(),['id','text']);assert.ok(excerpt.text.length<=360);assert.match(excerpt.id,/^E[1-5]$/);}
  assert.doesNotMatch(JSON.stringify(transfers),/principalId|sourceURL|readURL|rightsRevision|fake-cookie|not-for-provider/);
  const cit=answer.citations[0];f.sources.get(cit.editionId).rights.status='withdrawn';
  const denied=await f.service.validateCitation({request:f.request,citation:cit});assert.equal(denied.status,403);
  const audit=db.prepare('SELECT operation,outcome FROM study_access_audit ORDER BY seq').all();
  assert.deepEqual({...audit.at(-1)},{operation:'citation',outcome:'denied'});assert.ok(audit.some(row=>row.operation==='external_transfer'));assert.ok(!JSON.stringify(audit).includes(question));
  const search=await fixture({semanticProvider:{processingLocation:'external',scopedRetrieval:true,version:'v1',search(){throw Error('unexpected external call');}}});
  assert.equal((await search.service.search({request:search.request,query:question,mode:'hybrid'})).error,'LOCAL_SCOPED_RETRIEVAL_REQUIRED');
});
