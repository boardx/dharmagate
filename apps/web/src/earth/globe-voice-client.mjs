const previewRoom='huazang-preview';
export function createGlobeVoice({allowedRoom=previewRoom,sendSignal,onStatus=()=>{},onPeers=()=>{},getUserMedia,rtcFactory,voiceRelay,onRemoteStream=()=>{}}={}){
 if(typeof allowedRoom!=='string'||!allowedRoom.trim())throw Error('VOICE_ROOM_REQUIRED');
 if(typeof sendSignal!=='function')throw Error('VOICE_SIGNAL_REQUIRED');
 const media=getUserMedia??(constraints=>navigator.mediaDevices.getUserMedia(constraints));
 const rtc=rtcFactory??(()=>{
  if(!voiceRelay)return new RTCPeerConnection({iceServers:[]});
  const {urls,username,credential,expiresAt}=voiceRelay;
  if(!Array.isArray(urls)||!urls.length||urls.length>4||
   !urls.every(url=>typeof url==='string'&&/^turns?:(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::[0-9]{1,5})?(?:\?transport=tcp)?$/i.test(url))||
   typeof username!=='string'||!username||typeof credential!=='string'||!credential||
   !Number.isFinite(expiresAt)||expiresAt<=Date.now())throw Error('VOICE_RELAY_UNAVAILABLE');
  return new RTCPeerConnection({iceTransportPolicy:'relay',iceServers:[{urls,username,credential}]});
 });
 let room=null,selfId=null,stream=null,hostMuted=false,muted=true,practice=false,epoch=0,stopped=false,pending=false,listening=false;
 let peerIds=new Set();const connections=new Map(),deferred=new Map();
 const emit=(id,signal)=>{const data=JSON.stringify(signal);if(data.length<=16000)sendSignal({type:'signal',to:id,kind:signal.type,data});};
 const status=(code,text)=>onStatus({code,text,muted:muted||practice,room});
 const syncMute=()=>{try{return sendSignal({type:'mute',muted:muted||practice})!==false;}catch{return false;}};
 const apply=()=>{for(const track of stream?.getAudioTracks()??[])track.enabled=!muted&&!practice;};
 const close=id=>{deferred.delete(id);const peer=connections.get(id);if(!peer)return;for(const track of peer.pc.getReceivers?.().map(r=>r.track)??[])track?.stop?.();peer.pc.close();connections.delete(id);onRemoteStream(id,null);};
 const valid=(generation,id,peer)=>!stopped&&generation===epoch&&room===allowedRoom&&peerIds.has(id)&&connections.get(id)===peer;
 function makePeer(id){
  if(connections.has(id))return connections.get(id);
  if(hostMuted||!peerIds.has(id)||id===selfId)return null;
  let pc;try{pc=rtc()}catch{status('rtc-unavailable','语音连接暂不可用，可重新加入房间或继续文字问候。');return null;}const generation=epoch,peer={pc,makingOffer:false,ignoreOffer:false,queuedIce:[]};connections.set(id,peer);
  for(const track of stream?.getAudioTracks()??[])pc.addTrack(track,stream);
  if(!stream)peer.receiveAudio=pc.addTransceiver?.('audio',{direction:'recvonly'});
  pc.onicecandidate=e=>{if(e.candidate&&valid(generation,id,peer))emit(id,{type:'ice',candidate:e.candidate.toJSON?.()??e.candidate})};
  pc.ontrack=e=>{if(valid(generation,id,peer)&&e.streams?.[0])onRemoteStream(id,e.streams[0]);};
  pc.onconnectionstatechange=()=>{if(valid(generation,id,peer))status('peer-'+pc.connectionState,pc.connectionState==='connected'?'语音连接已建立；仍需双方实际确认可闻。':'语音连接状态：'+pc.connectionState)};
  pc.onnegotiationneeded=async()=>{try{peer.makingOffer=true;await pc.setLocalDescription();if(valid(generation,id,peer))emit(id,{type:pc.localDescription.type,sdp:pc.localDescription.sdp})}catch{if(valid(generation,id,peer))status('negotiation-failed','语音协商未完成，可继续文字问候。')}finally{peer.makingOffer=false}};
  return peer;
 }
 function setRoom({roomId,id,peers=[],selfId:givenId}={}){
  if(roomId!==allowedRoom){stop();status('text-only','当前房间不支持语音，可继续文字问候。');return;}
  const identity=givenId??id;if(typeof identity!=='string'||!identity){stop();return;}
  if(peers.some(p=>p?.id===identity&&p.quietSelf===true)){stop();status('social-quiet','已开启静默模式，麦克风和同房播放均已停止。');return;}
  if(room!==allowedRoom||selfId!==identity){stop();stopped=false;room=allowedRoom;selfId=identity;}
  const previous=peerIds;peerIds=new Set(peers.filter(p=>p&&p.canInteract!==false).map(p=>typeof p==='string'?p:p.id).filter(x=>typeof x==='string'&&x!==selfId));
  for(const id of previous)if(!peerIds.has(id))close(id);
  onPeers([...peerIds]);
  if(stream||listening)for(const id of peerIds)makePeer(id);
 }
 function openPeers(){
  const generation=epoch;
  for(const id of peerIds){
   const saved=deferred.get(id);deferred.delete(id);
   const peer=makePeer(id);
   if(!peer||!saved?.length)continue;
   void (async()=>{
    for(const message of saved){
     if(!valid(generation,id,peer))return;
     await onRoomMessage(message);
    }
   })();
  }
 }
 function retryablePeer(peer){
  return typeof peer.pc.restartIce==='function'&&['failed','disconnected'].includes(peer.pc.connectionState);
 }
 function canRetry(){return !stopped&&!hostMuted&&[...connections.values()].some(retryablePeer);}
 function retryConnection(){
  if(!canRetry())return;
  for(const peer of connections.values())if(retryablePeer(peer))peer.pc.restartIce();
  status('retrying-voice','正在重连语音，保留当前麦克风与静音设置。');
 }
 function listen(){if(stopped||room!==allowedRoom){status('join-first','请先加入当前房间。');return;}listening=true;openPeers();status('listening','已开启收听；麦克风未因此启用，声音是否可闻仍需实际确认。');}
 async function enableMicrophone(){
  if(hostMuted){status('host-muted','主持已关闭你的语音；离开后重新加入方可再次启用。');return;}if(pending||stream)return; if(stopped||room!==allowedRoom){status('join-first','请先加入当前房间。');return;}
  const generation=epoch;pending=true;
  try{const result=await media({audio:true,video:false});for(const t of result.getAudioTracks())t.enabled=false;
   if(generation!==epoch||stopped||hostMuted||room!==allowedRoom){for(const t of result.getTracks())t.stop();return;}
   const audioTracks=result.getAudioTracks();
   if(!audioTracks.length||audioTracks.every(track=>track.readyState==='ended')){
    for(const track of result.getTracks())track.stop();
    status('microphone-ended','麦克风采集已结束，可继续收听。需要发言时请重新启用麦克风。');
    return;
   }
   stream=result;listening=true;muted=true;apply();
   const captureEnded=()=>{
    if(stream!==result||generation!==epoch)return;
    stream=null;muted=true;
    const tracks=result.getAudioTracks();
    for(const track of tracks)track.stop();
    for(const peer of connections.values()){
     for(const transceiver of peer.pc.getTransceivers?.()??[]){
      if(!tracks.includes(transceiver.sender.track))continue;
      peer.pc.removeTrack(transceiver.sender);
      peer.receiveAudio=transceiver;
     }
    }
    syncMute();
    status('microphone-ended','麦克风采集已结束，可继续收听。需要发言时请重新启用麦克风。');
   };
   for(const track of result.getAudioTracks())track.addEventListener?.('ended',captureEnded,{once:true});
   for(const [id,peer] of connections){
    if(!peer.receiveAudio){close(id);continue}
    // Keep the existing inbound audio and ICE session when a listener opts into sending.
    try{for(const track of stream.getAudioTracks())peer.pc.addTrack(track,stream)}
    catch{close(id)}
   }
   openPeers();
   status('microphone-ready-muted','麦克风已启用，当前静音；准备好后可解除静音。');
  }catch{if(generation===epoch)status('microphone-unavailable','无法启用麦克风；可继续文字问候。');}finally{if(generation===epoch)pending=false;}
 }
 function setMuted(value){if(!stream||stopped||room!==allowedRoom){muted=true;status('microphone-required','请先加入房间并自行启用麦克风。');return;}if(hostMuted){status('host-muted','主持已关闭你的语音，不能自行解除。');return;}muted=Boolean(value)||practice;apply();if(!syncMute()){muted=true;apply();status('room-unavailable','房间连接不可用，麦克风保持静音。');return;}status(practice?'practice-muted':muted?'muted':'unmuted',practice?'静坐中，麦克风保持静音。':muted?'麦克风已静音。':'麦克风已解除静音；实际可闻性需对方确认。');}
 function setPracticeMuted(value){practice=Boolean(value);if(practice)muted=true;apply();if(stream&&!stopped&&room===allowedRoom)syncMute();status(practice?'practice-muted':'muted',practice?'静坐中，麦克风保持静音。':'已结束静坐；麦克风仍保持静音。');}
 async function onRoomMessage(message){
  if(message?.type==='welcome'&&message.room===allowedRoom){setRoom({roomId:allowedRoom,selfId:message.id});return;}
  if(message?.type==='state'&&message.room===allowedRoom&&selfId){setRoom({roomId:allowedRoom,selfId,peers:message.peers});if(message.peers?.find(p=>p.id===selfId)?.muteReason==='host'){onRoomMessage({type:'voice-host-mute',room:allowedRoom,target:selfId,serverAuthorized:true});}return;}
  if(stopped||!message||(message.room!==undefined&&message.room!==room))return;
  if(message.type==='error'&&message.code==='host_muted'){return onRoomMessage({type:'voice-host-mute',room,target:selfId,serverAuthorized:true});}
  if(message.type==='error'&&message.code==='meditation_muted'){muted=true;apply();status('room-muted','房间要求保持静音，麦克风已静音。');return;}
  if(message.type==='voice-host-mute'&&message.serverAuthorized===true&&message.target===selfId){deferred.clear();hostMuted=true;muted=true;for(const track of stream?.getTracks()??[])track.stop();stream=null;for(const id of [...connections.keys()])close(id);status('host-muted','主持已关闭你的语音；本次房间会话不能自行解除。');return;}
  if(message.type==='peer-left'){peerIds.delete(message.peerId);close(message.peerId);return;}
  if(hostMuted||message.type!=='signal'||!peerIds.has(message.from)||message.to&&message.to!==selfId||typeof message.data!=='string'||message.data.length>16000)return;
  let signal;try{signal=JSON.parse(message.data)}catch{return;}if(!signal||typeof signal!=='object'||Array.isArray(signal)||signal.type!==message.kind)return;if(!signal||!['offer','answer','ice'].includes(signal.type))return;
  if(!listening&&!stream){
   // Retain only this member's current offer and trickled candidates until local consent.
   if(signal.type==='offer')deferred.set(message.from,[message]);
   else if(signal.type==='ice'){const saved=deferred.get(message.from);if(saved&&saved.length<65)saved.push(message)}
   return;
  }
  const generation=epoch,peer=makePeer(message.from);if(!peer)return;const pc=peer.pc;
  try{
   if(signal.type==='ice'){if(pc.remoteDescription)await pc.addIceCandidate(signal.candidate);else if(peer.queuedIce.length<64)peer.queuedIce.push(signal.candidate);return;}
   if(typeof signal.sdp!=='string'||signal.sdp.length>65536)return;
   const collision=signal.type==='offer'&&(peer.makingOffer||pc.signalingState!=='stable');const polite=selfId>message.from;peer.ignoreOffer=!polite&&collision;
   if(peer.ignoreOffer){
    // A peer that opted to listen later may have missed our original offer and ICE.
    // Resend the current description once, including any gathered candidates.
    const offer=pc.localDescription;
    if(!peer.resentOffer&&offer?.type==='offer'){peer.resentOffer=true;emit(message.from,{type:'offer',sdp:offer.sdp});}
    return;
   }
   if(collision)await pc.setLocalDescription({type:'rollback'});if(!valid(generation,message.from,peer))return;
   await pc.setRemoteDescription({type:signal.type,sdp:signal.sdp});peer.resentOffer=false;if(!valid(generation,message.from,peer))return;
   for(const candidate of peer.queuedIce.splice(0))await pc.addIceCandidate(candidate);
   if(signal.type==='offer'){await pc.setLocalDescription();if(valid(generation,message.from,peer))emit(message.from,{type:pc.localDescription.type,sdp:pc.localDescription.sdp});}
  }catch{if(valid(generation,message.from,peer))status('signal-failed','语音连接未完成，可继续文字问候。');}
 }
 function stop(){epoch++;deferred.clear();listening=false;stopped=true;pending=false;hostMuted=false;muted=true;practice=false;for(const track of stream?.getTracks()??[])track.stop();stream=null;for(const id of [...connections.keys()])close(id);peerIds.clear();room=null;selfId=null;}
 return {setRoom,listen,canRetry,retryConnection,enableMicrophone,setMuted,setPracticeMuted,onRoomMessage,stop,snapshot:()=>({room,selfId,listening,microphoneReady:Boolean(stream),hostMuted,muted:muted||practice,practice,peerCount:connections.size})};
}
export function mountRoomVoice({container,sendSignal,voiceRelay,allowedRoom=previewRoom}={}){
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='先加入房间，再自行启用麦克风。默认静音，不录音。';
 const listenButton=document.createElement('button'),enable=document.createElement('button'),toggle=document.createElement('button');listenButton.textContent='开始收听（不开麦）';listenButton.disabled=true;let playbackEnabled=false,quietListening=false;enable.textContent='启用麦克风';toggle.textContent='解除静音';toggle.disabled=true;enable.disabled=true;const audios=new Map();
 const retry=document.createElement('button');retry.type='button';retry.textContent='重连语音';retry.hidden=true;
 const voice=createGlobeVoice({allowedRoom,sendSignal,voiceRelay,onStatus:s=>{status.textContent=s.text;retry.hidden=!voice.canRetry();if(s.code==='microphone-ended')enable.disabled=false;toggle.disabled=!voice.snapshot().microphoneReady;toggle.textContent=s.muted?'解除静音':'静音';},onRemoteStream:(id,stream)=>{let audio=audios.get(id);if(!stream){if(audio){audio.pause();audio.srcObject=null;audio.remove();}audios.delete(id);return;}if(!audio){audio=document.createElement('audio');audio.autoplay=false;audio.controls=true;audio.setAttribute('aria-label','同房语音播放');container.append(audio);audios.set(id,audio);}audio.srcObject=stream;audio.muted=quietListening;audio.hidden=quietListening;if(!playbackEnabled||quietListening){status.textContent='同房语音已就绪，点击开始收听；麦克风保持原状态。';return;}audio.play().catch(()=>{if(audios.get(id)!==audio||audio.srcObject!==stream)return;status.textContent='浏览器尚未播放同房语音，请手动按音频播放。';});}});
 listenButton.onclick=()=>{if(quietListening)return;playbackEnabled=true;voice.listen();listenButton.textContent='收听已开启';for(const audio of audios.values())audio.play().catch(()=>{if(![...audios.values()].includes(audio))return;status.textContent='请手动按音频播放以收听同房语音。';});};enable.onclick=async event=>{if(event?.isTrusted===false||navigator.userActivation&&!navigator.userActivation.isActive)return;await voice.enableMicrophone();sync();};toggle.onclick=()=>voice.setMuted(!voice.snapshot().muted);retry.onclick=()=>voice.retryConnection();container.append(listenButton,enable,toggle,retry,status);
 let presentedIdentity=null;
 const sync=()=>{retry.hidden=!voice.canRetry();const current=voice.snapshot(),identity=current.room&&current.selfId?current.room+':'+current.selfId:null;if(identity!==presentedIdentity){playbackEnabled=false;listenButton.textContent='开始收听（不开麦）';}if(identity&&identity!==presentedIdentity)status.textContent='已加入当前房间；麦克风未自动启用，启用后默认静音。';presentedIdentity=identity;listenButton.disabled=!current.room||current.hostMuted||quietListening;enable.disabled=!current.room||current.hostMuted||current.microphoneReady;toggle.disabled=!current.microphoneReady||current.hostMuted;};
 function setQuietListening(value){
  const next=Boolean(value);if(next===quietListening)return;quietListening=next;playbackEnabled=false;
  listenButton.textContent=next?'同坐期间暂停收听':'开始收听（不开麦）';
  for(const audio of audios.values()){audio.pause();audio.muted=next;audio.hidden=next}
  sync();
 }
 function stop(){voice.stop();retry.hidden=true;quietListening=false;playbackEnabled=false;listenButton.disabled=true;listenButton.textContent='开始收听（不开麦）';presentedIdentity=null;for(const audio of audios.values()){audio.pause();audio.srcObject=null;audio.remove();}audios.clear();enable.disabled=true;toggle.disabled=true;toggle.textContent='解除静音';status.textContent='已退出房间，麦克风和远端播放已停止。';}
 return {...voice,setQuietListening,setRoom(value){voice.setRoom(value);sync();},async onRoomMessage(value){await voice.onRoomMessage(value);sync();},stop,dispose(){stop();container.replaceChildren();}};
}
