import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createAnswerReviewDesk,reviewPath} from './review-desk.mjs';

test('two assigned reviewers resume separate cases, expired work can be reclaimed and only the current holder submits',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'review-claims-')),db=new DatabaseSync(':memory:');
  try{
    const file=join(dir,'batch.json');
    const review=['ONE','TWO'].map(id=>{
      const sample={id,question:'synthetic '+id};
      return {...sample,sampleSha256:createHash('sha256').update(JSON.stringify(sample)).digest('hex'),review:{reviewer:null}};
    });
    await writeFile(file,JSON.stringify({suitePin:'fixture',review}));
    const origin='http://localhost:3000';
    const desk=await createAnswerReviewDesk({db,origin,tenantId:'fixture',
      config:{file,reviewers:['alpha','beta'],preparers:['prep']},
      identity:{resolve:request=>({subjectId:request.headers.get('actor'),role:'reviewer',authenticated:true})}});
    const post=(actor,path,body)=>desk.fetch(new Request(origin+reviewPath+path,{method:'POST',
      headers:{origin,'sec-fetch-site':'same-origin',actor},body:new URLSearchParams(body)}));
    const submit=(actor,sample)=>post(actor,'?case='+sample.id,{revision:'0',sample:sample.sampleSha256,support:'supported',
      issue:'privacy',reason:'synthetic control',independent:'yes'});
    const [a,b]=await Promise.all(['alpha','beta'].map(actor=>post(actor,'?claim')));
    const paths=[a,b].map(res=>res.headers.get('location'));
    assert.equal(new Set(paths).size,2);
    assert.equal((await post('alpha','?claim')).headers.get('location'),paths[0]);
    const claimed=review.find(row=>paths[0]===reviewPath+'?case='+row.id);
    assert.equal((await submit('beta',claimed)).status,409);
    db.prepare('UPDATE quality_case_claims SET until_ms=0').run();
    assert.equal((await post('beta','?claim')).headers.get('location'),reviewPath+'?case=ONE');
    assert.equal((await submit('alpha',review[0])).status,409);
    assert.equal((await submit('beta',review[0])).status,303);
    assert.equal((await post('alpha','?claim')).headers.get('location'),reviewPath+'?case=TWO');
    assert.equal((await post('prep','?claim')).status,403);
  }finally{db.close();await rm(dir,{recursive:true,force:true});}
});
