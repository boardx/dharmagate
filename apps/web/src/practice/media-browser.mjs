import {privateR2Catalogue} from './private-r2-media.mjs';
import {createRightsGuard} from '../rights-policy.mjs';
import {HUB_CSS} from '../learning-hubs.mjs';
import {SOUNDS} from './sound-catalogue.mjs';

const root='/practice/media';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function sourceURL(value){
 try{const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href}catch{}
 return null;
}
const shipped=SOUNDS.filter(r=>r.available&&r.recorded&&r.recording?.licenseVerified).map(r=>({
 id:r.id,title:r.name,kind:'audio',digest:r.recording.sha256,author:r.recording.author||r.author,
 source:r.recording.source,license:r.recording.license,licenseURL:sourceURL(r.recording.licenseURL),mediaUrl:r.recording.mediaUrl,changes:r.recording.changes
}));
function timestamp(ms){
 return new Date(ms).toISOString().slice(11,23);
}
function validCues(cues){
 if(!Array.isArray(cues)||!cues.length||cues.length>10000)return false;
 return cues.every((cue,i)=>cue&&Number.isInteger(cue.startMs)&&Number.isInteger(cue.endMs)&&
  cue.startMs>=0&&cue.startMs<cue.endMs&&cue.endMs<86400000&&(!i||cue.startMs>=cues[i-1].startMs)&&
  typeof cue.text==='string'&&cue.text.trim()&&cue.text.length<=2000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(cue.text));
}

function documentPage(request,title,content,withPlayer=false,privateMedia=false){
 const nonce=crypto.randomUUID().replaceAll('-','');
 const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · 达摩之门</title><style nonce="${nonce}">${HUB_CSS}
 audio,video{display:block;width:min(100%,48rem);margin:1rem 0}video{background:#191e1b}input[type=search]{max-width:100%;font:inherit}button{font:inherit}li{margin:.6rem 0}label{margin-right:.7rem}
 </style>${withPlayer?'<script type="module" src="/practice/media/player.js"></script>':''}</head><body><main><a href="/practice/sounds">返回声音体验</a><h1>${esc(title)}</h1>${content}</main></body></html>`;
 return new Response(request.method==='HEAD'?null:html,{headers:{
  'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer',
  'x-content-type-options':'nosniff','content-security-policy':`default-src 'none'; style-src 'nonce-${nonce}'; script-src 'self'; media-src 'self'; ${privateMedia?"connect-src 'self'; ":''}form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
 }});
}
function searchForm(q){return `<form method="get"><label>检索已获准使用的字幕片段 <input type="search" name="q" maxlength="120" value="${esc(q)}"></label><button>搜索</button></form>`}
function matchingCues(cues,q){
 const needle=q.normalize('NFKC').toLocaleLowerCase();
 return cues.filter(cue=>cue.text.normalize('NFKC').toLocaleLowerCase().includes(needle));
}
function resultRows(item,track,cues){
 return cues.map(c=>`<li><a href="${root}/${item.id}?t=${c.startMs}" data-seek="${c.startMs}" data-media="${item.id}">${timestamp(c.startMs)} · ${esc(item.title)}</a>　${esc(c.text)}　<a href="${esc(track.source)}">字幕出处</a></li>`).join('');
}

