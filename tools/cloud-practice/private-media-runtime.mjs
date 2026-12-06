// Run from the repository root. Both arguments are explicit local directories.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createInterface} from 'node:readline';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {storageKey} from '../../apps/web/src/catalog-model.mjs';

const [deps,out]=process.argv.slice(2);
if(!deps||!out)throw Error('usage: node tools/cloud-practice/private-media-runtime.mjs <node_modules with miniflare and esbuild> <output-dir>');
const {Miniflare}=await import(resolve(deps,'miniflare/dist/src/index.js'));
const {build}=await import(resolve(deps,'esbuild/lib/main.js'));
const run=promisify(execFile);
await mkdir(out,{recursive:true});
const sample=join(out,'loopback-only.mp4');
await run('ffmpeg',['-nostdin','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=6','-stream_loop','-1','-i','apps/web/public/practice-audio/1d9ff7584363-mokugyo.mp3','-t','6','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',sample]);
const bytes=await readFile(sample),digest=createHash('sha256').update(bytes).digest('hex');
const asset={id:'development-film',title:'开发用木鱼回放',author:'jonopodmore（录音） · FFmpeg 测试图',license:'木鱼录音 CC0-1.0，已循环并转码',sourceId:'development',contentVersion:'v1',ownerId:'owner',tenantId:'development',assetId:'development-film',bytes:bytes.length,mime:'video/mp4',digest};
const {recordings}=JSON.parse(await readFile('apps/web/public/practice-audio/licenses.json','utf8'));
const licensed=recordings.find(row=>row.id==='recorded-bowl-struck');
assert.equal(licensed.licenseVerified,true);
const audioBytes=await readFile(join('apps/web/public/practice-audio',licensed.file));
assert.equal(createHash('sha256').update(audioBytes).digest('hex'),licensed.sha256);
const audio={...asset,id:'development-audio',assetId:'development-audio',mime:licensed.mime,title:'本地 R2 击钵录音',
 author:licensed.author,license:licensed.license,sourceId:licensed.id,bytes:audioBytes.length,digest:licensed.sha256};
