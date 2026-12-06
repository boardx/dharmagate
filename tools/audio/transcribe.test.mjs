import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runTranscription,reviewedMediaOptions,openListeningDesk} from './transcribe.mjs';
import {createPracticeApplication} from '../../apps/web/src/practice/application.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const put=(path,data)=>writeFile(path,JSON.stringify(data,null,2));
const get=async path=>JSON.parse(await readFile(path));
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'dg-local-asr-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const path=name=>join(dir,name);
 // A local fixture, never attached to a real catalogue item.
 const bytes=Buffer.alloc(44+32000);
 bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
 bytes.writeUInt32LE(16000,24);bytes.writeUInt32LE(32000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(32000,40);
 const sha=hash(bytes),job={ledger:'rights',asr:'saved',media:{id:'demo',assetId:'original',file:'wav',digest:sha,durationMs:1000,mime:'audio/wav',
  title:'fixture',license:'development only',source:'https://source.invalid/media',author:'test'},
  track:{assetId:'track',source:'https://source.invalid/track',lang:'en-US',label:'Fixture'}};
 const rights=[{assetId:'original',contentSha256:sha,status:'approved',rightsVersion:1,expiresAt:null,
  evidence:{snapshotSha256:'a'.repeat(64),reviewedBy:'test'},permissions:{derive:'allowed',public_display:'allowed'}}];
 const asr={format:'dharmagate-local-asr-v1',mediaSha256:sha,language:'en-US',engine:'fixture',engineVersion:'1',model:'test',modelVersion:'1',
  segments:[{start:0.1,end:0.4,text:'draft',confidence:0.4}]};
 await Promise.all([writeFile(path('wav'),bytes),put(path('job'),job),put(path('rights'),rights),put(path('saved'),asr)]);
 return {call:(cmd,...names)=>runTranscription([cmd,...names.map(path)]),path,rights,job,asr};
}

test('derivation requires the exact source and current explicit grant before using ASR',async t=>{
 const {call,path,rights,job,asr}=await fixture(t);
 rights[0].permissions.derive='denied';await put(path('rights'),rights);
 await assert.rejects(call('draft','job','out'),/RIGHTS_DENIED/);
 rights[0].permissions.derive='allowed';await put(path('rights'),rights);
 await put(path('saved'),{...asr,mediaSha256:'c'.repeat(64)});
 await assert.rejects(call('draft','job','out'),/ASR_SOURCE_OR_LANGUAGE_MISMATCH/);
 await put(path('job'),{...job,asr:null});
 await assert.rejects(call('draft','job','out'),/LOCAL_ASR_RESULT_REQUIRED/);
 await put(path('job'),{...job,track:{...job.track,lang:'zh-CN'}});
 await assert.rejects(call('recognize','job','out'),/ENGLISH_MODEL_ONLY/);
 await writeFile(path('wav'),'changed');
 await assert.rejects(call('draft','job','out'),/MEDIA_HASH_MISMATCH/);
});
test('saved ASR and reviewed corrections stay on the original PCM sample clock',async t=>{
 const {call,path,job,asr,rights}=await fixture(t);
 // Caller metadata allows three seconds; the pinned WAV contains only one.
 await put(path('job'),{...job,media:{...job.media,durationMs:3000}});
 await put(path('saved'),{...asr,segments:[{start:1.1,end:1.3,text:'past original'}]});
 await assert.rejects(call('draft','job','invalid'),/INVALID_CUE/);
 await put(path('saved'),asr);
 await call('draft','job','draft');
 assert.equal((await get(path('draft'))).durationMs,1000);
 await call('review-form','draft','form');
 const review=await get(path('form'));
 Object.assign(review,{reviewer:'development',reviewedAt:'2026-11-29T01:00:00Z'});
 Object.assign(review.cues[0],{checked:true,endMs:1100,reason:'outside source'});
 await put(path('form'),review);
 await assert.rejects(call('approve','job','draft','form','reviewed'),/INVALID_CUE/);
 review.cues[0].endMs=1000;await put(path('form'),review);
 await call('approve','job','draft','form','reviewed');
 const legacy=await get(path('reviewed'));
 legacy.cues[0].endMs=1200;
 await put(path('legacy'),legacy);
 rights.push({...rights[0],assetId:job.track.assetId,contentSha256:hash(await readFile(path('legacy')))});
 await put(path('rights'),rights);
 await assert.rejects(reviewedMediaOptions(path('job'),path('legacy')),/INVALID_CUE/);
});

