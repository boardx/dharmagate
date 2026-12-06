const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PassThrough}=require('node:stream');
const {landmarkResult}=require('./first-landmark-report.cjs');
const {main}=require('./observe_first_arrival.cjs');

function fixture(person,arm,ms){
  const events=[{kind:'globe-start',path:'/preview/globe',elapsedMs:12}];
  if(ms!==null)events.push({kind:'first-landmark',path:'/monastery/earth/sites/DG-23',walking:true,stop:'visit-0',elapsedMs:ms+12});
  events.push({kind:'unprompted-confirmed',elapsedMs:(ms||0)+15});
  return {mode:'moderated-first-visit',target:'DG-23',lang:'en',input:'keyboard',comparison:{
    study:'1'.repeat(32),participant:person.toString(16).padStart(32,'0'),arm,source:(arm==='candidate'?'1':'2').repeat(64),
    sdk:'3'.repeat(64),device:'4'.repeat(64),browser:'test',viewport:{width:1200,height:800},firstVisitConfirmed:true},events};
}
test('arithmetic fixtures: assisted, late, missing, repeated visitors and unlike configurations',()=>{
  const old=fixture(0,'baseline',120000);
  const current=Array.from({length:10},(_,i)=>fixture(i+1,'candidate',i===8?180001:i===9?null:180000));
  const rows=[old,...current,{mode:'automated-rehearsal'}];
  const report=landmarkResult(rows);
  assert.equal(report.candidateTargetMet,true);
  assert.deepEqual(report.candidate,{visitors:10,completed:9,completionRate:.9,withinThreeMinutes:8,medianCompletedMs:180000});
  assert.equal(report.rehearsalsExcluded,1);
  const confirmation=current[0].events.pop();
  assert.equal(landmarkResult(rows).candidate.withinThreeMinutes,7);
  current[0].events.push(confirmation);
  current[0].events.push({kind:'assisted',elapsedMs:69});
  assert.equal(landmarkResult(rows).candidateTargetMet,false);
  current[0].events.at(-1).kind='shortcut';
  assert.equal(landmarkResult(rows).candidate.withinThreeMinutes,7);
  const copies=landmarkResult([...rows,structuredClone(old)]);
  assert.equal(copies.duplicateCopiesExcluded,1);
  assert.equal(copies.baseline.visitors,1);
  assert.throws(()=>landmarkResult([...rows,fixture(0,'candidate',150000)]),/Repeated/);
  const distinct=fixture(12,'baseline',150000);distinct.comparison.device='9'.repeat(64);
  assert.throws(()=>landmarkResult([...rows,distinct]),/mismatch/);
  old.comparison.source=current[0].comparison.source;
  assert.throws(()=>landmarkResult(rows),/Identical builds/);
});

test('malformed observation inputs cannot count as a confirmed, unprompted arrival',()=>{
  const old=fixture(0,'baseline',180000);
  for(const value of [false, 'false', 1]){
    const row=fixture(1,'candidate',180000);
    row.comparison.firstVisitConfirmed=value;
    assert.throws(()=>landmarkResult([old,row]),/Incomplete trial metadata/);
  }
  const row=fixture(1,'candidate',180000);
  row.events.find(e=>e.kind==='first-landmark').walking='false';
  assert.equal(landmarkResult([old,row]).candidate.withinThreeMinutes,0);
  for(const kind of ['assisted','shortcut','unprompted-confirmed']){
    const invalid=fixture(1,'candidate',180000);
    invalid.events.push({kind,elapsedMs:null});
    assert.throws(()=>landmarkResult([old,invalid]),/Invalid observation time/);
  }
});

const runs=['candidate',...(process.env.DG_FIRST_ARRIVAL_BASELINE_ROOT?['baseline']:[])];
const paired=[];
for(const arm of runs)test('local synthetic globe-to-landmark journey '+arm, {skip:!process.env.DG_FIRST_ARRIVAL_GLOBE_BUILD}, async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'landmark-rehearsal-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const meta=path.join(folder,'plan.json'),output=path.join(folder,'trial.json');
  fs.writeFileSync(meta,JSON.stringify({arm,study:'1'.repeat(32),participant:(arm==='candidate'?'2':'3').repeat(32),
    sourceRoot:arm==='baseline'?process.env.DG_FIRST_ARRIVAL_BASELINE_ROOT:fs.realpathSync(path.resolve(__dirname,'../../apps'))+'/..'}));
  const terminal=new PassThrough();
  await main({args:['--comparison',meta,'--lang','en','DG-23',output],inputStream:terminal,automatedParticipant:async page=>{
    assert.equal(await page.locator('#agree').isDisabled(),true);
    await page.locator('[type=checkbox]').check();
    await page.locator('#agree').click();
    await page.locator('#search').fill('DG-23');
    await page.locator('#sites [data-site="DG-23"]').click();
    await page.locator('#selection [data-site-primary]').click();
    await page.locator('#campus-start').click();
    const canvas=page.locator('#campus-canvas');
    await canvas.focus();
    await page.keyboard.down('w');
    try{await page.waitForFunction(()=>document.querySelector('#campus-canvas')?.dataset.stop==='visit-0',null,{timeout:90000});}
    finally{await page.keyboard.up('w');}
    terminal.write('unprompted\n');
  }});
  const r=JSON.parse(fs.readFileSync(output));
  assert.equal(r.mode,'automated-rehearsal');
  assert.equal(r.comparison.firstVisitConfirmed,true);
  const first=r.events.find(e=>e.kind==='first-landmark');
  assert.equal(first.stop,'visit-0');
  assert.ok(r.events.some(e=>e.kind==='unprompted-confirmed'));
  t.diagnostic(JSON.stringify({scope:r.mode,participants:0,entry:r.entry,source:r.comparison.source,
    target:r.target,globeStartMs:r.events.find(e=>e.kind==='globe-start').elapsedMs,
    firstLandmarkMs:first.elapsedMs,firstLandmark:first.stop}));
  assert.ok(first.elapsedMs>r.events.find(e=>e.kind==='globe-start').elapsedMs);
  assert.ok(!r.events.some(e=>e.kind==='shortcut'));
  paired.push(r);
  if(paired.length===2){
    assert.notEqual(paired[0].comparison.source,paired[1].comparison.source);
    for(const key of ['device','sdk','browser','viewport'])assert.deepEqual(paired[0].comparison[key],paired[1].comparison[key]);
  }
  assert.equal(landmarkResult(paired).candidate.visitors,0);
});
