// Local development replay of the fixed DG-010 publisher admissions. No training authority is supplied here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {createModelStudy} from './model-study.mjs';

const [file,out]=process.argv.slice(2);
assert.ok(file&&out,'Supply the fixed DG-010 admissions JSON and a result path');
const bytes=await readFile(file),catalogue=JSON.parse(bytes);
const rows=new Map(catalogue.pins.map(row=>[row.unit,row]));
assert.equal(rows.size,catalogue.pins.length);assert.ok(rows.size>0);
function edition(row){
  assert.equal(row.version,catalogue.commit);
  assert.ok(row.sourceURL.startsWith('https://raw.githubusercontent.com/cbeta-org/xml-p5/'+row.version+'/'));
  return {assetId:row.unit,sourceId:'cbeta-xml-p5',contentVersion:row.version,sha256:row.sha256};
}
const model=createModelStudy({
  readAsset:id=>({...edition(rows.get(id)),actions:rows.get(id).actions}),
  ledger:{getCurrent:()=>null},
  readModelProvenance:()=>{throw Error('This source admission check must not read a model');}
});
const editions=[];
for(const row of rows.values()){
  const pin=edition(row);
  assert.equal(row.actions.training,false,'Re-examine the original scope when the registered training purpose changes');
  await assert.rejects(model.register([pin]),/TRAINING_RIGHTS_UNAVAILABLE/);
  editions.push({...pin,sourceURL:row.sourceURL,rightsRevision:row.rightsRevision,download:row.actions.download,
    registeredTraining:row.actions.training,trainingDatasetAdmitted:false});
}
await writeFile(out,JSON.stringify({admissionsSha256:createHash('sha256').update(bytes).digest('hex'),
  scope:'fixed local DG-010 admissions; separate version-bound training grant not supplied',
  editions,trainingCalls:0},null,2)+'\n');