test('reviewed edits preserve provenance and feed native captions, Range and current withdrawal decisions',async t=>{
 const {call,path,rights,job}=await fixture(t);
 await call('draft','job','draft');await call('review-form','draft','form');
 assert.equal((await get(path('draft'))).segments[0].reviewFlag,'low-confidence');
 const review=await get(path('form'));
 Object.assign(review,{reviewer:'synthetic form',reviewedAt:'2026-11-29T01:00:00Z'});
 await put(path('form'),review);
 await assert.rejects(call('approve','job','draft','form','v1'),/HUMAN_REVIEW_REQUIRED/);
 Object.assign(review.cues[0],{checked:true,text:'corrected term'});
 await put(path('form'),review);
 await assert.rejects(call('approve','job','draft','form','v1'),/CORRECTION_REASON_REQUIRED/);
 review.cues[0].reason='test correction';await put(path('form'),review);
 const v1=await call('approve','job','draft','form','v1');
 const artifact=await get(path('v1'));
 assert.equal(artifact.provenance.corrections[0].before.text,'draft');
 assert.equal(artifact.provenance.asr.sha256,hash(await readFile(path('saved'))));
 await assert.rejects(call('approve','job','draft','form','v1'),/EEXIST/);
 await assert.rejects(reviewedMediaOptions(path('job'),path('v1')),/PREVIEW_GRANTS_REQUIRED/);
 rights.push({...rights[0],assetId:'track',contentSha256:v1.sha256,permissions:{public_display:'allowed',metadata_index:'allowed'}});
 await put(path('rights'),rights);
 const app=createPracticeApplication({media:await reviewedMediaOptions(path('job'),path('v1'))});
 const fetch=(route,headers={})=>app.fetch(new Request('https://local.invalid/practice/media'+route,{headers}));
 assert.match(await(await fetch('?q=corrected')).text(),/demo\?t=100/);
 assert.match(await(await fetch('/demo/captions.vtt')).text(),/00:00:00.100 --> 00:00:00.400\ncorrected term/);
 assert.equal(await(await fetch('/demo/stream',{range:'bytes=0-3'})).text(),'RIFF');
 await put(path('job'),{...job,previous:'v1'});review.cues[0].text='revised term';await put(path('form'),review);
 const v2=await call('approve','job','draft','form','v2');
 assert.equal(v2.revision,2);assert.equal((await get(path('v2'))).supersedes,v1.sha256);
 rights[1].contentSha256=v2.sha256;rights[1].rightsVersion=2;await put(path('rights'),rights);
 assert.equal((await fetch('/demo/captions.vtt')).status,404);
 assert.doesNotMatch(await(await fetch('?q=corrected')).text(),/demo\?t=/);
 rights[0].permissions.derive='denied';await put(path('rights'),rights);
 await assert.rejects(reviewedMediaOptions(path('job'),path('v2')),/PREVIEW_GRANTS_REQUIRED/);
});

test('private listening desk pins the media, saves an independent term sample and respects withdrawal',async t=>{
 const {call,path,rights}=await fixture(t);
 await call('draft','job','draft');
 const desk=await openListeningDesk(path('job'),path('draft'),path('review'));
 t.after(()=>desk.close());
 const origin=new URL(desk.url).origin;
 const cue={number:1,startMs:100,endMs:400,text:'corrected term',reason:'development correction',checked:true,
  sample:{kind:'term',heard:'development term'}};
 const post=(data,site=origin)=>fetch(desk.url,{method:'POST',headers:{origin:site,'content-type':'application/json'},body:JSON.stringify(data)});
 const review={reviewer:'development proofreader',cues:[cue]};
 assert.equal((await post(review,'https://unrelated.invalid')).status,403);
 const range=await fetch(desk.url+'/media',{headers:{range:'bytes=0-3'}});
 assert.equal(range.status,206);assert.equal(await range.text(),'RIFF');
 assert.equal((await post({...review,cues:[{...cue,checked:false}]})).status,400);
 if(process.env.DG030_BROWSER==='1'){
  const {createRequire}=await import('node:module');
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
   const page=await browser.newPage({viewport:{width:390,height:800}});
   await page.goto(desk.url);
   const play=page.getByRole('button',{name:'核听此段'}),end=page.getByLabel('终点（毫秒）');
   await page.waitForFunction(()=>Number.isFinite(document.querySelector('audio').duration));
   await page.locator('audio').evaluate(el=>{el.playbackRate=0.25});
   await end.fill('950');await play.click();
   await page.waitForFunction(()=>!document.querySelector('audio').paused);
   await end.fill('90');await play.click();
   await page.getByText('请核对起止时间。').waitFor();
   assert.equal(await page.locator('audio').evaluate(el=>el.paused),true);
   await end.fill('2000');await play.click();
   assert.match(await page.getByRole('status').innerText(),/原始音轨/);
   assert.equal(await page.locator('audio').evaluate(el=>el.paused),true);
   await end.fill('400');await play.click();
   await page.waitForFunction(()=>document.querySelector('audio').currentTime>=0.1);
   await page.getByLabel('校订人').fill(review.reviewer);
   await page.getByLabel('字幕',{exact:true}).fill(cue.text);await page.getByLabel('修改原因').fill(cue.reason);
   await page.getByLabel('抽样时独立听到的词',{exact:false}).fill(cue.sample.heard);
   await page.getByLabel('已核对本段原音及时间').check();
   await page.getByRole('button',{name:'保存校订表'}).click();await page.getByText('已保存独立的校订表。').waitFor();
  }finally{await browser.close();}
 }else assert.equal((await post(review)).status,201);
 assert.equal((await post(review)).status,409);
 await call('approve','job','draft','review','captions');
 const artifact=await get(path('captions'));
 assert.deepEqual(artifact.provenance.samples,[{number:1,startMs:100,endMs:400,kind:'term',heard:'development term'}]);
 assert.equal(artifact.provenance.corrections.length,1);
 rights[0].status='withdrawn';await put(path('rights'),rights);
 assert.equal((await fetch(desk.url)).status,403);
 assert.equal((await fetch(desk.url+'/media',{headers:{range:'bytes=0-3'}})).status,403);
 assert.equal((await post(review)).status,403);
});

