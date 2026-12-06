import {mediaByteRange,mediaPrecondition,r2MediaResponse} from './r2-media.mjs';
export {mediaByteRange} from './r2-media.mjs';
import {INSTRUMENT_SOUNDS} from './instrument-catalogue.mjs';
import {BACKGROUND_TRACKS} from './background-catalogue.mjs';
import {recordingAssets,recordingLicenses} from './recordings.generated.mjs';
import assets from './assets.generated.mjs';
import {createPracticeMediaBrowser} from './media-browser.mjs';
import {MEDIA_PLAYER_CLIENT} from './media-player.mjs';
import {chantArtworkPath,chantArtworkResponse} from '../chant/artwork.mjs';
import {chantPage} from '../chant/page.mjs';
import {practicePage} from './page.mjs';
import {renderEvidence as evidence} from './evidence.mjs';
const css=assets.css;
const INSTRUMENT_MODULE='export const INSTRUMENT_SOUNDS=Object.freeze('+JSON.stringify(INSTRUMENT_SOUNDS)+'.map(s=>Object.freeze({...s,recording:Object.freeze(s.recording)})));';

const decodedRecordings=new Map();
function recordingBytes(path,asset){
 if(!decodedRecordings.has(path)){const binary=atob(asset.base64),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);decodedRecordings.set(path,bytes)}
 return decodedRecordings.get(path);
}
function recordingResponse(request,path,headers){
 if(path==='/practice/audio/licenses.json'){const text=JSON.stringify(recordingLicenses);return new Response(request.method==='HEAD'?null:text,{headers:{...headers,'content-type':'application/json;charset=utf-8','content-length':String(new TextEncoder().encode(text).byteLength)}})}
 if(!Object.hasOwn(recordingAssets,path))return new Response(request.method==='HEAD'?null:'Not found',{status:404,headers});
 const asset=recordingAssets[path],etag='"'+asset.sha256+'"',mediaHeaders={...headers,'content-type':'audio/mpeg','content-length':String(asset.bytes),'accept-ranges':'bytes','cache-control':'public, max-age=31536000, immutable, no-transform',etag};
 const precondition=mediaPrecondition(request,etag,mediaHeaders);
 if(precondition)return precondition;
 // Range is defined for GET; HEAD retains the full representation headers without a body.
 const ifRange=request.headers.get('if-range'),range=request.method==='GET'&&(!ifRange||ifRange===etag)?mediaByteRange(request.headers.get('range'),asset.bytes):null;
 if(range===false)return new Response(null,{status:416,headers:{...mediaHeaders,'content-range':'bytes */'+asset.bytes,'content-length':'0'}});
 if(range)return new Response(recordingBytes(path,asset).subarray(range.start,range.end+1),{status:206,headers:{...mediaHeaders,'content-range':`bytes ${range.start}-${range.end}/${asset.bytes}`,'content-length':String(range.end-range.start+1)}});
 return new Response(request.method==='HEAD'?null:recordingBytes(path,asset),{headers:mediaHeaders});
}


// Seven explicit catalogue keys only. This path never searches or reuses another bucket.
const backgroundMedia=new Map();
for(const track of BACKGROUND_TRACKS){const r=track.recording;if(!r||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<=0||r.storageKey!=='practice-background/v1/'+r.sha256+'.mp3'||r.mediaUrl!=='/practice/audio/background/'+r.sha256.slice(0,16)+'.mp3'||r.licenseVerified!==true||backgroundMedia.has(r.mediaUrl))throw Error('INVALID_FIXED_BACKGROUND_CATALOGUE');backgroundMedia.set(r.mediaUrl,r)}
if(backgroundMedia.size!==7)throw Error('UNEXPECTED_BACKGROUND_CATALOGUE_SIZE');
for(const item of INSTRUMENT_SOUNDS){const r=item.recording;if(item.recorded!==true||item.available!==true||!r||r.licenseVerified!==true||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<=0||r.storageKey!=='practice-instruments/v1/'+r.sha256+'.mp3'||r.mediaUrl!=='/practice/audio/'+r.sha256.slice(0,16)+'-instrument.mp3'||backgroundMedia.has(r.mediaUrl))throw Error('INVALID_FIXED_INSTRUMENT_CATALOGUE');backgroundMedia.set(r.mediaUrl,r)}
if(INSTRUMENT_SOUNDS.length!==3||backgroundMedia.size!==10)throw Error('UNEXPECTED_FIXED_AUDIO_SIZE');
function backgroundResponse(request,path,env,headers){
 const recording=backgroundMedia.get(path);
 if(!recording)return new Response(request.method==='HEAD'?null:'Not found',{status:404,headers});
 return r2MediaResponse(request,recording,env?.AUDIO_STORAGE,headers);
}

