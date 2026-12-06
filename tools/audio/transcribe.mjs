import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {createHash,randomUUID} from 'node:crypto';
import {open,readFile,writeFile,link,unlink} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {evaluateRights} from '../../apps/web/src/rights-policy.mjs';
import {mediaByteRange} from '../../apps/web/src/practice/application.mjs';
import {sampleEnd,startTranscriptReviewDesk} from './transcript-review-desk.mjs';
import {startPreview} from '../cloud-practice/preview.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
const text=(s,max=2000)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
function check(ok,message){if(!ok)throw Error(message)}
function https(s){try{const url=new URL(s);return url.protocol==='https:'&&!url.username&&!url.password}catch{return false}}
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const encode=value=>JSON.stringify(value,null,2)+'\n';
const mimeTypes=new Map([['audio/wav','audio'],['audio/mpeg','audio'],['audio/ogg','audio'],['audio/mp4','audio'],['audio/webm','audio'],['video/mp4','video'],['video/webm','video']]);

async function writeNew(path,value){
 const tmp=path+'.'+randomUUID()+'.tmp',bytes=encode(value);
 await writeFile(tmp,bytes,{flag:'wx',mode:0o600});
 try{await link(tmp,path)}finally{await unlink(tmp)}
 return digest(bytes);
}
async function jobFrom(path){
 const job=await json(path),{media,track}=job;
 check(media&&track&&id(media.id)&&id(media.assetId)&&id(track.assetId)&&media.assetId!==track.assetId,'INVALID_SOURCE_IDS');
 check(sha(media.digest)&&https(media.source)&&text(media.title,200)&&text(media.author,200)&&text(media.license,200)&&mimeTypes.has(media.mime),'INVALID_MEDIA_METADATA');
 check(Number.isInteger(media.durationMs)&&media.durationMs>0&&media.durationMs<86400000,'INVALID_MEDIA_DURATION');
 check(https(track.source)&&text(track.label,120)&&/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(track.lang),'INVALID_TRACK_METADATA');
 check(text(media.file)&&text(job.ledger),'LOCAL_MEDIA_AND_LEDGER_REQUIRED');
 const local=file=>resolve(dirname(path),file);
 return {...job,media:{...media,file:local(media.file)},ledger:local(job.ledger),
  reviewTargets:job.reviewTargets?local(job.reviewTargets):null,
  asr:job.asr?local(job.asr):null,previous:job.previous?local(job.previous):null};
}
async function grant(job,assetId,purpose,expectedDigest){
 const rows=await json(job.ledger);
 check(Array.isArray(rows),'INVALID_RIGHTS_LEDGER');
 const matches=rows.filter(r=>r?.assetId===assetId);
 check(matches.length===1&&matches[0].contentSha256===expectedDigest,'RIGHTS_CONTENT_MISMATCH: '+assetId);
 const record=matches[0],decision=evaluateRights(record,purpose);
 check(decision.allowed,'RIGHTS_DENIED: '+assetId+' '+purpose+' '+decision.reason);
 return record;
}
// A RIFF/WAVE PCM sample count is exact. Skip metadata chunks using their padded lengths.
async function pcmWaveDuration(handle,size){
 async function header(position,length){
  const buffer=Buffer.alloc(length);
  let filled=0;
  while(filled<length){
   const {bytesRead}=await handle.read(buffer,filled,length-filled,position+filled);
   check(bytesRead>0,'TRUNCATED_WAVE');
   filled+=bytesRead;
  }
  return buffer;
 }
 if(size<12)return null;
 const riff=await header(0,12);
 if(riff.toString('ascii',0,4)!=='RIFF'||riff.toString('ascii',8,12)!=='WAVE')return null;
 const end=8+riff.readUInt32LE(4);
 check(end<=size,'TRUNCATED_WAVE');
 let sampleRate,blockAlign,dataBytes;
 for(let pos=12;pos+8<=end;){
  const chunk=await header(pos,8),type=chunk.toString('ascii',0,4),length=chunk.readUInt32LE(4);
  pos+=8;
  check(pos+length<=end,'TRUNCATED_WAVE_CHUNK');
  if(type==='fmt '){
   check(length>=16&&sampleRate===undefined,'INVALID_WAVE_FORMAT');
   const format=await header(pos,16);
   let tag=format.readUInt16LE(0);
   if(tag===0xfffe){
    // WAVEFORMATEXTENSIBLE identifies PCM or IEEE float with a subtype GUID.
    check(length>=40,'INVALID_WAVE_FORMAT');
    const extension=await header(pos+16,24);
    const extensionBytes=extension.readUInt16LE(0);
    check(extensionBytes>=22&&18+extensionBytes<=length,'INVALID_WAVE_FORMAT');
    if(extension.subarray(12).toString('hex')!=='00001000800000aa00389b71')return null;
    tag=extension.readUInt32LE(8);
   }
   if(![1,3].includes(tag))return null;
   sampleRate=format.readUInt32LE(4);
   blockAlign=format.readUInt16LE(12);
   const channels=format.readUInt16LE(2),bits=format.readUInt16LE(14);
   check(sampleRate>0&&channels>0&&bits>0&&blockAlign===channels*Math.ceil(bits/8),'INVALID_WAVE_FORMAT');
  }else if(type==='data'){
   check(dataBytes===undefined,'AMBIGUOUS_WAVE_DATA');
   dataBytes=length;
  }
  pos+=length+(length%2);
 }
 if(dataBytes===undefined||sampleRate===undefined)return null;
 check(dataBytes%blockAlign===0,'INCOMPLETE_WAVE_SAMPLE');
 return Math.round(dataBytes/blockAlign*1000/sampleRate);
}
async function withMediaFile(job,fn){
 const handle=await open(job.media.file,'r');
 try{
  const info=await handle.stat();
  check(info.isFile()&&info.size>0,'LOCAL_MEDIA_FILE_REQUIRED');
  const hash=createHash('sha256');
  for await(const chunk of handle.createReadStream({autoClose:false}))hash.update(chunk);
  check(hash.digest('hex')===job.media.digest,'MEDIA_HASH_MISMATCH');
  const measured=job.media.mime==='audio/wav'?await pcmWaveDuration(handle,info.size):null;
  return await fn(handle,info.size,Math.min(job.media.durationMs,measured??job.media.durationMs));
 }finally{await handle.close()}
}
const milliseconds=value=>Math.round(value*1000);
function validateSegments(rows,durationMs){
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=10000,'INVALID_SEGMENT_COUNT');
 rows.forEach((r,i)=>check(Number.isInteger(r.startMs)&&Number.isInteger(r.endMs)&&r.startMs>=0&&r.startMs<r.endMs&&
  r.endMs<=durationMs&&(!i||r.startMs>=rows[i-1].startMs)&&text(r.text),'INVALID_CUE: '+i));
}
async function buildDraft(job){
 const before=await grant(job,job.media.assetId,'derive',job.media.digest);
 const durationMs=await withMediaFile(job,(_handle,_size,duration)=>duration);
 check(job.asr,'LOCAL_ASR_RESULT_REQUIRED: supply job.asr from an offline engine with its model; no engine or model is configured');
 let bytes;
 try{bytes=await readFile(job.asr)}catch(error){
  if(error.code==='ENOENT')throw Error('LOCAL_ASR_RESULT_MISSING: run your local model or supply its saved result');
  throw error;
 }
 const asr=JSON.parse(bytes);
 check(asr.format==='dharmagate-local-asr-v1'&&asr.mediaSha256===job.media.digest&&asr.language===job.track.lang,'ASR_SOURCE_OR_LANGUAGE_MISMATCH');
 check(text(asr.engine,100)&&text(asr.engineVersion,100)&&text(asr.model,200)&&text(asr.modelVersion,200),'ASR_ENGINE_AND_MODEL_VERSION_REQUIRED');
 check(Array.isArray(asr.segments)&&asr.segments.length<=10000,'INVALID_SEGMENTS');
 const segments=asr.segments.map((r,i)=>{
  check(r&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=0&&r.end>r.start,'INVALID_ASR_TIMECODE: '+i);
  const confidence=r.confidence??null;
  check(confidence===null||(Number.isFinite(confidence)&&confidence>=0&&confidence<=1),'INVALID_CONFIDENCE: '+i);
  return {number:i+1,startMs:milliseconds(r.start),endMs:milliseconds(r.end),text:r.text,confidence,
   reviewFlag:confidence===null?'unknown-confidence':confidence<0.8?'low-confidence':'check-terms'};
 });
 validateSegments(segments,durationMs);
 let reviewTargets;
 if(job.reviewTargets){
  const targets=await json(job.reviewTargets);
  check(targets.mediaSha256===job.media.digest&&https(targets.source)&&Array.isArray(targets.terms)&&
   targets.terms.length>0&&targets.terms.length<=100&&targets.terms.every(term=>text(term,160)),'INVALID_REVIEW_TARGETS');
  reviewTargets={source:targets.source,terms:targets.terms};
 }
 const after=await grant(job,job.media.assetId,'derive',job.media.digest);
 check(after.rightsVersion===before.rightsVersion&&after.evidence.snapshotSha256===before.evidence.snapshotSha256,'DERIVATION_GRANT_CHANGED');
 return {format:'dharmagate-transcript-draft-v1',mediaId:job.media.id,mediaAssetId:job.media.assetId,mediaSha256:job.media.digest,
  source:job.media.source,durationMs,trackAssetId:job.track.assetId,lang:job.track.lang,
  deriveRightsVersion:after.rightsVersion,deriveEvidenceSha256:after.evidence.snapshotSha256,
  ...(reviewTargets?{reviewTargets}:{}),asr:{sha256:digest(bytes),engine:asr.engine,engineVersion:asr.engineVersion,model:asr.model,modelVersion:asr.modelVersion},segments};
}
function validateReview(draft,draftHash,review){
 check(review.draftSha256===draftHash&&text(review.reviewer,160)&&typeof review.reviewedAt==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(review.reviewedAt)&&Number.isFinite(Date.parse(review.reviewedAt)),'REVIEW_IDENTITY_DATE_OR_DIGEST_REQUIRED');
 check(Array.isArray(review.cues)&&review.cues.length===draft.segments.length,'INCOMPLETE_HUMAN_REVIEW');
 const corrections=[],samples=[];
 const cues=review.cues.map((r,i)=>{
  const old=draft.segments[i];
  check(r?.checked===true&&r.number===old.number,'HUMAN_REVIEW_REQUIRED: '+old.number);
  if(r.sample!==undefined){
   check(['name','term'].includes(r.sample?.kind)&&text(r.sample?.heard,160),'INVALID_LISTENING_SAMPLE: '+old.number);
   const through=r.sample.through===undefined?old.number:r.sample.through;
   check(Number.isSafeInteger(through)&&through>=old.number&&through<=review.cues.length,'INVALID_SAMPLE_SPAN: '+old.number);
   const endMs=sampleEnd(old.number,through,index=>review.cues[index]?.endMs);
   check(Number.isSafeInteger(endMs)&&endMs>r.startMs,'INVALID_SAMPLE_SPAN: '+old.number);
   samples.push({number:old.number,...(through===old.number?{}:{through}),startMs:r.startMs,endMs,kind:r.sample.kind,heard:r.sample.heard});
  }
  const cue={startMs:r.startMs,endMs:r.endMs,text:r.text};
  if(cue.text!==old.text||cue.startMs!==old.startMs||cue.endMs!==old.endMs){
   check(text(r.reason,500),'CORRECTION_REASON_REQUIRED: '+old.number);
   corrections.push({number:old.number,before:{startMs:old.startMs,endMs:old.endMs,text:old.text},after:cue,reason:r.reason});
  }
  return cue;
 });
 validateSegments(cues,draft.durationMs);
 return {cues,corrections,samples};
}
async function reviewed(job,draftFile,reviewFile){
 const draftBytes=await readFile(draftFile),draft=await buildDraft(job);
 check(draftBytes.equals(Buffer.from(encode(draft))),'STALE_DRAFT: regenerate and review the current source');
 const reviewBytes=await readFile(reviewFile),review=JSON.parse(reviewBytes);
 const {cues,corrections,samples}=validateReview(draft,digest(draftBytes),review);
 let revision=1,supersedes=null;
 if(job.previous){
  const previousBytes=await readFile(job.previous),prior=JSON.parse(previousBytes);
  check(prior.format==='dharmagate-reviewed-captions-v1'&&prior.track.assetId===job.track.assetId&&prior.track.mediaDigest===job.media.digest&&
   prior.track.mediaAssetId===job.media.assetId&&prior.track.mediaId===job.media.id&&prior.track.lang===job.track.lang&&Number.isSafeInteger(prior.revision)&&prior.revision>=1,'INVALID_PREVIOUS_REVISION');
  revision=prior.revision+1;supersedes=digest(previousBytes);
 }
 const finalGrant=await grant(job,job.media.assetId,'derive',job.media.digest);
 check(finalGrant.rightsVersion===draft.deriveRightsVersion&&finalGrant.evidence.snapshotSha256===draft.deriveEvidenceSha256,'DERIVATION_GRANT_CHANGED');
 return {format:'dharmagate-reviewed-captions-v1',revision,supersedes,track:{...job.track,mediaId:job.media.id,mediaAssetId:job.media.assetId,mediaDigest:job.media.digest},cues,
  provenance:{source:draft.source,...(draft.reviewTargets?{reviewTargets:draft.reviewTargets}:{}),deriveRightsVersion:draft.deriveRightsVersion,deriveEvidenceSha256:draft.deriveEvidenceSha256,draftSha256:digest(draftBytes),
   reviewSha256:digest(reviewBytes),reviewer:review.reviewer,reviewedAt:review.reviewedAt,asr:draft.asr,corrections,...(samples.length?{samples}:{})}};
}

