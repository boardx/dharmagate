import test from 'node:test';import assert from 'node:assert/strict';import {createHash}from'node:crypto';import {readVerifiedCanonOriginal}from'../src/canon-original-mirror.mjs';
const sha=(b,algo='sha256')=>createHash(algo).update(b).digest('hex');
const commit='8ebac86d00719479db5777dc6cd77ba111c3067a',bytes=Buffer.from('<TEI><teiHeader>synthetic non-commercial fixture</teiHeader><text>合成測試原文</text></TEI>');
const row={id:'T01n0001',collection:'T',volume:'T01',sourcePath:'T/T01/T01n0001.xml',rightsEligible:true,license:'CC BY-NC-SA 4.0',sourceBytes:bytes.length,rawSha256:sha(bytes),gitBlob:sha(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]),'sha1')};
function fixture({status=200,body=bytes,putFails=false}={}){const map=new Map(),calls=[],writes=[];const read=async key=>{const r=map.get(key);return r?{size:r.bytes.length,body:new Blob([r.bytes]).stream(),customMetadata:r.customMetadata}:null};read.head=async key=>{const r=map.get(key);return r?{size:r.bytes.length,customMetadata:r.customMetadata}:null};read.put=async(key,body,options)=>{if(putFails)throw Error('storage denied');writes.push(key);map.set(key,{bytes:Buffer.from(body),customMetadata:options.customMetadata})};const fetchSource=async(url,options)=>{calls.push({url,options});return new Response(body,{status})};return {map,calls,writes,read,fetchSource}}
test('fixed publisher bytes verified and cached with no user credentials',async()=>{const f=fixture(),d=await readVerifiedCanonOriginal({row,commit,...f});assert.equal(d.sha256,row.rawSha256);assert.equal(f.writes.length,1);assert.equal(f.calls[0].url,'https://raw.githubusercontent.com/cbeta-org/xml-p5/'+commit+'/'+row.sourcePath);assert.deepEqual(f.calls[0].options.headers,{Accept:'application/xml'});assert.equal(f.calls[0].options.redirect,'manual');assert.deepEqual(Buffer.from(d.bytes),bytes)});
test('cached content rechecked and receipt metadata does not refetch',async()=>{const f=fixture();await readVerifiedCanonOriginal({row,commit,...f});const d=await readVerifiedCanonOriginal({row,commit,...f}),r=await readVerifiedCanonOriginal({row,commit,...f,receiptOnly:true});assert.equal(d.fromCache,true);assert.equal(r.receipt,'cached-metadata-match');assert.equal(f.calls.length,1)});
for(const status of [302,403,404,429,500])test('publisher '+status+' never stored or followed',async()=>{const f=fixture({status});await assert.rejects(()=>readVerifiedCanonOriginal({row,commit,...f}));assert.equal(f.writes.length,0);assert.equal(f.calls.length,1)});
for(const [name,body]of [['truncated',bytes.subarray(0,-1)],['oversized',Buffer.concat([bytes,bytes])],['altered same length',Buffer.alloc(bytes.length)]])test(name+' original denied',async()=>{const f=fixture({body});await assert.rejects(()=>readVerifiedCanonOriginal({row,commit,...f}));assert.equal(f.writes.length,0)});
test('corrupt existing cache is rejected without overwrite',async()=>{const f=fixture();await readVerifiedCanonOriginal({row,commit,...f});f.map.values().next().value.bytes=Buffer.alloc(bytes.length);await assert.rejects(()=>readVerifiedCanonOriginal({row,commit,...f}));assert.equal(f.writes.length,1);assert.equal(f.calls.length,1)});
test('write denied fails closed rather than reporting mirror success',async()=>await assert.rejects(()=>readVerifiedCanonOriginal({row,commit,...fixture({putFails:true})})));
for(const patch of [{collection:'Y'},{sourcePath:'../../private.sqlite'},{volume:'T02'},{rightsEligible:'true'},{rightsEligible:false},{license:'CC BY 2.5'},{sourceBytes:32_000_001},{gitBlob:'0'.repeat(40)}])test('scope/hash/rights mismatch '+JSON.stringify(patch),async()=>{const f=fixture();await assert.rejects(()=>readVerifiedCanonOriginal({row:{...row,...patch},commit,...f}));assert.equal(f.writes.length,0)});
for(const failure of ['seconds','date','timeout']){
 test('publisher backoff preserves cache reads and resumes verified misses: '+failure,async t=>{
  const start=Date.UTC(2026,10,29);
  t.mock.timers.enable({apis:['Date'],now:start});
  const cached=fixture(),missing=fixture();
  await readVerifiedCanonOriginal({row,commit,...cached});
  let attempts=0;
  const fetchSource=async()=>{
   if(++attempts>1)return new Response(bytes);
   if(failure==='timeout')throw new DOMException('timeout','TimeoutError');
   const retryAfter=failure==='date'?new Date(start+30_000).toUTCString():'30';
   return new Response(null,{status:429,headers:{'Retry-After':retryAfter}});
  };
  const read=()=>readVerifiedCanonOriginal({row,commit,read:missing.read,fetchSource});
  const retryIn=seconds=>error=>error.message==='PUBLISHER_BACKOFF'&&error.retryAfter===seconds;
  await assert.rejects(read,retryIn(30));
  t.mock.timers.tick(29_000);
  await assert.rejects(read,retryIn(1));
  assert.equal((await readVerifiedCanonOriginal({row,commit,read:cached.read,fetchSource})).fromCache,true);
  assert.equal(attempts,1);
  assert.equal(missing.writes.length,0);
  t.mock.timers.tick(1000);
  assert.equal((await read()).sha256,row.rawSha256);
  assert.equal(attempts,2);
  assert.equal(missing.writes.length,1);
 });
}