const chantModules={
 '/practice/chant/client.js':assets.chantClient,
 '/practice/chant/model.js':assets.chantModel.replace("'../practice/timer.mjs'","'/practice/timer-model.js'"),
 '/practice/chant/community-client.js':assets.chantCommunity,
 '/practice/chant/record-receipts.js':assets.chantReceipts,
 '/practice/chant/live.js':assets.chantLive
};

async function renderChantPage(request,headers,localOnly,accountGoal,accountRecords){
 const nonce=crypto.randomUUID().replaceAll('-','');
 let activeGoal=null;
 if(accountGoal&&new URL(request.url).searchParams.get('account-goal')==='1'){
   activeGoal=await accountGoal.current(request);
   if(activeGoal===null)return new Response(null,{status:303,headers:{...headers,location:accountGoal.path}});
   if(!Number.isSafeInteger(activeGoal)||activeGoal<0||activeGoal>1000000000||activeGoal%10!==0)
     return new Response(null,{status:503,headers});
 }
 return new Response(request.method==='HEAD'?null:chantPage({nonce,css:assets.chantCss,localOnly,accountGoal:Boolean(accountGoal),accountRecords,activeGoal,hasBuddhaArtwork:true}),{
  headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':`default-src 'none'; script-src 'self'; style-src 'nonce-${nonce}'; connect-src ${localOnly?"'none'":"'self'"}; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}
 });
}

export function createPracticeApplication({research={},media,chantCommunity,accountGoal,accountRecords=false}={}){
 const fetchMedia=createPracticeMediaBrowser(media);
 return {async fetch(request,env={}){const path=new URL(request.url).pathname;if(accountGoal&&path===accountGoal.path)return accountGoal.fetch(request);if(chantCommunity&&path.startsWith('/api/chant/'))return chantCommunity.fetch(request,env);if(path==='/practice/portal.css'||path==='/practice/portal.js')return null;if(path!=='/practice'&&!path.startsWith('/practice/'))return null;const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});if(path==='/practice/media/player.js')return new Response(request.method==='HEAD'?null:MEDIA_PLAYER_CLIENT,{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});if(path==='/practice/media'||path.startsWith('/practice/media/'))return fetchMedia(request,env);if(path===chantArtworkPath)return chantArtworkResponse(request);if(path==='/practice/chant'||path==='/practice/chant/')return renderChantPage(request,headers,!chantCommunity,accountGoal,accountRecords);if(path.startsWith('/practice/audio/')){
 const readRecording=()=>backgroundMedia.has(path)||path.startsWith('/practice/audio/background/')?backgroundResponse(request,path,env,headers):recordingResponse(request,path,headers);
 const managed=await fetchMedia(request,env,readRecording);
 return managed||readRecording();
 }const files={...chantModules,'/practice/arrangement-tabs.js':assets.arrangementTabs,'/practice/dashboard.js':assets.dashboard,'/practice/background-audio.js':assets.backgroundAudio,'/practice/background-catalogue.mjs':assets.backgroundCatalogue,'/practice/sound-catalogue.mjs':assets.catalogue,'/practice/instrument-catalogue.mjs':INSTRUMENT_MODULE,'/practice/client.js':assets.client,'/practice/timer-model.js':assets.timer,'/practice/audio-engine.js':assets.audio,'/practice/persistence.js':assets.persistence,'/practice/persistence.mjs':assets.persistence,'/practice/cue-schedule.js':assets.cueSchedule,'/practice/progress-model.js':assets.progress,'/practice/plan-model.js':assets.plan,'/practice/coordinator.js':assets.coordinator,'/practice/backup.mjs':assets.backup,'/practice/export-file.js':assets.exportFile,'/practice/history-plan.js':assets.historyPlan,'/practice/history-view.js':assets.historyView,'/practice/history-browser.js':assets.historyBrowser};if(Object.hasOwn(files,path))return new Response(request.method==='HEAD'?null:files[path],{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});if(!['/practice','/practice/','/practice/timer','/practice/sounds','/practice/history'].includes(path))return new Response('Not found',{status:404,headers});const nonce=crypto.randomUUID().replaceAll('-','');const html=practicePage({nonce,css,accountRecords,evidence:evidence(research),view:path.endsWith('/sounds')?'sounds':path.endsWith('/history')?'history':'timer'});return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':`default-src 'none'; script-src 'self'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'none'; media-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}})}};
}