async function pinnedMedia(job){
 return withMediaFile(job,async(handle,size,durationMs)=>{
  check(size<=256*1024*1024,'LOCAL_PREVIEW_LIMIT: use an authorized Range reader for files larger than 256 MiB');
  const buffer=Buffer.alloc(size);
  let offset=0;
  while(offset<size){
   const read=await handle.read(buffer,offset,size-offset,offset);
   check(read.bytesRead>0,'MEDIA_CHANGED_DURING_READ');
   offset+=read.bytesRead;
  }
  check(digest(buffer)===job.media.digest,'MEDIA_CHANGED_DURING_READ');
  return {bytes:buffer,durationMs};
 });
}

/** Explicit local development adapter. Reads current grants on every media or caption request. */
export async function reviewedMediaOptions(jobFile,captionFile){
 const job=await jobFrom(jobFile),captionBytes=await readFile(captionFile),captionDigest=digest(captionBytes),artifact=JSON.parse(captionBytes);
 check(artifact.format==='dharmagate-reviewed-captions-v1'&&Number.isSafeInteger(artifact.revision)&&artifact.revision>0&&
  artifact.track.mediaId===job.media.id&&artifact.track.assetId===job.track.assetId&&artifact.track.mediaAssetId===job.media.assetId&&
  artifact.track.mediaDigest===job.media.digest&&artifact.track.lang===job.track.lang&&artifact.track.source===job.track.source,'REVIEWED_SOURCE_MISMATCH');
 const record=async asset=>{
  const source=asset===job.media.assetId;
  if(!source&&asset!==job.track.assetId)return null;
  try{
   if(!source)await grant(job,job.media.assetId,'derive',job.media.digest);
   return await grant(job,asset,'public_display',source?job.media.digest:captionDigest);
  }catch{return null}
 };
 check(await record(job.media.assetId)&&await record(job.track.assetId),'PREVIEW_GRANTS_REQUIRED: approve public_display for the exact media and reviewed caption digests, and derive for the media');
 // Keep one verified copy in memory for the lifetime of this loopback preview. Streaming
 // each Range response from the original path could serve a file edited after hashing.
 const {bytes,durationMs}=await pinnedMedia(job);
 validateSegments(artifact.cues,durationMs);
 const {id:mediaId,assetId,title,author,license,source,digest:mediaDigest,mime}=job.media;
 return {additionalMedia:[{id:mediaId,assetId,title,author,license,source,digest:mediaDigest,kind:mimeTypes.get(mime)}],tracks:[artifact.track],ledger:{getCurrent:record},
  async loadCues(trackId,mediaHash){
   check(trackId===job.track.assetId&&mediaHash===mediaDigest,'TRACK_IDENTITY_MISMATCH');
   return artifact.cues;
  },
  async readMedia(requested,request){
   check(requested===mediaId,'MEDIA_IDENTITY_MISMATCH');
   const etag='"'+mediaDigest+'"',ifRange=request.headers.get('if-range');
   const range=request.method==='GET'&&(!ifRange||ifRange===etag)?mediaByteRange(request.headers.get('range'),bytes.length):null;
   const headers={'accept-ranges':'bytes','content-type':mime,etag};
   if(range===false)return new Response(null,{status:416,headers:{...headers,'content-range':'bytes */'+bytes.length}});
   const body=range?bytes.subarray(range.start,range.end+1):bytes;
   headers['content-length']=String(body.length);
   if(range)headers['content-range']=`bytes ${range.start}-${range.end}/${bytes.length}`;
   return new Response(request.method==='HEAD'?null:body,{status:range?206:200,headers});
  }};
}

