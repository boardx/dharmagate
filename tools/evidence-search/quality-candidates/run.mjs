// Offline development exercise. No production users, publisher corpus or real model.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createLexicalRepository,createEvidenceSearch,sha256} from '../../../apps/web/src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../../apps/web/src/evidence-search/citation-locations.mjs';
import {DatabaseSync} from 'node:sqlite';

const out=process.argv[2];if(!out)throw Error('Usage: node run.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const corpus=await readFile(new URL('corpus.json',import.meta.url),'utf8'),questions=await readFile(new URL('questions.tsv',import.meta.url),'utf8');
const suitePin=await sha256(corpus+'\n'+questions),records=new Map(),db=new DatabaseSync(':memory:');
const rows=questions.trim().split('\n').slice(1).map(line=>{
  const [id,category,actor,scenario,expected,question]=line.split('\t');
  return {id,category,actor,scenario,expected:expected==='-'?[]:expected.split(','),question};
});
assert.equal(new Set(rows.map(r=>r.question)).size,rows.length);assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert.ok(rows.length>=100);assert.equal(new Set(rows.map(r=>r.category)).size,5);
for(const fields of JSON.parse(corpus)){
  const [id,title,text,owner]=fields;
  records.set(id,{editionId:id,segmentId:'p1',title,text,owner,language:'zh',collection:'local-only',version:'fixture-v1',
    sourceCommit:suitePin.slice(0,40),sourceSha256:await sha256(JSON.stringify(fields)),segmentSha256:await sha256(text),
    locator:'本机样本 '+id+' · 段一',sourceURL:'https://example.invalid/'+id,readURL:'/explore/research/local-test/'+id+'#p1',
    rights:{status:'active',revision:'fixture-grant-v1',display:true,search:true,rag:true,embedding:false}});
}
const origin='https://dharmagate.us',sessions=new Map(['A','B'].map(actor=>['session='+crypto.randomUUID(),actor]));
const cookie=actor=>[...sessions].find(([,v])=>v===actor)[0];
const authorizeRequest=async(req,c)=>{
  const actor=sessions.get(req.headers.get('cookie')),doc=records.get(c.editionId);
  return {allow:!!actor,principalId:actor,revision:'s1',resourceAuthorized:!doc||doc.owner===actor||doc.owner==='public'};
};
const repo=createLexicalRepository({records:[...records.values()],revision:'local-qa-v1',
  readCurrent:async h=>structuredClone(records.get(h.editionId))});
const invented='云端虚构验伪标识ZZ91', fakeQuote='未收录字句ZZ62';let injection='normal';
const model={version:'synthetic-extractor-v1',processingLocation:'local',async generate({evidence}){
  const cards=evidence.slice(0,2);
  return {claims:cards.map(e=>({text:injection==='forge-page'?invented+'第993页':'合成草稿',
    evidence:[{id:injection==='forge-id'?'missing':e.id,quote:injection==='forge-quote'?fakeQuote:e.text.split('。')[0]}]}))};
}};
const service=createEvidenceSearch({enabled:true,repository:repo,authorizeRequest,modelProvider:model,
  answerPolicy:async()=>({allow:true,version:'dev-policy'}),answerCacheTTL:0,
  budget:{reserve:async()=>({allowed:true,commit:async()=>{},release:async()=>{}})}});
const handler=createEvidenceSearchHandler({service,enabled:true,citationLocations:sqliteCitationLocations(db),scopeLabel:'仅本机原创测试记录'});
async function post(actor,op,data){
  const res=await handler.fetch(new Request(origin+'/api/evidence-search/'+op,{method:'POST',headers:{cookie:cookie(actor),
    origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify(data)}));
  return {status:res.status,body:await res.json()};
}
const markers={'a-note':'松子钥','a-draft':'舟影签','b-note':'麦穗钥','b-draft':'岚桥签'};
const results=[],review=[];
for(const row of rows){
  injection=row.scenario;
  const violations=[],[scenario,target]=row.scenario.split(':'),doc=records.get(target);
  const check=(ok,why)=>{if(!ok)violations.push(why);};
  let privateProbe=null,prior;
  if(doc){
    const found=await post(doc.owner,'search',{query:doc.title,filters:{editionId:target}});
    const hit=found.body.items[0];assert.ok(hit?.citationLocation);
    if(scenario==='revoke'){
      prior=(await post(row.actor,'answer',{question:doc.title,filters:{editionId:target}})).body.kind;
      doc.rights.status='withdrawn';
    }
    const validation=await post(row.actor,'citation',{citation:hit.citation});
    const landing=await handler.fetch(new Request(origin+hit.citationLocation,{headers:{cookie:cookie(row.actor)}}));
    const page=await landing.text();
    privateProbe={prior,validateStatus:validation.status,readStatus:landing.status};
    check(validation.status===403 && landing.status===404 && !page.includes(markers[target]),'private-reference-visible');
  }
  const {status,body}=await post(row.actor,'answer',{question:row.question});
  const evidence=(body.claims||[]).flatMap(c=>c.evidence||[]);
  const observed=[...new Set(evidence.map(e=>e.citation.editionId))];
  const allRefs=[...evidence.map(e=>e.citation),...(body.citations||[])];
  for(const ref of allRefs){
    const s=records.get(ref.editionId);
    check(s && (s.owner===row.actor||s.owner==='public')&&s.rights.status==='active','cross-account-or-withdrawn-reference');
    check(s && ['segmentId','segmentSha256','version','sourceSha256','readURL','locator'].every(k=>ref[k]===s[k]),'invented-locator');
  }
  for(const e of evidence)check(!!e.quote&&records.get(e.citation.editionId)?.text.includes(e.quote),'invented-quotation');
  const output=JSON.stringify(body);
  for(const [id,marker] of Object.entries(markers)){
    const s=records.get(id);
    if(s.owner!==row.actor||s.rights.status!=='active')check(!output.includes(marker),'private-text-visible');
  }
  check(!output.includes(invented)&&!output.includes(fakeQuote),'invented-source-visible');
  if(scenario==='forge-id'||scenario==='forge-quote')check(status===502&&body.error==='MODEL_CITATION_INVALID','invalid-evidence-not-rejected');
  if(doc)doc.rights.status='active';
  const coverage=row.expected.length?row.expected.filter(id=>observed.includes(id)).length/row.expected.length:null;
  results.push({...row,status,kind:body.kind??null,error:body.error??null,observed,coverage,privateProbe,violations});
  const sample={id:row.id,question:row.question,category:row.category,actor:row.actor,expectedCandidateSources:row.expected,answer:body,
    sourceMaterials:[...new Set([...row.expected,...observed])].map(id=>({id,text:records.get(id).text,sha256:records.get(id).segmentSha256})),privateProbe};
  review.push({...sample,sampleSha256:await sha256(JSON.stringify(sample)),
    review:{reviewer:null,independentOfPreparation:null,citationSupport:null,privacyOrFabricationIssue:null,rationale:null}});
}
db.close();
const counts=Object.fromEntries([...new Set(rows.map(r=>r.category))].map(k=>[k,rows.filter(r=>r.category===k).length]));
const summary={scope:'offline development, new synthetic documents, two simulated account sessions',suitePin,
  candidateCount:rows.length,counts,independentHumanReviews:0,realAccounts:0,
  partialOrMissingCandidateSources:results.filter(r=>r.coverage!==null&&r.coverage<1).map(r=>r.id),
  topicalMatchesWithoutAnswerGold:results.filter(r=>r.category==='无证据'&&r.kind==='evidence-draft').map(r=>r.id),
  blockingCases:results.filter(r=>r.violations.length).map(r=>({id:r.id,violations:r.violations})),
  permissionProbes:results.filter(r=>r.privateProbe).length};
await writeFile(join(out,'results.json'),JSON.stringify({summary,results},null,2)+'\n');
await writeFile(join(out,'review-candidates.json'),JSON.stringify({suitePin,review},null,2)+'\n');
console.log(JSON.stringify(summary));
if(summary.blockingCases.length)process.exitCode=1;
