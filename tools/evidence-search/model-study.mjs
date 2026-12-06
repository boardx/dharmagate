import {createHash} from 'node:crypto';
import {evaluateRights} from '../../apps/web/src/rights-policy.mjs';

const digest = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const reject = code => {throw Error(code);};

// Receives trusted host readers at construction. The comparison accepts pins, never source bodies or weights.
export function createModelStudy({readAsset, readModelProvenance, ledger, clock=Date.now}) {
  if (typeof readAsset!=='function' || typeof readModelProvenance!=='function' || typeof ledger?.getCurrent!=='function') reject('CURRENT_AUTHORITY_REQUIRED');

  async function audit(pins) {
    if (!Array.isArray(pins) || !pins.length || pins.length>5000 || new Set(pins.map(p=>p.assetId)).size!==pins.length)
      reject('INVALID_DATASET');
    const receipt=[];
    for (const p of pins) {
      if (!id(p.assetId)||!id(p.sourceId)||!id(p.contentVersion)||!digest(p.sha256)) reject('INVALID_SOURCE_PIN');
      const asset=await readAsset(p.assetId), grant=await ledger.getCurrent(p.assetId);
      if (asset?.assetId!==p.assetId || asset.sourceId!==p.sourceId || asset.contentVersion!==p.contentVersion ||
          asset.sha256!==p.sha256 || (asset.actions!=null && asset.actions.training!==true) ||
          grant?.assetId!==p.assetId || grant.sourceId!==p.sourceId || grant.contentVersion!==p.contentVersion ||
          grant.sha256!==p.sha256 || !evaluateRights(grant,'model_training',clock()).allowed)
        reject('TRAINING_RIGHTS_UNAVAILABLE');
      if (grant.dependencyStamp!=null && typeof grant.dependencyStamp!=='string') reject('INVALID_DEPENDENCY_STAMP');
      receipt.push([p.assetId,p.sourceId,p.contentVersion,p.sha256,grant.rightsVersion,
        grant.evidence.snapshotSha256,grant.dependencyStamp??null]);
    }
    receipt.sort(([a],[b])=>a<b?-1:a>b?1:0);
    return {stamp:hash(receipt),entries:receipt.map(([assetId,sourceId,contentVersion,sha256,rightsVersion,proofSha256,dependencyStamp])=>
      ({assetId,sourceId,contentVersion,sha256,rightsVersion,proofSha256,dependencyStamp}))};
  }
  async function bound(modelSha256,stamp) {
    if(!digest(modelSha256)||!digest(stamp))return false;
    const record=await readModelProvenance(modelSha256);
    // Older authorities return only the current pin pair. If the authority
    // supplies a lifecycle state, only an active binding can attest lineage.
    return record?.modelSha256===modelSha256 && record.datasetStamp===stamp &&
      (!Object.hasOwn(record,'status')||record.status==='active');
  }
  return {
    async register(pins) {
      const frozen=structuredClone(pins);
      const {stamp,entries}=await audit(frozen);
      if ((await audit(frozen)).stamp!==stamp) reject('DATASET_CHANGED');
      return {datasetStamp:stamp,entries,pins:frozen.map(({assetId,sourceId,contentVersion,sha256})=>({assetId,sourceId,contentVersion,sha256}))};
    },
    async assess({registration,questions,rag,candidate,readGrade}) {
      try {
        const reg=structuredClone(registration);
        const ragRun=structuredClone(rag), candidateRun=structuredClone(candidate), questionSet=structuredClone(questions);
        const artifact=candidateRun?.artifactSha256;
        const current=async()=>await bound(artifact,reg?.datasetStamp) && (await audit(reg.pins)).stamp===reg.datasetStamp;
        if (!await current()) return {decision:'hold',reason:'dataset-changed'};
        const comparison=await compare(questionSet,ragRun,candidateRun,readGrade);
        // A reviewer may withdraw or correct an earlier grade while later cases are being read.
        const checked=await compare(questionSet,ragRun,candidateRun,readGrade);
        if(checked.gradeSetSha256!==comparison.gradeSetSha256)return {decision:'hold',reason:'grades-changed'};
        if (!await current()) return {decision:'hold',reason:'dataset-changed'};
        return {...comparison,datasetStamp:reg.datasetStamp,ragArtifactSha256:ragRun.artifactSha256,candidateArtifactSha256:artifact};
      } catch {
        return {decision:'hold',reason:'authority-or-evaluation-unavailable'};
      }
    },
    // Pass a trusted, complete inventory of copies derived from this generation.
    // This produces the disposition for a custodian. It cannot attest physical deletion.
    async disposition(registration,modelSha256,inventory) {
      inventory=structuredClone(inventory);
      registration=structuredClone(registration);
      if (!digest(modelSha256)||!Array.isArray(inventory)||!inventory.length||inventory.some(x=>
        !id(x.id)||x.modelSha256!==modelSha256||!['checkpoint','adapter','export','endpoint'].includes(x.kind))||
        new Set(inventory.map(x=>x.id)).size!==inventory.length) reject('GENERATION_INVENTORY_REQUIRED');
      let current=false;
      try {current=await bound(modelSha256,registration?.datasetStamp) && (await audit(registration.pins)).stamp===registration.datasetStamp;} catch {}
      return current?{state:'rights-current'}:{state:'hold',serve:false,
        actions:inventory.map(({id,kind})=>({id,kind,modelSha256,action:kind==='endpoint'?'disable':'quarantine',receipt:'pending'}))};
    }
  };
}

