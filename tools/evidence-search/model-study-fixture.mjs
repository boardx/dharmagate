import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {createModelStudy,evaluationDigest} from './model-study.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
import {pathToFileURL} from 'node:url';
export async function syntheticStudy(){
  const pin={assetId:'fixture-a',sourceId:'fixture',contentVersion:'v1',sha256:sha('synthetic input')};
  const grant={...pin,status:'approved',rightsVersion:1,expiresAt:null,evidence:{reviewedBy:'fixture',snapshotSha256:sha('synthetic proof')},
    permissions:{public_display:'allowed',model_training:'allowed'}};
  let provenance;
  const model=createModelStudy({ledger:{getCurrent:async()=>grant},readAsset:async()=>pin,readModelProvenance:async()=>provenance});
  const registration=await model.register([pin]);
  const f=await fixture(), prompts=['每天阅读','合成未命中词'];
  const questions=prompts.map((prompt,i)=>({id:'q'+i,promptSha256:sha(prompt),rubricSha256:sha('fixture rubric '+i)}));
  const evaluationSha256=evaluationDigest(questions);
  const rag={kind:'rag',artifactSha256:sha('fixture RAG v1'),evaluationSha256,answers:[]};
  for(const [i,question] of prompts.entries()){
    const result=await f.service.answer({request:f.request,question});
    assert.ok(result.ok);
    rag.answers.push({id:questions[i].id,outputSha256:sha(JSON.stringify(result))});
  }
  const candidate={kind:'candidate',artifactSha256:sha('synthetic comparison artifact'),evaluationSha256,
    answers:questions.map(q=>({id:q.id,outputSha256:sha('fixture output '+q.id)}))};
  provenance={modelSha256:candidate.artifactSha256,datasetStamp:registration.datasetStamp};
  const readGrade=async pin=>{
    const taskId='fixture-'+(pin.artifactSha256===candidate.artifactSha256?'candidate':'rag')+'-'+pin.caseId;
    return {...pin,status:'active',review:{taskId,revision:1,evidenceSha256:sha(taskId+'-synthetic-review')},
      passed:pin.artifactSha256===candidate.artifactSha256||pin.caseId==='q1'};
  };
  const inventory=['checkpoint','adapter','export','endpoint'].map(kind=>({id:kind,kind,modelSha256:candidate.artifactSha256}));
  return {model,grant,pin,registration,provenance,input:{registration,questions,rag,candidate,readGrade},inventory};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const {model,grant,registration,input,inventory}=await syntheticStudy();
  const syntheticComparison=await model.assess(input);
  const tie=await model.assess({...input,readGrade:async p=>({...p,passed:true})});
  grant.status='withdrawn';grant.rightsVersion++;
  const withdrawal=await model.disposition(registration,input.candidate.artifactSha256,inventory);
  console.log(JSON.stringify({scope:'synthetic development fixture; no external model or training',
    baseline:input.rag,questions:input.questions,trainingAudit:registration.entries,
    syntheticComparison,tiedDecision:tie.decision,withdrawal},null,2));
}
