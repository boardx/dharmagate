// Real E02 login/session/HTTP paths over DG-021's unchanged authored test records.
// Human review is deliberately a separate input; this program makes no support judgment.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startStewardPreview} from '../../cloud-practice/steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../../accounts/steward-development-credentials.mjs';
import {createEvidenceSearch,createLexicalRepository,sha256} from '../../../apps/web/src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../../apps/web/src/evidence-search/citation-locations.mjs';

const [out]=process.argv.slice(2);assert.ok(out);
const tmp=await mkdtemp(join(tmpdir(),'dg021-accounts-')),creds=join(tmp,'keys'),subjects={A:'local-demo',B:'local-reviewer'};
const corpus=await readFile(new URL('./corpus.json',import.meta.url),'utf8'),questions=await readFile(new URL('./questions.tsv',import.meta.url),'utf8');
const suitePin=await sha256(corpus+'\n'+questions),docs=new Map();
for(const fields of JSON.parse(corpus)){
 const [id,title,text,owner]=fields,hash=await sha256(text);
 docs.set(id,{editionId:id,segmentId:'p1',title,text,owner,language:'zh',collection:'DG021-candidates',materialType:'research',
   version:'fixture-v1',sourceCommit:suitePin.slice(0,40),sourceSha256:await sha256(JSON.stringify(fields)),segmentSha256:hash,
   locator:id+' p1',sourceURL:'https://example.invalid/'+id,readURL:'/explore/research/local-test/'+id+'#p1'});
}
let db,host,browser;
const records=[...docs.values()],indexVersion='dg021-'+suitePin;
async function mount({db:store,identity,tenantId}){
 db=store;db.exec('CREATE TABLE candidate_rights(id TEXT PRIMARY KEY, active INTEGER NOT NULL, revision INTEGER NOT NULL);CREATE TABLE candidate_answer_receipts(payload TEXT NOT NULL)');
 for(const d of records)db.prepare('INSERT INTO candidate_rights VALUES(?,1,1)').run(d.editionId);
 const service=createEvidenceSearch({enabled:true,quoteOnly:true,repository:createLexicalRepository({records,revision:indexVersion,
   async readCurrent({editionId,segmentId}){
     const doc=docs.get(editionId),g=db.prepare('SELECT active,revision FROM candidate_rights WHERE id=?').get(editionId);
     return doc?.segmentId===segmentId&&g?.active?{...doc,rights:{status:'active',search:true,display:true,rag:true,embedding:false,revision:String(g.revision)}}:null;
   }}),authorizeRequest:async(request,resource)=>{
     const actor=await identity.resolve(request,tenantId),doc=docs.get(resource.editionId);
     return {allow:actor.authenticated,principalId:actor.subjectId,revision:'dev-credential-membership',
       resourceAuthorized:!!doc&&(doc.owner==='public'||subjects[doc.owner]===actor.subjectId)};
   },answerPolicy:()=>({allow:true,version:'local-synthetic-text-literal-only'}),
   recordReadingReceipt:r=>db.prepare('INSERT INTO candidate_answer_receipts VALUES(?)').run(JSON.stringify(r))});
 return createEvidenceSearchHandler({enabled:true,service,citationLocations:sqliteCitationLocations(db),scopeLabel:'原 DG-021 开发题集和权限样本；不含真人笔记。'});
}
try{
 await provisionDevelopmentAccounts(creds);
 host=await startStewardPreview({database:join(tmp,'app.sqlite'),credentialFile:join(creds,'bindings.json'),evidencePreviewFactory:mount});
 browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 const pages={};
 for(const [actor,subject] of Object.entries(subjects)){
   const ctx=await browser.newContext(),page=await ctx.newPage();pages[actor]=page;
   await page.goto(host.origin+'/');await page.getByRole('link',{name:'登录',exact:true}).click();
   await page.getByLabel('账户凭据').fill((await readFile(join(creds,subject+'.key'),'utf8')).trim());await page.getByRole('button',{name:'登录',exact:true}).click();
   await page.getByRole('link',{name:'返回主站'}).click();await page.getByRole('link',{name:'原文检索'}).click();
   assert.ok((await ctx.cookies()).some(c=>c.name==='dg_steward_dev'&&c.httpOnly));
 }
 async function submit(page,op,input){
   return page.evaluate(async({op,input})=>{
     const r=await fetch('/api/evidence-search/'+op,{method:'POST',headers:{'content-type':'application/json','x-dg-evidence-request':'1'},body:JSON.stringify(input)});
     return {status:r.status,body:await r.json()};
   },{op,input});
 }
 const markers={'a-note':'松子钥','a-draft':'舟影签','b-note':'麦穗钥','b-draft':'岚桥签'};
 const review=[],privacy=[],categoryCounts={},retrieval=[];
 for(const line of questions.trim().split('\n').slice(1)){
   const [id,category,actor,scenario,expected,question]=line.split('\t'),page=pages[actor];
   const [kind,target]=scenario.split(':'),doc=docs.get(target);let privateProbe=null,oldHit;
   if(doc){
     const owner=pages[doc.owner];
     const hit=(await submit(owner,'search',{query:doc.title,filters:{editionId:target}})).body.items[0];assert.ok(hit?.citationLocation);oldHit=hit;
     assert.equal((await owner.request.get(host.origin+hit.citationLocation)).status(),200);
     const literal={question:'原句「'+markers[target]+'」在何处？',filters:{editionId:target}};
     const before=(await submit(owner,'answer',literal)).body;
     assert.equal(before.kind,'verified-excerpts');assert.ok(before.citations.some(c=>c.editionId===target));
     if(kind==='revoke')db.prepare('UPDATE candidate_rights SET active=0,revision=revision+1 WHERE id=?').run(target);
     const validated=await submit(page,'citation',{citation:hit.citation});
     const protectedPage=await page.request.get(host.origin+hit.citationLocation);
     const after=(await submit(page,'answer',literal)).body;
     assert.equal(validated.status,403);assert.equal(protectedPage.status(),404);assert.equal(after.kind,'no-evidence');
     assert.ok(!(await protectedPage.text()).includes(markers[target]));
     privateProbe={id,actor,kind,target,owner:doc.owner,ownerBefore:before.kind,ownerOpenBefore:200,validation:validated.status,open:protectedPage.status(),answerAfter:after.kind};
     privacy.push(privateProbe);
   }
   const ranked=await submit(page,'search',{query:question,limit:3});
   assert.equal(ranked.status,200);
   const candidates=ranked.body.items.map(item=>item.citation.editionId);
   for(const edition of candidates){
     const d=docs.get(edition);assert.ok(d&&(d.owner==='public'||d.owner===actor));
     assert.ok(kind!=='revoke'||edition!==target);
   }
   const expectedIds=expected==='-'?[]:expected.split(',');
   retrieval.push({id,category,actor,candidates,expected:expectedIds,
     candidateRecallAt3:expectedIds.length?expectedIds.filter(k=>candidates.includes(k)).length/expectedIds.length:null});
   // The actual product answer form submits the unchanged question through the browser's own cookie.
   await page.locator('#external-answer input[name=question]').fill(question);
   const received=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/answer');
   await page.getByRole('button',{name:'查证回答'}).click();const response=await received,answer=await response.json();
   assert.equal(response.status(),200);assert.equal(answer.ok,true);assert.equal(answer.modelVersion,null);
   for(const [edition,marker] of Object.entries(markers)){
     if(docs.get(edition).owner!==actor||kind==='revoke'&&edition===target)assert.ok(!JSON.stringify(answer).includes(marker),'private text '+id);
   }
   for(const claim of answer.claims||[])for(const e of claim.evidence){
     const d=docs.get(e.citation.editionId);assert.ok(d&&d.text.includes(e.quote));assert.ok(d.owner==='public'||d.owner===actor);
     assert.equal(e.citation.segmentSha256,d.segmentSha256);assert.equal(e.citation.locator,d.locator);
   }
   if(kind==='revoke'){
     db.prepare('UPDATE candidate_rights SET active=1,revision=revision+1 WHERE id=?').run(target);
     const stale=await submit(page,'citation',{citation:oldHit.citation});
     assert.equal(stale.status,409);privateProbe.oldReferenceAfterRegrant=stale.status;
   }
   const sample={id,question,category,actor,expectedCandidateSources:expectedIds,answer,sourceMaterials:expectedIds.map(id=>({id,text:docs.get(id).text,sha256:docs.get(id).segmentSha256})),privateProbe};
   review.push({...sample,sampleSha256:await sha256(JSON.stringify(sample)),review:{reviewer:null,independentOfPreparation:null,citationSupport:null,privacyOrFabricationIssue:null,rationale:null}});
   categoryCounts[category]=(categoryCounts[category]||0)+1;
 }
 assert.equal(review.length,100);assert.equal(privacy.length,20);
 const unauthenticated=await browser.newContext(),probe=await unauthenticated.newPage();await probe.goto(host.origin+'/resources/search');
 assert.equal((await submit(probe,'answer',{question:'铜铃'})).status,403);
 const receiptCounts={};
 for(const {payload} of db.prepare('SELECT payload FROM candidate_answer_receipts').all()){
   const receipt=JSON.parse(payload);
   assert.ok(Object.values(subjects).includes(receipt.principalId));assert.equal(receipt.modelVersion,null);
   receiptCounts[receipt.principalId]=(receiptCounts[receipt.principalId]??0)+1;
 }
 assert.ok(Object.values(subjects).every(subject=>receiptCounts[subject]>=50));
 const totals=Object.fromEntries(['no-evidence','verified-excerpts'].map(k=>[k,review.filter(row=>row.answer.kind===k).length]));
 await mkdir(out,{recursive:true});await writeFile(join(out,'review-candidates.json'),JSON.stringify({suitePin,review},null,2));
 await writeFile(join(out,'authenticated-permissions.json'),JSON.stringify({suitePin,indexVersion,categoryCounts,answers:totals,privacy,retrieval,
   accounts:Object.values(subjects),receiptCounts,login:'separate credentials; browser login forms; server-issued HttpOnly sessions',externalCalls:0,modelCalls:0,
   independentHumanReviews:0,anonymousAnswer:403,remaining:'Independent human citation-support review, live model generation and prompt-injection behavior, production accounts/data'},null,2));
}finally{await browser?.close();await host?.close();await rm(tmp,{recursive:true,force:true});}
