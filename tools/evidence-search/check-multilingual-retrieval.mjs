// Per-language development evaluation through the public search HTTP handler.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createEvidenceSearch,createLexicalRepository,sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {createPhraseSearch} from '../../apps/web/src/evidence-search/phrase-search.mjs';
import {selectSearchModes} from '../../apps/web/src/evidence-search/select-mode.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';

const output=process.argv[2];if(!output)throw Error('Usage: node check-multilingual-retrieval.mjs OUTPUT_DIR');
const source=await readFile(new URL('./multilingual-query-set.json',import.meta.url),'utf8');
const {scope,records:inputs,queries,withoutReference}=JSON.parse(source);
const corpusHash=await sha256(source),origin='https://dharmagate.us',byId=new Map(inputs.map(r=>[r.id,r]));
assert.equal(byId.size,inputs.length);
const records=await Promise.all(inputs.map(async row=>{
  if(row.kind==='machine-translation')assert.equal(byId.get(row.source)?.kind,'original');
  else assert.ok(['original','catalogue-title'].includes(row.kind));
  const path='/explore/research/dev-multilingual/'+row.id,hash=await sha256(row.text);
  return {...row,editionId:row.id,segmentId:'p1',collection:row.kind==='catalogue-title'?'bibliographic-metadata':'offline-fixture',version:'multilingual-dev-v1',sourceCommit:corpusHash.slice(0,40),
    sourceSha256:hash,segmentSha256:hash,materialType:row.kind==='machine-translation'?row.kind:'research',
    locator:row.catalogueId??row.id+' p1',sourceURL:row.sourceURL??origin+path,readURL:path+'#p1',
    rights:{status:'active',revision:'local-fixture-only',display:true,search:true,embedding:false,rag:false}};
}));
let currentReads=0;
const indexed=new Map(records.map(r=>[r.editionId,r]));
const common={records,revision:corpusHash,async readCurrent({editionId,segmentId}){
  currentReads++;const r=indexed.get(editionId);return segmentId===r?.segmentId?structuredClone(r):null;
}};
const authorizeRequest=async()=>({allow:true,principalId:'offline',revision:'1',resourceAuthorized:true});
const lexical=createEvidenceSearch({enabled:true,authorizeRequest,repository:createLexicalRepository(common)});
const service=selectSearchModes(lexical,createPhraseSearch({...common,authorizeRequest,scope:{unit:'local-fixture'}}));
const search=createEvidenceSearchHandler({enabled:true,service});
const report={scope,corpusHash,indexVersion:common.revision,cutoff:3,
  fallbackPolicy:'评测驱动先提交连续原句；仅在零命中时用相同语种和类型筛选重新提交原查询的关键词检索。没有跨语种推断。',
  costBasis:'本进程实测 HTTP JSON 正文字节、当前来源读取次数、耗时。未配置外部服务；无可归属供应商金额。',
  withoutReference,languages:[]};
for(const language of new Set(queries.map(q=>q.language))){
  const results=[],cost={attempts:0,currentReads:0,inputBytes:0,outputBytes:0,elapsedMs:0,externalCalls:0,billedAmount:null};
  for(const q of queries.filter(q=>q.language===language)){
    for(const id of q.gold)assert.equal(byId.get(id)?.language,language);
    const attempts=[];let ranked=[];
    for(const mode of ['phrase','keyword']){
      const input=JSON.stringify({query:q.query,filters:{language,...(q.kind?{materialType:q.kind}:{})},mode,limit:3});
      const before=currentReads,start=performance.now();
      const response=await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers:{
        origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:input}));
      const output=await response.text();assert.equal(response.status,200,output);
      const meter={currentReads:currentReads-before,inputBytes:Buffer.byteLength(input),outputBytes:Buffer.byteLength(output),elapsedMs:performance.now()-start};
      ranked=JSON.parse(output).items.map(hit=>{
        const id=hit.citation.editionId,record=byId.get(id);
        assert.equal(hit.language,language);assert.equal(hit.citation.segmentSha256,indexed.get(id).segmentSha256);
        assert.equal(hit.materialType,record.kind==='machine-translation'?record.kind:'research');
        if(q.kind)assert.equal(hit.materialType,q.kind);
        return {id,kind:record.kind,translatedFrom:record.source??null,segment:hit.citation.segmentId,...(record.sourceURL?{sourceURL:hit.citation.sourceURL,catalogueId:record.catalogueId,catalogueURL:record.catalogueURL??record.sourceURL}:{})};
      });
      attempts.push({mode,ranked,...meter});cost.attempts++;
      for(const k of Object.keys(meter))cost[k]+=meter[k];
      if(ranked.length)break;
    }
    const found=ranked.filter(row=>q.gold.includes(row.id)).length;
    results.push({...q,attempts,recallAt3:q.gold.length?found/q.gold.length:null,precisionAmongReturned:ranked.length?found/ranked.length:null,
      correctEmpty:q.gold.length?null:ranked.length===0});
  }
  const positives=results.filter(q=>q.gold.length),negatives=results.filter(q=>!q.gold.length);
  report.languages.push({language,positives:positives.length,negatives:negatives.length,
    macroRecallAt3:positives.reduce((n,q)=>n+q.recallAt3,0)/positives.length,correctEmpty:negatives.filter(q=>q.correctEmpty).length,
    fallbackQueries:results.filter(q=>q.attempts.length>1).length,misses:positives.filter(q=>q.recallAt3<1).map(q=>q.query),cost,results});
}
await mkdir(output,{recursive:true});
await writeFile(join(output,'languages.json'),JSON.stringify(report,null,2)+'\n');
for(const l of report.languages){
  assert.equal(l.negatives,l.correctEmpty,l.language);
  assert.ok(l.results.some(q=>q.attempts.length===2&&q.recallAt3===1),l.language);
  console.log(l.language,JSON.stringify({positive:l.positives,recall:l.macroRecallAt3,empty:l.correctEmpty,fallbacks:l.fallbackQueries,misses:l.misses,cost:l.cost}));
}
