import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {syntheticStudy as setup} from './model-study-fixture.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
test('only explicit current training grants for pinned bytes can register',async()=>{
  const {model,grant,pin}=await setup();
  for(const value of ['unknown','conditional','denied',undefined]){
    grant.permissions.model_training=value;
    await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
  }
  grant.permissions.model_training='allowed';
  await assert.rejects(model.register([{...pin,sha256:sha('different bytes')}]),/TRAINING_RIGHTS_UNAVAILABLE/);
  grant.expiresAt='2000-01-01T00:00:00Z';
  await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
});
test('an asset ID retained across revisions cannot transfer its training permission',async()=>{
  const {model,pin,grant,registration,input,inventory}=await setup();
  const original={...pin};
  for(const [key,next] of [['sourceId','other'],['contentVersion','v2'],['sha256',sha('updated body')]]){
    pin[key]=next;
    await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
    assert.equal((await model.disposition(registration,input.candidate.artifactSha256,inventory)).state,'hold');
    pin[key]=original[key];
    delete grant[key];
    await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
    grant[key]=original[key];
  }
  pin.contentVersion='v2';pin.sha256=sha('updated body');
  Object.assign(grant,pin,{rightsVersion:2});
  assert.notEqual((await model.register([pin])).datasetStamp,registration.datasetStamp);
  assert.equal((await model.assess(input)).decision,'hold');
});
test('a registered source purpose restriction also withholds training',async()=>{
  const {model,pin}=await setup();
  for(const actions of [{download:true},{training:false},{training:'conditional'}]){
    pin.actions=actions;
    await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
  }
});
test('common pinned RAG questions, exact answer grades and bounded human-review disposition',async()=>{
  const {model,input,provenance}=await setup();
  let r=await model.assess(input);
  assert.equal(r.decision,'eligible-for-human-review');assert.equal(r.gains,1);assert.equal(r.losses,0);
  assert.equal((await model.assess({...input,readGrade:async p=>({...p,passed:true})})).decision,'retain-rag');
  for(const mutate of [
    x=>{x.rag.answers.pop()},x=>{x.candidate.answers.reverse();x.candidate.answers[0].id='unknown'},
    x=>{x.questions[0].rubricSha256=sha('new rubric')},x=>{x.candidate.evaluationSha256=sha('different evaluation')},
    x=>{x.candidate.answers[0].outputSha256=x.rag.answers[0].outputSha256},
  ]){
    const x=structuredClone({...input,readGrade:undefined});mutate(x);
    assert.equal((await model.assess({...x,readGrade:input.readGrade})).decision,'hold');
  }
  assert.equal((await model.assess({...input,readGrade:async p=>({...p,outputSha256:sha('stale'),passed:true})})).decision,'hold');
  provenance.datasetStamp=sha('another corpus');
  assert.equal((await model.assess(input)).decision,'hold');
});
test('withdrawal while grading, changed grant, proof or source dependencies holds prior generations and lists pending actions',async()=>{
  const {model,grant,registration,input,inventory}=await setup();
  const disposition=()=>model.disposition(registration,input.candidate.artifactSha256,inventory);
  assert.equal((await disposition()).state,'rights-current');
  assert.equal((await model.assess({...input,readGrade:async p=>{grant.status='withdrawn';return input.readGrade(p)}})).decision,'hold');
  let result=await disposition();
  assert.equal(result.serve,false);assert.equal(result.actions.length,4);
  assert.ok(result.actions.every(x=>x.receipt==='pending'&&x.modelSha256===input.candidate.artifactSha256));
  assert.equal(result.actions.find(x=>x.kind==='endpoint').action,'disable');
  grant.status='approved';grant.rightsVersion=2;
  assert.equal((await disposition()).state,'hold');
  grant.rightsVersion=1;grant.dependencyStamp='updated parent grant';
  assert.equal((await disposition()).state,'hold');
  delete grant.dependencyStamp;grant.evidence.snapshotSha256=sha('changed proof');
  assert.equal((await disposition()).state,'hold');
});

