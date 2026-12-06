const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PassThrough}=require('node:stream');
const {main}=require('./observe_first_arrival.cjs');
const {recordAnswer,recognitionReport}=require('./nalanda-recognition.cjs');
const campus='/monastery/earth/sites/DG-28/campus';

test('arithmetic fixtures retain the first answer, dropouts and distinct first visitors',()=>{
  const rows=Array.from({length:5},(_,i)=>{
    const r={mode:'moderated-first-visit',status:i===4?'unfinished':'finished',recognition:{participant:String(i).padStart(32,'0'),
      build:'a'.repeat(64),firstVisitConfirmed:true},events:[]};
    if(i<4)for(const [stop,answer] of [['temple-3','tower'],['m9-court','court'],['cell','cell']]){
      const e=recordAnswer(r,{path:campus,walking:true,stop},answer);r.events.push(e);
      assert.equal(recordAnswer(r,e,'other'),null);
    }
    return r;
  });
  assert.equal(recognitionReport([...rows,rows[0]]).targetMet,true);
  rows[1].events.push({kind:'assisted'});
  assert.equal(recognitionReport(rows).targetMet,false);
  assert.throws(()=>recognitionReport([...rows,{...rows[0],status:'unfinished'}]),/Conflicting/);
  assert.equal(recordAnswer(rows[0],{path:campus,walking:true,stop:'gallery'},'tower'),null);
  assert.equal(recognitionReport([{...rows[0],mode:'automated-rehearsal'}]).firstVisitors,0);
});

test('both walkable M9 cells share one first answer',()=>{
  const visitor={mode:'moderated-first-visit',status:'unfinished',recognition:{
    participant:'b'.repeat(32),build:'c'.repeat(64),firstVisitConfirmed:true},events:[]};
  for(const [first,second] of [['m9-north-cell','cell'],['cell','m9-north-cell']]){
    for(const answer of ['cell','unsure']){
      visitor.events=[];
      const at=stop=>({path:campus,walking:true,stop});
      visitor.events.push(recordAnswer(visitor,at(first),answer));
      assert.equal(visitor.events[0]?.stop,first);
      assert.equal(recordAnswer(visitor,at(second),'cell'),null);
      assert.equal(recognitionReport([visitor]).correctBySpace.cell,Number(answer==='cell'));
    }
  }
});

for(const room of ['cell','m9-north-cell'])test('unlabelled recognition rehearsal via '+room,async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'recognition-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'trial.json'),inputStream=new PassThrough();
  await main({args:['--recognition','9'.repeat(32),'--lang','en','DG-28',output],inputStream,automatedParticipant:async page=>{
    await page.locator('input[type=checkbox]').check();
    await page.locator('#agree').click();
    await page.locator('[data-recognition-instructions]').waitFor();
    const body=await page.locator('body').innerText();
    assert.doesNotMatch(body,/Temple 3|M9|Sarai|monastic cell|teaching seat/i);
    const terrain=page.waitForResponse(r=>r.url().includes('/terrain.js'));
    // The module may already have loaded while the instructions were becoming visible.
    const source=await page.evaluate(async()=>await (await fetch('./campus/terrain.js')).text());
    await terrain;
    assert.ok(source.includes('temple-3-plinth')&&source.includes('m9-gate-head'));
    assert.equal(source.includes('"part":"route-sign"'),false);
    await page.locator('#campus-start').click();
    const canvas=page.locator('#campus-canvas');
    await canvas.focus();
    await page.keyboard.down('w');
    try{await page.waitForFunction(()=>document.querySelector('#campus-canvas').dataset.stop==='temple-3',null,{timeout:90000});}
    finally{await page.keyboard.up('w');}
    assert.equal(await page.locator('#campus-public-cue').isVisible(),false);
    assert.equal(await page.locator('#campus-stops').isVisible(),false);
    async function answer(code,station){
      inputStream.write('answer '+code+'\n');
      const deadline=Date.now()+15000;
      while(!JSON.parse(fs.readFileSync(output)).events.some(e=>e.kind==='recognition-answer'&&e.stop===station)){
        if(Date.now()>deadline)throw Error('Missing '+station);
        await page.waitForTimeout(25);
      }
    }
    async function go(axis,target){
      const position=()=>canvas.evaluate((c,k)=>Number(c.dataset[k]),axis);
      const positive=target>await position(),key=axis==='x'?(positive?'d':'a'):(positive?'s':'w');
      await canvas.focus();await page.keyboard.down(key);
      try{
        await page.waitForFunction(([axis,target,positive])=>{
          const n=Number(document.querySelector('#campus-canvas').dataset[axis]);
          return positive?n>=target:n<=target;
        },[axis,target,positive],{timeout:60000});
      }finally{await page.keyboard.up(key);}
      await page.waitForTimeout(200);
    }
    await answer('tower','temple-3');
    inputStream.write('answer unsure\n');
    await go('z',2.1);await go('x',6.1);
    await answer('court','m9-court');
    await go('z',-.9);
    if(room==='m9-north-cell'){
      await go('x',3.95);await go('z',-4.5);
      await answer('cell',room);
      await go('z',-.9);await go('x',11.3);
      inputStream.write('answer other\n');
    }else{
      await go('x',11.3);await answer('cell',room);
    }
    inputStream.write('done\n');
  }});
  const r=JSON.parse(fs.readFileSync(output)),answers=r.events.filter(e=>e.kind==='recognition-answer');
  assert.equal(r.mode,'automated-rehearsal');
  assert.deepEqual(answers.map(e=>[e.stop,e.answer]),[['temple-3','tower'],['m9-court','court'],[room,'cell']]);
  t.diagnostic(JSON.stringify({scope:r.mode,spaces:answers.map(e=>[e.stop,e.x,e.z]),firstVisitors:recognitionReport([r]).firstVisitors}));
  assert.equal(recognitionReport([r]).rehearsalsExcluded,1);
});