test('editorial target terms stay tied to the original and separate from listening samples',async t=>{
 const {call,path,job}=await fixture(t);
 const targets={mediaSha256:job.media.digest,source:job.media.source,terms:['right effort']};
 await put(path('job'),{...job,reviewTargets:'terms'});
 await put(path('terms'),{...targets,mediaSha256:'0'.repeat(64)});
 await assert.rejects(call('draft','job','draft'),/INVALID_REVIEW_TARGETS/);
 await put(path('terms'),targets);
 await call('draft','job','draft');
 const desk=await openListeningDesk(path('job'),path('draft'),path('review'));
 t.after(()=>desk.close());
 assert.match(await (await fetch(desk.url)).text(),/right effort/);
 await call('review-form','draft','form');
 const form=await get(path('form'));
 assert.equal(form.cues[0].checked,false);
 assert.equal(form.cues[0].sample,undefined);
 Object.assign(form,{reviewer:'synthetic review',reviewedAt:'2026-11-29T00:00:00Z'});
 form.cues[0].checked=true;
 await put(path('form'),form);
 await call('approve','job','draft','form','captions');
 const {provenance}=await get(path('captions'));
 assert.deepEqual(provenance.reviewTargets,{source:targets.source,terms:targets.terms});
 assert.equal(provenance.samples,undefined);
});

test('one listening sample can span several corrected ASR cues and pins both time boundaries',async t=>{
 const {call,path,asr}=await fixture(t);
 await put(path('saved'),{...asr,segments:[
  {start:0.1,end:0.3,text:'john'},{start:0.3,end:0.45,text:'s.'},{start:0.45,end:0.6,text:'would'}]});
 await call('draft','job','draft');await call('review-form','draft','form');
 const form=await get(path('form'));
 form.reviewer='synthetic fixture';form.reviewedAt='2026-11-29T01:00:00Z';
 for(const cue of form.cues)cue.checked=true;
 form.cues[0].startMs=95;form.cues[0].reason='fixture boundary';
 form.cues[2].endMs=580;form.cues[2].reason='fixture boundary';
 const sample=form.cues[0].sample={kind:'name',heard:'John Dashwood',through:4};
 await put(path('form'),form);
 await assert.rejects(call('approve','job','draft','form','track'),/INVALID_SAMPLE_SPAN/);
 sample.through=3;await put(path('form'),form);
 await call('approve','job','draft','form','track');
 const artifact=await get(path('track'));
 assert.deepEqual(artifact.provenance.samples,[{number:1,through:3,startMs:95,endMs:580,kind:'name',heard:'John Dashwood'}]);
 assert.equal(artifact.provenance.corrections.length,2);
 assert.equal(artifact.cues.length,3);
 // A human boundary edit can extend a middle cue beyond the final cue.
 form.cues[1].endMs=750;form.cues[1].reason='synthetic overlap';
 await put(path('form'),form);
 await call('approve','job','draft','form','overlap');
 const overlap=await get(path('overlap'));
 assert.equal(overlap.cues[2].endMs,580);
 assert.equal(overlap.provenance.samples[0].endMs,750);
});

test('extensible PCM WAV bounds saved ASR cues to the pinned audio frames',async t=>{
 const {call,path,job,asr,rights}=await fixture(t);
 const pcm=await readFile(path('wav'));
 const extension=Buffer.alloc(24);
 extension.writeUInt16LE(22);extension.writeUInt16LE(16,2);extension.writeUInt32LE(4,4);
 Buffer.from('0100000000001000800000aa00389b71','hex').copy(extension,8);
 const wav=Buffer.concat([pcm.subarray(0,36),extension,pcm.subarray(36)]);
 wav.writeUInt32LE(wav.length-8,4);wav.writeUInt32LE(40,16);wav.writeUInt16LE(0xfffe,20);
 await writeFile(path('wav'),wav);
 job.media.digest=hash(wav);job.media.durationMs=3000;
 rights[0].contentSha256=job.media.digest;asr.mediaSha256=job.media.digest;
 await put(path('job'),job);await put(path('rights'),rights);await put(path('saved'),asr);
 await call('draft','job','within');
 assert.equal((await get(path('within'))).durationMs,1000);
 asr.segments=[{start:1.2,end:1.4,text:'outside original'}];
 await put(path('saved'),asr);
 await assert.rejects(call('draft','job','outside'),/INVALID_CUE/);
 assert.equal(hash(await readFile(path('wav'))),job.media.digest);
});