async function recognize(job){
 const before=await grant(job,job.media.assetId,'derive',job.media.digest);
 check(['audio/wav','audio/mpeg'].includes(job.media.mime),'UNSUPPORTED_ASR_MEDIA: use an original MP3 or mono 16 kHz 16-bit PCM WAV');
 check(['en','en-us'].includes(job.track.lang.toLowerCase()),'ENGLISH_MODEL_ONLY: supply a saved ASR result for other languages');
 const result=await withMediaFile(job,async handle=>{
  const child=spawn('python3',['-B',fileURLToPath(new URL('./pocketsphinx_asr.py',import.meta.url)),job.media.digest,job.track.lang,job.media.mime],{stdio:['pipe','pipe','pipe']});
  const output=[],errors=[];
  child.stdout.on('data',chunk=>output.push(chunk));
  child.stderr.on('data',chunk=>errors.push(chunk));
  const done=new Promise((resolve,reject)=>{
   child.once('error',error=>reject(Error('OFFLINE_ASR_PYTHON_UNAVAILABLE: '+error.message)));
   child.once('close',resolve);
  });
  const input=pipeline(handle.createReadStream({start:0,autoClose:false}),child.stdin);
  const [exit,write]=await Promise.allSettled([done,input]);
  if(exit.status==='rejected')throw exit.reason;
  check(exit.value===0,'OFFLINE_ASR_FAILED: '+Buffer.concat(errors).toString().trim().slice(-1500));
  if(write.status==='rejected')throw write.reason;
  return JSON.parse(Buffer.concat(output).toString());
 });
 const after=await grant(job,job.media.assetId,'derive',job.media.digest);
 check(before.rightsVersion===after.rightsVersion&&before.evidence.snapshotSha256===after.evidence.snapshotSha256,'DERIVATION_GRANT_CHANGED');
 return result;
}