const audioKey=storageKey({...audio,kind:'normalized',sha256:audio.digest});
const key=storageKey({...asset,kind:'normalized',sha256:digest});
const track={mediaId:asset.id,mediaAssetId:asset.assetId,assetId:'development-caption',mediaDigest:digest,label:'开发样本声音标记',lang:'zh-CN'};
const worker=join(out,'loopback-worker.mjs');
const source=`
import {createPracticeApplication} from './apps/web/src/practice/application.mjs';
import {createIdentityBoundary} from './apps/web/src/identity-boundary.mjs';
const identity=createIdentityBoundary({
 readLegacySession:r=>{const sub={'fixture=owner':'owner','fixture=other':'other'}[r.headers.get('cookie')];return sub&&{user:{id:sub},expires:'2099-01-01T00:00:00Z'}},
 lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})
});
const app=createPracticeApplication({media:{privateR2:{assets:${JSON.stringify([asset,audio])},identity},tracks:[${JSON.stringify(track)}],
 loadCues:()=>[{startMs:500,endMs:2800,text:'木鱼声'}],
 ledger:{getCurrent:async(assetId,r,e)=>(await e.PRIVATE_MEDIA.head('enabled'))&&({assetId,rightsVersion:1,status:'approved',expiresAt:null,evidence:{snapshotSha256:'0'.repeat(64),reviewedBy:'fixture'},permissions:{public_display:'allowed',metadata_index:'allowed'}})}
}});
export default{fetch:(r,e)=>app.fetch(r,e)};`;
await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'esm',outfile:worker,platform:'browser'});
let outbound=0;
const mf=new Miniflare({modules:true,host:'127.0.0.1',port:0,modulesRoot:resolve(out),scriptPath:resolve(worker),compatibilityDate:'2025-11-18',r2Buckets:['PRIVATE_MEDIA'],outboundService:()=>{outbound++;return new Response(null,{status:503})}});
try{
 const bucket=await mf.getR2Bucket('PRIVATE_MEDIA');
 await bucket.put(key,new Uint8Array(bytes).buffer,{sha256:digest});
 await bucket.put(audioKey,new Uint8Array(audioBytes).buffer,{sha256:audio.digest});
 await bucket.put('enabled','development rights fixture');
 const base=(await mf.ready).origin,detail='/practice/media/'+asset.id,stream=detail+'/stream';
 const get=(path,headers={},method='GET')=>fetch(base+path,{headers:{cookie:'fixture=owner',...headers},method});
 const head=await get(stream,{},'HEAD');
 assert.equal(head.status,200);assert.equal(Number(head.headers.get('content-length')),bytes.length);
 const etag=head.headers.get('etag');assert.ok(etag);
 for(const [range,start,end] of [['bytes=0-1',0,1],['bytes=-16',bytes.length-16,bytes.length-1],['bytes=150-',150,bytes.length-1]]){
  const r=await get(stream,{range,'if-range':etag});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),`bytes ${start}-${end}/${bytes.length}`);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes.subarray(start,end+1));
 }
 assert.equal((await get(stream,{range:'bytes='+bytes.length+'-'})).status,416);
 assert.equal((await get(stream,{'if-none-match':etag})).status,304);
 const full=await get(stream,{range:'bytes=0-1','if-range':'"old"'});assert.equal(full.status,200);
 assert.deepEqual(Buffer.from(await full.arrayBuffer()),bytes);
 assert.match(full.headers.get('cache-control'),/no-store/);assert.equal(full.headers.get('cross-origin-resource-policy'),'same-origin');
 for(const headers of [{cookie:''},{cookie:'fixture=other'},{origin:'https://elsewhere.invalid'},{'sec-fetch-site':'cross-site'}]){
  for(const path of [detail,stream,detail+'/captions.vtt']){
   const r=await get(path,headers);assert.equal(r.status,404);assert.equal(r.headers.get('access-control-allow-origin'),null);
  }
  assert.ok(!(await(await get('/practice/media?q=木鱼声',headers)).text()).includes(asset.id));
 }
 assert.equal((await get(stream,{origin:'https://elsewhere.invalid'},'OPTIONS')).status,405);
 assert.ok(!(await(await get(detail)).text()).includes(key));
 const audioStream='/practice/media/'+audio.id+'/stream';
 const audioRange=await get(audioStream,{range:'bytes=0-15'});
 assert.equal(audioRange.status,206);
 assert.deepEqual(Buffer.from(await audioRange.arrayBuffer()),audioBytes.subarray(0,16));
 assert.equal((await get(audioStream,{range:'bytes=0-15',cookie:'fixture=other'})).status,404);
 for(const [range,start] of [['bytes=4096-18446744073709551615',4096],['bytes=-18446744073709551615',0]]){
  const partial=await get(audioStream,{range});
  assert.equal(partial.status,206,range);
  assert.equal(partial.headers.get('content-range'),`bytes ${start}-${audioBytes.length-1}/${audioBytes.length}`);
  assert.deepEqual(Buffer.from(await partial.arrayBuffer()),audioBytes.subarray(start));
  assert.equal((await get(audioStream,{range,cookie:'fixture=other'})).status,404);
 }
 const currentTag=(await get(audioStream,{},'HEAD')).headers.get('etag');
 for(const validator of ['"previous-version"','W/'+currentTag]){
  const rejected=await get(audioStream,{range:'bytes=5-9','if-match':validator,'if-none-match':currentTag});
  assert.equal(rejected.status,412);
  assert.equal((await rejected.arrayBuffer()).byteLength,0);
 }
 const pinned=await get(audioStream,{range:'bytes=5-9','if-match':currentTag});
 assert.equal(pinned.status,206);
 assert.deepEqual(Buffer.from(await pinned.arrayBuffer()),audioBytes.subarray(5,10));
 assert.equal((await get(audioStream,{'if-match':currentTag,cookie:'fixture=other'})).status,404);
 const modified=(await get(audioStream,{},'HEAD')).headers.get('last-modified');
 assert.ok(modified);
 const beforeUpload=new Date(Date.parse(modified)-1000).toUTCString();
 for(const [condition,expected] of [
  [{'if-modified-since':modified},304],[{'if-unmodified-since':beforeUpload},412],
  [{'if-match':currentTag,'if-unmodified-since':beforeUpload},206],
  [{'if-none-match':'"unrelated"','if-modified-since':modified},206]
 ]){
  const response=await get(audioStream,{range:'bytes=2-5',...condition});
  assert.equal(response.status,expected,JSON.stringify(condition));
  const body=Buffer.from(await response.arrayBuffer());
  assert.deepEqual(body,expected===206?audioBytes.subarray(2,6):Buffer.alloc(0));
 }
 assert.equal((await get(audioStream,{'if-modified-since':modified,cookie:'fixture=other'})).status,404);
 const playback=await run('python',['tools/cloud-practice/private_media_playback.py',base,out]);console.log(playback.stdout);
 const repeatMode=process.env.DG_RECONNECT_MODE?.startsWith('repeat');
 const reconnect=spawn('python',[repeatMode?'tools/cloud-practice/private_media_repeat.py':'tools/cloud-practice/private_media_reconnect.py',base,process.env.DG_RECONNECT_MODE||'after'],{stdio:['pipe','pipe','inherit']});
 const finished=new Promise((ok,fail)=>{reconnect.on('error',fail);reconnect.on('exit',code=>code===0?ok():fail(Error('Reconnect check exited '+code)))});
 let summary;
 for await(const line of createInterface({input:reconnect.stdout})){
  if(line==='withdraw'){
   await bucket.delete('enabled');
   reconnect.stdin.write('withdrawn\n');
  }else summary=JSON.parse(line);
 }
 await finished;
 assert.ok(summary);
 await writeFile(join(out,repeatMode?'repeat.json':process.env.DG_RECONNECT_MODE?.startsWith('switch')?'switch.json':'reconnect.json'),JSON.stringify(summary,null,2)+'\n');
 await bucket.delete('enabled');
 assert.equal((await get(stream,{range:'bytes=0-1','if-none-match':etag})).status,404);
 assert.equal((await get(detail+'/captions.vtt')).status,404);
 assert.equal((await get(audioStream,{range:'bytes=0-15'})).status,404);
 assert.equal(outbound,0);
 const result={localWorkerd:true,localR2:true,privateAudioSha256:audio.digest,mp4SHA256:digest,bytes:bytes.length,range:['0-1','suffix','open-ended'],statuses:[200,206,304,405,416,404],outbound,playback:JSON.parse(playback.stdout)};
 await writeFile(join(out,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await mf.dispose()}
