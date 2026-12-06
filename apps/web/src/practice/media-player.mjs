/** Browser entry point, also injected with a synthetic DOM for local development checks. */
export function mountMediaPlayer(doc,win){
 const player=doc.getElementById('player'),remember=doc.getElementById('remember'),resume=doc.getElementById('resume'),status=doc.getElementById('media-status');
 const retry=doc.getElementById('retry-media');
 if(player.dataset.audioCaptions==='true'){
  const panel=doc.getElementById('audio-captions'),toggle=doc.getElementById('show-captions');
  const caption=doc.getElementById('current-caption'),element=player.querySelector('track');
  const track=element.track;
  function updateCaption(){
   const time=player.currentTime;
   const cues=Array.from(track.activeCues??[]).filter(cue=>cue.startTime<=time&&time<cue.endTime);
   caption.textContent=!toggle.checked||player.ended||player.error?'':element.readyState===3?'字幕暂不可用。':
    cues.map(cue=>cue.getCueAsHTML().textContent).join(' ');
  }
  function setCaptions(){
   track.mode=toggle.checked?'hidden':'disabled';
   caption.hidden=!toggle.checked;updateCaption();
  }
  toggle.addEventListener('change',setCaptions);
  track.addEventListener('cuechange',updateCaption);
  for(const type of ['load','error'])element.addEventListener(type,updateCaption);
  for(const type of ['seeked','ended','error'])player.addEventListener(type,updateCaption);
  for(const type of ['emptied','seeking'])player.addEventListener(type,()=>{caption.textContent=''});
  setCaptions();panel.hidden=false;
 }
 const key='dharmagate.media.position.'+player.dataset.media+'.'+player.dataset.digest;
 let saved=null,lastStoredPosition=null,lastWrite=0,queued=null,positionChanged=false,retrying=false,attempt=0;
 function storageFailure(){
  remember.checked=false;
  status.textContent='本机储存暂不可用，播放进度未保存。';
 }
 try{
  const raw=win.localStorage.getItem(key);
  if(raw!==null&&raw.trim()!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0){
   remember.checked=true;
   saved=Number(raw);
  }
 }catch{storageFailure()}
 let offerPositionOnLoad=false,previewPosition=null;
 function ready(){
  resume.hidden=!(saved>0&&Number.isFinite(player.duration)&&saved<player.duration);
  if(offerPositionOnLoad&&player.readyState>=1){
   offerPositionOnLoad=false;
   status.textContent=resume.hidden?'媒体已重新载入，可从头播放。':'媒体已重新载入，可继续上次位置或从头播放。';
  }
  if(queued!==null&&player.readyState>=1){
   if(queued<player.duration){player.currentTime=queued;if(previewPosition===null)positionChanged=true;}
   queued=null;
  }
 }
 function seek(seconds,preview=false){
  if(!Number.isFinite(seconds)||seconds<0)return;
  previewPosition=preview?seconds:null;
  queued=seconds;
  ready();
 }
 function save(){
  if(!positionChanged||!remember.checked||player.error||player.readyState<1||queued!==null||!Number.isFinite(player.currentTime))return;
  const position=player.ended?0:player.currentTime;
  if(position===lastStoredPosition)return;
  try{win.localStorage.setItem(key,String(position));lastStoredPosition=position;lastWrite=Date.now()}
  catch{storageFailure()}
 }
 remember.addEventListener('change',()=>{
  if(remember.checked){
   try{
    const raw=win.localStorage.getItem(key),bookmark=Number(raw);
    // This tab may have been opened before another tab started saving.
    if(!positionChanged&&queued===null&&Number.isFinite(bookmark)&&bookmark>0){
     saved=bookmark;ready();return;
    }
    if(player.error||player.readyState<1||queued!==null){
     if(raw===null)win.localStorage.setItem(key,'0');
     return;
    }
   }catch{storageFailure();return}
   positionChanged=true;save();
   return;
  }
  saved=null;
  lastStoredPosition=null;
  resume.hidden=true;
  try{win.localStorage.removeItem(key);status.textContent='本机播放进度已清除。'}catch{status.textContent='未能清除已存进度，请检查浏览器储存权限。'}
 });
 resume.addEventListener('click',()=>{
  if(saved!==null)seek(saved);
  if(doc.activeElement===resume)player.focus();
  resume.hidden=true;
 });
 player.addEventListener('loadedmetadata',ready);
 player.addEventListener('play',()=>{previewPosition=null;positionChanged=true;resume.hidden=true});
 player.addEventListener('seeked',()=>{
  const preview=previewPosition;
  previewPosition=null;
  // Opening a search result positions the paused player before any playback.
  if(preview!==null&&player.paused&&Math.abs(player.currentTime-preview)<.01)return;
  positionChanged=true;save();
 });
 win.addEventListener('storage',event=>{
  if(event.key!==key&&event.key!==null)return;
  if(event.newValue===null){remember.checked=false;saved=null;lastStoredPosition=null;resume.hidden=true;return}
  if(remember.checked&&!positionChanged&&event.newValue.trim()!==''&&Number.isFinite(Number(event.newValue))){
   saved=Number(event.newValue);
   ready();
  }
 });
 player.addEventListener('timeupdate',()=>{if(Date.now()-lastWrite>=5000)save()});
 player.addEventListener('pause',save);
 player.addEventListener('ended',()=>{saved=null;resume.hidden=true;save()});
 win.addEventListener('pagehide',save);
 // A previously fetched private recording can remain entirely in the native
 // buffer. Drop that buffer offline so reconnect goes through the rights gate.
 const privateSource=player.dataset.privateStream==='true'?player.getAttribute('src'):null;
 const privateTrack=privateSource?player.querySelector('track'):null;
 const trackSource=privateTrack?.getAttribute('src');
 let detached=false;
 const retryLabel=retry.textContent;
 function detachPrivateStream(reason){
  if(!privateSource)return;
  attempt++;
  retrying=false;
  if(!detached){
   detached=true;
   if(reason==='ended'){queued=0;}
   else if(queued===null&&player.currentTime>0){
    save();
    queued=player.currentTime;
   }
   player.pause();
   player.controls=false;
   privateTrack?.removeAttribute('src');
   player.removeAttribute('src');
   player.load();
  }
  retry.textContent=reason==='ended'?'再次播放':retryLabel;
  retry.hidden=false;
  retry.disabled=win.navigator.onLine===false;
  status.textContent=retry.disabled?'已离线，受控媒体已暂停。恢复连接后可从原位置重试。':
   reason==='ended'?'播放已结束。再次播放时将重新检查访问许可。':'网络连接已变化，受控媒体已暂停。重试播放将重新检查访问许可。';
 }
 if(privateSource){
  player.addEventListener('ended',()=>detachPrivateStream('ended'));
  win.addEventListener('offline',detachPrivateStream);
  win.navigator.connection?.addEventListener('change',detachPrivateStream);
  win.addEventListener('online',()=>{
   if(!detached)return;
   retry.disabled=false;
   status.textContent='连接已恢复。重试播放将重新检查访问许可。';
  });
  if(win.navigator.onLine===false)detachPrivateStream();
 }
 function playbackFailure(){
  if(detached)return;
  retrying=false;
  retry.hidden=false;
  status.textContent='媒体暂不可播放，可重试或查看下方出处。';
 }
 player.addEventListener('error',playbackFailure);
 player.addEventListener('playing',()=>{
  if(!detached&&(retrying||!retry.hidden)){retry.hidden=true;retrying=false;status.textContent='';}
 });
 retry.addEventListener('click',async()=>{
  if(retrying||privateSource&&win.navigator.onLine===false)return;
  const current=++attempt;
  retrying=true;
  if(detached){
   retry.disabled=true;
   status.textContent='正在重新检查访问许可…';
   let allowed=false;
   try{
    const result=await win.fetch(privateSource,{method:'HEAD',cache:'no-store',credentials:'same-origin'});
    allowed=result.ok&&result.headers.get('content-type')?.startsWith(player.tagName.toLowerCase()+'/');
   }catch{}
   if(current!==attempt)return;
   retry.disabled=false;
   if(!allowed){
    retrying=false;
    status.textContent='暂时无法获取受控媒体。请确认连接和当前访问许可。';
    return;
   }
   detached=false;
   if(trackSource)privateTrack.setAttribute('src',trackSource);
   player.setAttribute('src',privateSource);
   player.controls=true;
  }
  retry.hidden=true;
  retry.textContent=retryLabel;
  status.textContent='正在重新载入媒体…';
  if(queued===null&&player.currentTime>0)queued=player.currentTime;
  // A failed first load never offered the saved position. Reload metadata
  // before offering the same choice as an ordinary visit with a bookmark.
  offerPositionOnLoad=saved>0&&!positionChanged&&queued===null;
  player.load();
  if(offerPositionOnLoad)return;
  player.play().catch(error=>{
   if(!retrying||current!==attempt)return;
   if(error.name==='NotAllowedError'){
    retrying=false;
    retry.hidden=false;
    status.textContent='请使用播放器的播放按钮继续。';
   }else playbackFailure();
  });
 });
 if(player.error)playbackFailure();
 for(const link of doc.querySelectorAll('a[data-seek]')){
  if(link.dataset.media!==player.dataset.media)continue;
  link.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   seek(Number(link.dataset.seek)/1000);
   player.focus();
  });
 }
 const at=new URL(win.location.href).searchParams.get('t');
 if(at!==null&&/^\d{1,8}$/.test(at))seek(Number(at)/1000,saved>0);
 ready();
}

export const MEDIA_PLAYER_CLIENT='('+mountMediaPlayer.toString()+')(document,window);';