export async function openListeningDesk(jobFile,draftFile,output){
 const job=await jobFrom(jobFile),draft=await buildDraft(job),stored=await readFile(draftFile);
 check(stored.equals(Buffer.from(encode(draft))),'STALE_DRAFT');
 const {bytes}=await pinnedMedia(job),draftSha256=digest(stored);
 const authorize=async()=>{
  try{const g=await grant(job,job.media.assetId,'derive',job.media.digest);
   return g.rightsVersion===draft.deriveRightsVersion&&g.evidence.snapshotSha256===draft.deriveEvidenceSha256;
  }catch{return false;}
 };
 check(await authorize(),'DERIVATION_GRANT_CHANGED');
 return startTranscriptReviewDesk({draft,media:job.media,bytes,authorize,async save(input){
  const review={draftSha256,reviewer:input.reviewer,reviewedAt:new Date().toISOString(),cues:input.cues};
  validateReview(draft,draftSha256,review);
  check(await authorize(),'DERIVATION_GRANT_CHANGED');
  await writeNew(output,review);
 }});
}

export async function runTranscription(argv){
 const [command,...paths]=argv;
 if(command==='listen'&&paths.length===3){
  const desk=await openListeningDesk(...paths);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void desk.close());
  return {url:desk.url};
 }
 if(command==='recognize'&&paths.length===2){
  const job=await jobFrom(paths[0]);
  return {sha256:await writeNew(paths[1],await recognize(job))};
 }
 if(command==='draft'&&paths.length===2){
  const job=await jobFrom(paths[0]);
  return {sha256:await writeNew(paths[1],await buildDraft(job))};
 }
 if(command==='review-form'&&paths.length===2){
  const bytes=await readFile(paths[0]),draft=JSON.parse(bytes);
  check(draft.format==='dharmagate-transcript-draft-v1','TRANSCRIPT_DRAFT_REQUIRED');
  return {sha256:await writeNew(paths[1],{draftSha256:digest(bytes),reviewer:'',reviewedAt:'',
   cues:draft.segments.map(({number,startMs,endMs,text,reviewFlag})=>({number,startMs,endMs,text,reviewFlag,checked:false,reason:''}))})};
 }
 if(command==='approve'&&paths.length===4){
  const job=await jobFrom(paths[0]),result=await reviewed(job,paths[1],paths[2]);
  return {assetId:job.track.assetId,revision:result.revision,sha256:await writeNew(paths[3],result)};
 }
 if(command==='preview'&&paths.length===2){
  const media=await reviewedMediaOptions(paths[0],paths[1]);
  const preview=await startPreview({host:'127.0.0.1',port:0,media});
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void preview.close());
  return {url:preview.url+'/practice/media/'+media.additionalMedia[0].id};
 }
 throw Error('Usage: listen JOB DRAFT REVIEW_OUT | recognize JOB OUT | draft JOB OUT | review-form DRAFT OUT | approve JOB DRAFT REVIEW OUT | preview JOB APPROVED');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await runTranscription(process.argv.slice(2))))}
 catch(error){console.error(error.message);process.exitCode=1}
}
