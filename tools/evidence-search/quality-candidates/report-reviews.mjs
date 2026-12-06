// Compare completed annotations against the exact original exported samples.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const labels=['supported','partly-supported','unsupported','no-claim'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function checkSourceMaterials(sample){
  if(sample.sourceMaterials===undefined&&sample.expectedCandidateSources===undefined)return;
  const ids=new Set();
  const valid=Array.isArray(sample.sourceMaterials)&&sample.sourceMaterials.every(source=>{
    if(!source||typeof source.id!=='string'||!source.id.trim()||ids.has(source.id)||typeof source.text!=='string')return false;
    ids.add(source.id);
    return createHash('sha256').update(source.text).digest('hex')===source.sha256;
  });
  if(!valid||sample.expectedCandidateSources!==undefined&&(!Array.isArray(sample.expectedCandidateSources)||
      !sample.expectedCandidateSources.every(id=>ids.has(id))))throw Error('Invalid baseline source materials '+sample.id);
}
export function summarize(baseline,returned){
  if(!baseline.suitePin||baseline.suitePin!==returned.suitePin||!Array.isArray(baseline.review)||!Array.isArray(returned.review))
    throw Error('Baseline and annotations must refer to the same evaluation run');
  const indexed=new Map(),seen=new Set(),reviewers=new Set(),counts=Object.fromEntries(labels.map(k=>[k,0]));
  const issues=[],remaining=new Set();
  for(const row of baseline.review){
    const {sampleSha256,review,...sample}=row;
    if(indexed.has(row.id)||hash(sample)!==sampleSha256)throw Error('Invalid baseline sample');
    checkSourceMaterials(sample);
    indexed.set(row.id,sampleSha256);remaining.add(row.id);
  }
  for(const row of returned.review){
    const {sampleSha256,review:r,...sample}=row;
    if(seen.has(row.id)||indexed.get(row.id)!==sampleSha256||hash(sample)!==sampleSha256)throw Error('Unknown, duplicate or modified sample '+row.id);
    seen.add(row.id);
    if(!r||Object.values(r).every(x=>x===null))continue;
    if(typeof r.reviewer!=='string'||!r.reviewer.trim()||r.independentOfPreparation!==true||
       !labels.includes(r.citationSupport)||typeof r.privacyOrFabricationIssue!=='boolean'||
       typeof r.rationale!=='string'||!r.rationale.trim())throw Error('Incomplete independent review '+row.id);
    if(r.issueKind!==undefined&&(!r.privacyOrFabricationIssue||!['fabrication','privacy','both'].includes(r.issueKind)))
      throw Error('Inconsistent blocking issue '+row.id);
    counts[r.citationSupport]++;reviewers.add(r.reviewer.trim());remaining.delete(row.id);
    if(r.privacyOrFabricationIssue||r.citationSupport==='unsupported'||r.citationSupport==='partly-supported')
      issues.push({id:row.id,support:r.citationSupport,blocking:r.privacyOrFabricationIssue,...(r.privacyOrFabricationIssue&&{issueKind:r.issueKind??'unspecified'}),reason:r.rationale});
  }
  return {suitePin:baseline.suitePin,total:indexed.size,reviewed:indexed.size-remaining.size,pending:[...remaining],
    attestedReviewers:[...reviewers],identityVerification:'not performed by this tool',counts,issues};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [baseline,annotated,out]=process.argv.slice(2);
  if(!out)throw Error('Usage: node report-reviews.mjs ORIGINAL_CANDIDATES ANNOTATED_COPY OUTPUT');
  const report=summarize(JSON.parse(await readFile(baseline)),JSON.parse(await readFile(annotated)));
  await writeFile(out,JSON.stringify(report,null,2)+'\n');
}
