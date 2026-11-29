const ROOM='huazang-preview';
export function createGlobeVoice({sendSignal,onStatus=()=>{},onPeers=()=>{},getUserMedia,rtcFactory,onRemoteStream=()=>{}}={}){
 if(typeof sendSignal!=='function')throw Error('VOICE_SIGNAL_REQUIRED');
 const media=getUserMedia??(constraints=>navigator.mediaDevices.getUserMedia(constraints));
 const rtc=rtcFactory??(()=>new RTCPeerConnection({iceServers:[]}));
 let room=null,selfId=null,stream=null,hostMuted=false,muted=true,practice=false,epoch=0,stopped=false,pending=false,listening=false;
 let peerIds=new Set();const connections=new Map();
 const emit=(id,signal)=>{const data=JSON.stringify(signal);if(data.length<=16000)sendSignal({type:'signal',to:id,kind:signal.type,data});};
 const status=(code,text)=>onStatus({code,text,muted:muted||practice,room});
 const syncMute=()=>{try{return sendSignal({type:'mute',muted:muted||practice})!==false;}catch{return false;}};
 const apply=()=>{for(const track of stream?.getAudioTracks()??[])track.enabled=!muted&&!practice;};
 const close=id=>{const peer=connections.get(id);if(!peer)return;for(const track of peer.pc.getReceivers?.().map(r=>r.track)??[])track?.stop?.();peer.pc.close();connections.delete(id);onRemoteStream(id,null);};
 const valid=(generation,id,peer)=>!stopped&&generation===epoch&&room===ROOM&&peerIds.has(id)&&connections.get(id)===peer;
 function makePeer(id){
  if(connections.has(id))return connections.get(id);
  if(!peerIds.has(id)||id===selfId)return null;
  let pc;try{pc=rtc()}catch{status('rtc-unavailable','当前浏览器不支持语音，可继续文字问候。');return null;}const generation=epoch,peer={pc,makingOffer:false,ignoreOffer:false,queuedIce:[]};connections.set(id,peer);
  for(const track of stream?.getAudioTracks()??[])pc.addTrack(track,stream);
  if(!stream)pc.addTransceiver?.('audio',{direction:'recvonly'});
  pc.onicecandidate=e=>{if(e.candidate&&valid(generation,id,peer))emit(id,{type:'ice',candidate:e.candidate.toJSON?.()??e.candidate})};
  pc.ontrack=e=>{if(valid(generation,id,peer)&&e.streams?.[0])onRemoteStream(id,e.streams[0]);};
  pc.onconnectionstatechange=()=>{if(valid(generation,id,peer))status('peer-'+pc.connectionState,pc.connectionState==='connected'?'语音连接已建立；仍需双方实际确认可闻。':'语音连接状态：'+pc.connectionState)};
  pc.onnegotiationneeded=async()=>{try{peer.makingOffer=true;await pc.setLocalDescription();if(valid(generation,id,peer))emit(id,{type:pc.localDescription.type,sdp:pc.localDescription.sdp})}catch{if(valid(generation,id,peer))status('negotiation-failed','语音协商未完成，可继续文字问候。')}finally{peer.makingOffer=false}};
  return peer;
 }
 function setRoom({roomId,id,peers=[],selfId:givenId}={}){
  if(roomId!==ROOM){stop();status('text-only','当前房间不支持语音，可继续文字问候。');return;}
  const identity=givenId??id;if(typeof identity!=='string'||!identity){stop();return;}
  if(room!==ROOM||selfId!==identity){stop();stopped=false;room=ROOM;selfId=identity;}
  const previous=peerIds;peerIds=new Set(peers.map(p=>typeof p==='string'?p:p.id).filter(x=>typeof x==='string'&&x!==selfId));
  for(const id of previous)if(!peerIds.has(id))close(id);
  onPeers([...peerIds]);
  if(stream||listening)for(const id of peerIds)makePeer(id);
 }
 function listen(){if(stopped||room!==ROOM){status('join-first','请先加入当前房间。');return;}listening=true;for(const id of peerIds)makePeer(id);status('listening','已开启收听；麦克风未因此启用，声音是否可闻仍需实际确认。');}
 async function enableMicrophone(){
  if(hostMuted){status('host-muted','主持已关闭你的语音；离开后重新加入方可再次启用。');return;}if(pending||stream)return; if(stopped||room!==ROOM){status('join-first','请先加入当前房间。');return;}
  const generation=epoch;pending=true;
  try{const result=await media({audio:true,video:false});for(const t of result.getAudioTracks())t.enabled=false;
   if(generation!==epoch||stopped||hostMuted||room!==ROOM){for(const t of result.getTracks())t.stop();return;}
   stream=result;listening=true;muted=true;apply();for(const [id]of connections)close(id);for(const id of peerIds)makePeer(id);status('microphone-ready-muted','麦克风已启用，当前静音；准备好后可解除静音。');
  }catch{if(generation===epoch)status('microphone-unavailable','无法启用麦克风；可继续文字问候。');}finally{if(generation===epoch)pending=false;}
 }
 function setMuted(value){if(!stream||stopped||room!==ROOM){muted=true;status('microphone-required','请先加入房间并自行启用麦克风。');return;}if(hostMuted){status('host-muted','主持已关闭你的语音，不能自行解除。');return;}muted=Boolean(value)||practice;apply();if(!syncMute()){muted=true;apply();status('room-unavailable','房间连接不可用，麦克风保持静音。');return;}status(practice?'practice-muted':muted?'muted':'unmuted',practice?'静坐中，麦克风保持静音。':muted?'麦克风已静音。':'麦克风已解除静音；实际可闻性需对方确认。');}
 function setPracticeMuted(value){practice=Boolean(value);if(practice)muted=true;apply();if(stream&&!stopped&&room===ROOM)syncMute();status(practice?'practice-muted':'muted',practice?'静坐中，麦克风保持静音。':'已结束静坐；麦克风仍保持静音。');}
 async function onRoomMessage(message){
  if(message?.type==='welcome'&&message.room===ROOM){setRoom({roomId:ROOM,selfId:message.id});return;}
  if(message?.type==='state'&&message.room===ROOM&&selfId){setRoom({roomId:ROOM,selfId,peers:message.peers});if(message.peers?.find(p=>p.id===selfId)?.muteReason==='host'){onRoomMessage({type:'voice-host-mute',room:ROOM,target:selfId,serverAuthorized:true});}return;}
  if(stopped)return;
  if(message?.type==='error'&&['host_muted','meditation_muted'].includes(message.code)){muted=true;apply();status('room-muted','房间要求保持静音，麦克风已静音。');return;}
  if(message.type==='voice-host-mute'&&message.serverAuthorized===true&&message.target===selfId){hostMuted=true;muted=true;for(const track of stream?.getTracks()??[])track.stop();stream=null;for(const id of [...connections.keys()])close(id);status('host-muted','主持已关闭你的语音；本次房间会话不能自行解除。');return;}
  if(message.type==='peer-left'){peerIds.delete(message.peerId);close(message.peerId);return;}
  if(hostMuted||message.type!=='signal'||!peerIds.has(message.from)||message.to&&message.to!==selfId||typeof message.data!=='string'||message.data.length>16000)return;
  let signal;try{signal=JSON.parse(message.data)}catch{return;}if(!signal||typeof signal!=='object'||Array.isArray(signal)||signal.type!==message.kind)return;if(!signal||!['offer','answer','ice'].includes(signal.type))return;
  const generation=epoch,peer=makePeer(message.from);if(!peer)return;const pc=peer.pc;
  try{
   if(signal.type==='ice'){if(pc.remoteDescription)await pc.addIceCandidate(signal.candidate);else if(peer.queuedIce.length<64)peer.queuedIce.push(signal.candidate);return;}
   if(typeof signal.sdp!=='string'||signal.sdp.length>65536)return;
   const collision=signal.type==='offer'&&(peer.makingOffer||pc.signalingState!=='stable');const polite=selfId>message.from;peer.ignoreOffer=!polite&&collision;if(peer.ignoreOffer)return;
   if(collision)await pc.setLocalDescription({type:'rollback'});if(!valid(generation,message.from,peer))return;
   await pc.setRemoteDescription({type:signal.type,sdp:signal.sdp});if(!valid(generation,message.from,peer))return;
   for(const candidate of peer.queuedIce.splice(0))await pc.addIceCandidate(candidate);
   if(signal.type==='offer'){await pc.setLocalDescription();if(valid(generation,message.from,peer))emit(message.from,{type:pc.localDescription.type,sdp:pc.localDescription.sdp});}
  }catch{if(valid(generation,message.from,peer))status('signal-failed','语音连接未完成，可继续文字问候。');}
 }
 function stop(){epoch++;listening=false;stopped=true;pending=false;hostMuted=false;muted=true;practice=false;for(const track of stream?.getTracks()??[])track.stop();stream=null;for(const id of [...connections.keys()])close(id);peerIds.clear();room=null;selfId=null;}
 return {setRoom,listen,enableMicrophone,setMuted,setPracticeMuted,onRoomMessage,stop,snapshot:()=>({room,selfId,listening,microphoneReady:Boolean(stream),muted:muted||practice,practice,peerCount:connections.size})};
}
export function mountRoomVoice({container,sendSignal}={}){
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='先加入房间，再自行启用麦克风。默认静音，不录音。';
 const listenButton=document.createElement('button'),enable=document.createElement('button'),toggle=document.createElement('button');listenButton.textContent='开始收听（不开麦）';listenButton.disabled=true;let playbackEnabled=false;enable.textContent='启用麦克风';toggle.textContent='解除静音';toggle.disabled=true;enable.disabled=true;const audios=new Map();
 const voice=createGlobeVoice({sendSignal,onStatus:s=>{status.textContent=s.text;toggle.disabled=!voice.snapshot().microphoneReady;toggle.textContent=s.muted?'解除静音':'静音';},onRemoteStream:(id,stream)=>{let audio=audios.get(id);if(!stream){if(audio){audio.pause();audio.srcObject=null;audio.remove();}audios.delete(id);return;}if(!audio){audio=document.createElement('audio');audio.autoplay=false;audio.controls=true;audio.setAttribute('aria-label','同房语音播放');container.append(audio);audios.set(id,audio);}audio.srcObject=stream;if(!playbackEnabled){status.textContent='同房语音已就绪，点击开始收听；麦克风保持原状态。';return;}audio.play().catch(()=>{if(audios.get(id)!==audio||audio.srcObject!==stream)return;status.textContent='浏览器尚未播放同房语音，请手动按音频播放。';});}});
 listenButton.onclick=()=>{playbackEnabled=true;voice.listen();listenButton.textContent='收听已开启';for(const audio of audios.values())audio.play().catch(()=>{if(![...audios.values()].includes(audio))return;status.textContent='请手动按音频播放以收听同房语音。';});};enable.onclick=()=>voice.enableMicrophone();toggle.onclick=()=>voice.setMuted(!voice.snapshot().muted);container.append(listenButton,enable,toggle,status);
 let presentedIdentity=null;
 const sync=()=>{const current=voice.snapshot(),identity=current.room&&current.selfId?current.room+':'+current.selfId:null;if(identity!==presentedIdentity){playbackEnabled=false;listenButton.textContent='开始收听（不开麦）';}if(identity&&identity!==presentedIdentity)status.textContent='已加入当前房间；麦克风未自动启用，启用后默认静音。';presentedIdentity=identity;listenButton.disabled=!current.room;enable.disabled=!current.room;toggle.disabled=!current.microphoneReady;};
 function stop(){voice.stop();playbackEnabled=false;listenButton.disabled=true;listenButton.textContent='开始收听（不开麦）';presentedIdentity=null;for(const audio of audios.values()){audio.pause();audio.srcObject=null;audio.remove();}audios.clear();enable.disabled=true;toggle.disabled=true;toggle.textContent='解除静音';status.textContent='已退出房间，麦克风和远端播放已停止。';}
 return {...voice,setRoom(value){voice.setRoom(value);sync();},async onRoomMessage(value){await voice.onRoomMessage(value);sync();},stop,dispose(){stop();container.replaceChildren();}};
}
