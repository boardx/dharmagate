import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {firstBatch,firstBatchCommit,firstBatchMatch} from '../../apps/web/src/canon-first-batch.mjs';
import {createFullCanonLibrary} from '../../apps/web/src/full-canon-library.mjs';
import {originalIntakePin} from './first-batch-intake.mjs';
const [directory,output]=process.argv.slice(2);
assert.ok(directory&&output,'Provide the original XML directory and output JSON');
const sha=b=>createHash('sha256').update(b).digest('hex');
const rows=[],pins=[];
for(const r of firstBatch){
  const pin=await originalIntakePin(r.id,directory,'noncommercial-intact-original');
  rows.push({...r,workId:r.id,authors:[r.author],volume:r.id.slice(0,3),collection:'T',sourcePath:'T/'+r.id.slice(0,3)+'/'+r.id+'.xml',
    rightsEligible:true,license:'CC BY-NC-SA 4.0',readingSha256:'0'.repeat(64)});
  assert.deepEqual(Object.keys(pin.actions).filter(k=>pin.actions[k]),['download']);
  assert.equal(firstBatchMatch(firstBatchCommit,rows.at(-1)),true);
  assert.equal(firstBatchMatch('0'.repeat(40),rows.at(-1)),false);
  assert.equal(firstBatchMatch(firstBatchCommit,{...rows.at(-1),license:'unconfirmed'}),false);
  pins.push(pin);
}
assert.equal(pins.length,12);
const scratch=await mkdtemp(join(tmpdir(),'canon-first-batch-'));
try{
  const r=firstBatch[0];await writeFile(join(scratch,r.id+'.xml'),Buffer.concat([await readFile(join(directory,r.id+'.xml')),Buffer.from(' ')]));
  await assert.rejects(originalIntakePin(r.id,scratch,'noncommercial-intact-original'),/ORIGINAL_MISMATCH/);
  await assert.rejects(originalIntakePin('T00n9999',scratch,'noncommercial-intact-original'),/EDITION_NOT_IN_FIRST_BATCH/);
  await assert.rejects(originalIntakePin(r.id,scratch,'embedding'),/EXPLICIT_INTACT_ORIGINAL_PURPOSE_REQUIRED/);
}finally{await rm(scratch,{recursive:true,force:true});}
rows.push({...rows[0],id:'T00n9999',title:'合成擴充候選（僅測試）'});
const raw=Buffer.from(JSON.stringify({commit:firstBatchCommit,items:rows})),encoded=gzipSync(raw);
const app=createFullCanonLibrary({bootstrap:{commit:firstBatchCommit,sourceReader:true,sourceUnits:rows.length,counts:{T:rows.length},
  sourceBytesTotal:rows.reduce((sum,r)=>sum+r.sourceBytes,0),catalogue:{key:'canon/'+firstBatchCommit+'/test.gz',bytes:encoded.length,
    sha256:sha(encoded),decodedBytes:raw.length,decodedSha256:sha(raw),encoding:'gzip'}},readObject:async()=>({size:encoded.length,body:new Blob([encoded]).stream()})});
const fetch=path=>app.fetch(new Request('https://example.test'+path));
assert.ok((await(await fetch('/canon/zh')).text()).includes('/canon/zh/first-batch'));
const page=await(await fetch('/canon/zh/first-batch')).text();
for(const pin of pins){assert.ok(page.includes(pin.provenance));assert.ok(page.includes('/canon/zh?unit='+pin.unit));}
const expansion=await(await fetch('/canon/zh/api/expansion')).json();
assert.equal(expansion.total,1);assert.equal(expansion.items[0].admittedForFullText,false);
assert.equal((await fetch('/canon/zh/api/expansion?page=0')).status,400);
await writeFile(output,JSON.stringify({commit:firstBatchCommit,source:'12 original publisher XML files; local catalogue, synthetic expansion control',pins},null,2)+'\n');
