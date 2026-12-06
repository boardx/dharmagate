import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {summarize} from './report-reviews.mjs';
const sample={id:'F01',answer:'synthetic'};
const row={...sample,sampleSha256:createHash('sha256').update(JSON.stringify(sample)).digest('hex'),review:{reviewer:null}};
const source={suitePin:'dev-fixture',review:[row]};
test('blank labels never count as human-reviewed; independence and support rationale required',()=>{
  assert.equal(summarize(source,source).reviewed,0);
  const copy=structuredClone(source);copy.review[0].review={reviewer:'synthetic-only',independentOfPreparation:true,citationSupport:'unsupported',
    privacyOrFabricationIssue:true,rationale:'Simulated failure for this unit test'};
  assert.equal(summarize(source,copy).issues[0].blocking,true);
  assert.equal(summarize(source,copy).issues[0].issueKind,'unspecified');
  for(const issueKind of ['fabrication','privacy','both']){
    copy.review[0].review.issueKind=issueKind;
    assert.equal(summarize(source,copy).issues[0].issueKind,issueKind);
  }
  copy.review[0].review.issueKind='bad';
  assert.throws(()=>summarize(source,copy),/Inconsistent/);
  delete copy.review[0].review.issueKind;
  copy.review[0].review.independentOfPreparation=false;
  assert.throws(()=>summarize(source,copy),/Incomplete/);
});
test('tampered quotations, duplicate ratings, mismatched run rejected',()=>{
  assert.throws(()=>summarize(source,{...source,review:[{...row,answer:'different'}]}),/modified/);
  assert.throws(()=>summarize(source,{...source,review:[row,row]}),/duplicate/);
  assert.throws(()=>summarize(source,{...source,suitePin:'different'}),/same evaluation/);
});

test('a self-consistent row envelope cannot substitute for intact candidate source materials',()=>{
  const digest=value=>createHash('sha256').update(value).digest('hex');
  const source={id:'fixture',text:'original synthetic text',sha256:digest('original synthetic text')};
  function batch(materials){
    const sample={id:'F01',expectedCandidateSources:['fixture'],sourceMaterials:materials,answer:'unverified candidate output'};
    return {suitePin:'fixture',review:[{...sample,sampleSha256:digest(JSON.stringify(sample)),review:null}]};
  }
  const clean=batch([source]);
  assert.equal(summarize(clean,clean).reviewed,0);
  for(const sources of [[{...source,text:'different text'}],[source,source],[],undefined]){
    const bad=batch(sources);
    assert.throws(()=>summarize(bad,bad),/Invalid baseline source materials/);
  }
});