test('a changed or withdrawn grade withholds the comparison; stable receipts identify both answers',async()=>{
  const {model,input}=await setup();
  const {questions,rag,candidate}=input;
  const stable=await model.assess(input);
  const reordered=await model.assess({...input,questions:[...questions].reverse()});
  assert.equal(stable.gradeSetSha256,reordered.gradeSetSha256);
  for(const row of stable.outcomes){
    const question=questions.find(q=>q.id===row.caseId);
    assert.equal(row.promptSha256,question.promptSha256);
    assert.equal(row.rubricSha256,question.rubricSha256);
    assert.equal(row.ragOutputSha256,rag.answers.find(r=>r.id===row.caseId).outputSha256);
    assert.equal(row.candidateOutputSha256,candidate.answers.find(r=>r.id===row.caseId).outputSha256);
  }
  for(const correction of ['reverse','withdraw']){
    let changed=false;
    const result=await model.assess({...input,readGrade:async pin=>{
      const grade=await input.readGrade(pin);
      if(changed&&pin.caseId===questions[0].id&&pin.artifactSha256===rag.artifactSha256){
        return correction==='withdraw'?null:{...grade,passed:!grade.passed};
      }
      if(pin.artifactSha256===candidate.artifactSha256)changed=true;
      return grade;
    }});
    assert.equal(result.decision,'hold');assert.equal(result.outcomes,undefined);
  }
});

test('withdrawn marks and changed review receipts cannot authorize a study even if the pass bit stays the same',async()=>{
  const {model,input}=await setup();
  const withGrade=fn=>({...input,readGrade:async pin=>fn(await input.readGrade(pin),pin)});
  const stable=await model.assess(input);
  const grade=stable.outcomes[0].candidateReview;
  assert.equal(grade.revision,1);
  assert.match(grade.taskId,/candidate/);
  for(const status of ['withdrawn','superseded','draft',null]){
    assert.equal((await model.assess(withGrade(mark=>({...mark,status})))).decision,'hold');
  }
  for(const update of [{revision:2},{taskId:'replacement-task'},{evidenceSha256:sha('corrected decision evidence')}]){
    let reads=0;
    const changed=await model.assess(withGrade(mark=>{
      if(++reads<=input.questions.length*2)return mark;
      return {...mark,review:{...mark.review,...update}};
    }));
    assert.equal(changed.reason,'grades-changed');
    assert.equal(changed.outcomes,undefined);
    const updated=await model.assess(withGrade(mark=>({...mark,review:{...mark.review,...update}})));
    assert.notEqual(stable.gradeSetSha256,updated.gradeSetSha256);
  }
  const invalid=await model.assess(withGrade(mark=>({...mark,review:{revision:1}})));
  assert.equal(invalid.decision,'hold');
});

test('a withdrawn artifact-to-dataset record closes assessment and disposition despite unchanged source permissions',async()=>{
  const {model,input,registration,provenance,inventory}=await setup();
  provenance.status='active';
  assert.equal((await model.assess(input)).decision,'eligible-for-human-review');
  for(const status of ['withdrawn','superseded','draft',null]){
    provenance.status=status;
    let gradesRead=0;
    const result=await model.assess({...input,readGrade:()=>{gradesRead++;}});
    assert.equal(gradesRead,0);
    assert.equal(result.decision,'hold');
    const plan=await model.disposition(registration,input.candidate.artifactSha256,inventory);
    assert.equal(plan.serve,false);
    assert.equal(plan.actions.find(row=>row.kind==='endpoint').action,'disable');
    assert.ok(plan.actions.every(row=>row.receipt==='pending'));
  }
  provenance.status='active';
  const changed=await model.assess({...input,readGrade:async pin=>{
    provenance.status='withdrawn';
    return input.readGrade(pin);
  }});
  assert.equal(changed.decision,'hold');assert.equal(changed.outcomes,undefined);
});