// Each evaluation case pins the prompt and scoring rubric. Each grade is bound
// to its actual output bytes and common case, and supplied by the evaluation host.
async function compare(questions,rag,candidate,readGrade) {
  if (!Array.isArray(questions)||!questions.length||questions.length>10000||new Set(questions.map(q=>q.id)).size!==questions.length||
      questions.some(q=>!id(q.id)||!digest(q.promptSha256)||!digest(q.rubricSha256))||typeof readGrade!=='function')
    reject('PINNED_QUESTIONS_REQUIRED');
  const ordered=questions.map(q=>[q.id,q.promptSha256,q.rubricSha256]).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const evaluationSha256=evaluationDigest(questions);
  async function score(run,kind) {
    if (run?.kind!==kind||!digest(run.artifactSha256)||run.evaluationSha256!==evaluationSha256||
        !Array.isArray(run.answers)||run.answers.length!==ordered.length) reject('RUN_MISMATCH');
    const answers=new Map(run.answers.map(x=>[x.id,x.outputSha256]));
    const marks=[];
    for(const [caseId,promptSha256,rubricSha256] of ordered){
      const outputSha256=answers.get(caseId);
      if (!digest(outputSha256)) reject('MISSING_ANSWER');
      const pin={evaluationSha256,caseId,promptSha256,rubricSha256,outputSha256,artifactSha256:run.artifactSha256};
      const grade=await readGrade({...pin});
      if(!grade||Object.entries(pin).some(([k,v])=>grade[k]!==v)||typeof grade.passed!=='boolean') reject('MISSING_BOUND_GRADE');
      if (grade.status!==undefined && grade.status!=='active') reject('GRADE_NOT_CURRENT');
      let review;
      if (grade.review!==undefined) {
        const receipt=grade.review;
        if(grade.status!=='active'||!id(receipt?.taskId)||!Number.isSafeInteger(receipt.revision)||
            receipt.revision<1||!digest(receipt.evidenceSha256)) reject('INVALID_REVIEW_RECEIPT');
        review={taskId:receipt.taskId,revision:receipt.revision,evidenceSha256:receipt.evidenceSha256};
      }
      marks.push({outputSha256,passed:grade.passed,review});
    }
    return marks;
  }
  const base=await score(rag,'rag'), other=await score(candidate,'candidate');
  if(rag.artifactSha256===candidate.artifactSha256) reject('DISTINCT_ARTIFACTS_REQUIRED');
  let gains=0,losses=0;
  for(let i=0;i<base.length;i++){
    if(base[i].outputSha256===other[i].outputSha256 && base[i].passed!==other[i].passed) reject('INCONSISTENT_GRADE');
    if(!base[i].passed&&other[i].passed) gains++;
    if(base[i].passed&&!other[i].passed) losses++;
  }
  const outcomes=ordered.map(([caseId,promptSha256,rubricSha256],i)=>({
    caseId,promptSha256,rubricSha256,ragOutputSha256:base[i].outputSha256,candidateOutputSha256:other[i].outputSha256,
    ragPassed:base[i].passed,candidatePassed:other[i].passed,
    ...(base[i].review&&{ragReview:base[i].review}),
    ...(other[i].review&&{candidateReview:other[i].review})
  }));
  const gradeSetSha256=hash([evaluationSha256,rag.artifactSha256,candidate.artifactSha256,outcomes]);
  return {decision:gains>losses?'eligible-for-human-review':'retain-rag',evaluationSha256,cases:base.length,gains,losses,
    gradeSetSha256,outcomes,
    ragPassed:base.filter(x=>x.passed).length,candidatePassed:other.filter(x=>x.passed).length};
}

export function evaluationDigest(questions){
  return hash(questions.map(q=>[q.id,q.promptSha256,q.rubricSha256]).sort(([a],[b])=>a<b?-1:a>b?1:0));
}