export function createPracticeMediaBrowser({additionalMedia=[],privateR2,tracks=[],managedRecordings=[],ledger,loadCues,readMedia}={}){
 const catalogue=new Map(shipped.map(item=>[item.id,item])),managedPaths=new Map();
 for(const entry of managedRecordings){
  const item=catalogue.get(entry?.id);
  if(!item || !validId(entry.assetId) || !ledger || managedPaths.has(item.mediaUrl))throw Error('INVALID_MANAGED_RECORDING');
  catalogue.set(item.id,{...item,assetId:entry.assetId});
  managedPaths.set(item.mediaUrl,entry.assetId);
 }
 for(const item of additionalMedia){
  if(!validId(item?.id)||catalogue.has(item.id)||!sha(item.digest)||!['audio','video'].includes(item.kind)||
   !sourceURL(item.source)||!item.title||!item.author||!item.license||!validId(item.assetId)||!ledger||!readMedia)throw Error('INVALID_MEDIA_SOURCE');
  catalogue.set(item.id,{id:item.id,digest:item.digest,kind:item.kind,source:item.source,title:item.title,author:item.author,license:item.license,assetId:item.assetId});
 }
 if(privateR2){
  for(const item of privateR2Catalogue(privateR2)){
   if(!ledger||!validId(item.id)||catalogue.has(item.id)||!item.title||!item.author||!item.license)throw Error('INVALID_PRIVATE_MEDIA_SOURCE');
   catalogue.set(item.id,item);
  }
 }
 const trackByMedia=new Map();
 for(const track of tracks){
  const item=catalogue.get(track?.mediaId);
  if(!item||track.mediaDigest!==item.digest||!validId(track.assetId)||(!item.privateMedia&&!sourceURL(track.source))||
   !validId(track.mediaAssetId)||item.assetId&&item.assetId!==track.mediaAssetId||
   !/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(track.lang)||!track.label||
   trackByMedia.has(item.id)||!ledger||!loadCues)throw Error('INVALID_CAPTION_SOURCE');
  trackByMedia.set(item.id,item.privateMedia?{...track,source:root+'/'+item.id+'#provenance'}:track);
 }
 return async function fetchMedia(request,env,readRecording){
  const url=new URL(request.url),path=url.pathname;
  if(path!==root&&!path.startsWith(root+'/')&&!managedPaths.has(path))return null;
  const guard=ledger&&createRightsGuard({ledger:{getCurrent:id=>ledger.getCurrent(id,request,env)}});
  const unavailable=()=>new Response(null,{status:404,headers:{'cache-control':'private, no-store'}});
  const protect=(ids,purpose,load)=>guard.read({assetIds:ids,purpose},load);
  async function withMedia(item,load){
   if(!item.assetId)return load();
   let result;
   try{
    if(item.privateMedia&&!(await item.canRead(request)))return null;
    result=await protect([item.assetId],'public_display',async()=>{result=await load();return result});
    if(item.privateMedia&&!(await item.canRead(request)))throw Error('PRIVATE_MEDIA_UNAVAILABLE');
    return result;
   }catch{
    if(result instanceof Response)await result.body?.cancel().catch(()=>{});
    return null;
   }
  }
  if(managedPaths.has(path)){
   const result=await withMedia({assetId:managedPaths.get(path)},readRecording);
   if(!result)return unavailable();
   const headers=new Headers(result.headers);
   headers.set('cache-control','private, no-store');
   return new Response(result.body,{status:result.status,headers});
  }
  async function readCaptions(item,search=false){
   const track=trackByMedia.get(item.id);
   if(!track)return null;
   const ids=[track.mediaAssetId,track.assetId];
   const load=async()=>{
    const cues=await loadCues(track.assetId,item.digest,env);
    if(!validCues(cues))return null;
    return {track,cues};
   };
   try{
    return await protect(ids,'public_display',()=>search?protect([track.assetId],'metadata_index',load):load());
   }catch{return null}
  }
  const q=(url.searchParams.get('q')||'').trim().slice(0,120);
  if(path===root||path===root+'/'){
   const list=[],hits=[];
   let count=0;
   for(const item of catalogue.values()){
    const entry=await withMedia(item,async()=>{
     let results='',matches=0;
     if(q&&count<100){
      const found=await readCaptions(item,true);
      if(found){
       const cues=matchingCues(found.cues,q).slice(0,100-count);
       matches=cues.length;
       results=resultRows(item,found.track,cues);
      }
     }
     return {link:`<li><a href="${root}/${item.id}">${esc(item.title)}</a> · ${esc(item.author)}</li>`,results,matches};
    });
    if(entry){list.push(entry.link);count+=entry.matches;if(entry.results)hits.push(entry.results)}
   }
   return documentPage(request,'影音播放与字幕检索',searchForm(q)+(q?(hits.length?'<ol>'+hits.join('')+'</ol>':'<p>已获准检索的字幕中无匹配片段。</p>'):'')+'<h2>可播放媒体</h2><ul>'+list.join('')+'</ul>');
  }
  const match=path.slice(root.length+1).match(/^([a-zA-Z0-9_-]+)(?:\/(captions\.vtt|stream))?$/);
  if(!match||!catalogue.has(match[1]))return unavailable();
  const item=catalogue.get(match[1]);
  const response=await withMedia(item,async()=>{
   if(match[2]==='stream'){
    if(!item.assetId||item.mediaUrl)return null;
    const result=item.privateMedia?await item.read(request,env):await readMedia(item.id,request,env);
    const headers=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','vary':'Cookie, Authorization, Origin, Sec-Fetch-Site'});
    if(!(result instanceof Response))return null;
    if(item.privateMedia&&result.status===503){
     // Preserve the bucket's retry interval without exposing its internal error body.
     await result.body?.cancel();
     headers.set('retry-after',result.headers.get('retry-after'));
     return new Response(null,{status:503,headers});
    }
    if(![200,206,304,416].includes(result.status)&&!(item.privateMedia&&result.status===412))return null;
    if([200,206].includes(result.status)&&!result.headers.get('content-type')?.startsWith(item.kind+'/'))return null;
    for(const key of ['content-type','content-length','content-range','accept-ranges','etag','last-modified']){
     if(result.headers.has(key))headers.set(key,result.headers.get(key));
    }
    return new Response(request.method==='HEAD'?null:result.body,{status:result.status,headers});
   }
   if(match[2]==='captions.vtt'){
    const found=await readCaptions(item);
    if(!found)return null;
    const vtt='WEBVTT\n\n'+found.cues.map(c=>timestamp(c.startMs)+' --> '+timestamp(c.endMs)+'\n'+esc(c.text.replace(/\s+/g,' '))).join('\n\n')+'\n';
    return new Response(request.method==='HEAD'?null:vtt,{headers:{'cross-origin-resource-policy':'same-origin','content-type':'text/vtt;charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
   }
   const transcript=await readCaptions(item,true),displayTrack=transcript||await readCaptions(item);
   const playerUrl=item.mediaUrl||root+'/'+item.id+'/stream';
   const trackTag=displayTrack?`<track kind="captions" label="${esc(displayTrack.track.label)}" srclang="${esc(displayTrack.track.lang)}" src="${root}/${item.id}/captions.vtt" default>`:'';
   const audioCaptions=item.kind==='audio'&&displayTrack;
   const captionPanel=audioCaptions?'<div id="audio-captions" hidden><label><input type="checkbox" id="show-captions" checked> 显示同步字幕</label><p id="current-caption" lang="'+esc(displayTrack.track.lang)+'"></p></div>':'';
   const credit=item.licenseURL?'<a href="'+esc(item.licenseURL)+'">'+esc(item.license)+'</a>':esc(item.license);
   const results=transcript&&q?matchingCues(transcript.cues,q).slice(0,100):[];
   const search=transcript?searchForm(q)+(q?(results.length?'<ol>'+resultRows(item,transcript.track,results)+'</ol>':'<p>这份字幕中无匹配片段。</p>'):''):'';
   return documentPage(request,item.title,`<a href="${root}">全部影音</a><${item.kind} id="player" controls playsinline preload="metadata" data-media="${item.id}" data-digest="${item.digest}"${item.privateMedia?' data-private-stream="true"':''}${audioCaptions?' data-audio-captions="true"':''} src="${esc(playerUrl)}">${trackTag}</${item.kind}>${captionPanel}
    <label><input type="checkbox" id="remember"> 在此设备记住播放进度</label><button id="resume" hidden>继续上次播放位置</button><button type="button" id="retry-media" hidden>重试播放</button><p id="media-status" role="status"></p>
    <p id="provenance">${esc(item.author)} · ${credit}　${item.privateMedia?'来源编号 '+esc(item.sourceId)+' · 版本 '+esc(item.contentVersion):'<a href="'+esc(item.source)+'">媒体出处</a>'}</p>${item.changes?'<p>'+esc(item.changes)+'</p>':''}
    <h2>字幕</h2>${displayTrack?'<p>'+esc(displayTrack.track.label)+' · <a href="'+esc(displayTrack.track.source)+'">字幕出处</a></p>':'<p>暂无可用字幕，无法检索这段媒体的内容。</p>'}${search}`,true,item.privateMedia);
  });
  return response||unavailable();
 };
}
