import {test} from 'node:test';import assert from 'node:assert/strict';
import {createGlobeVoice} from '../src/earth/globe-voice-client.mjs';
test('listen to microphone replacement rejects old peer media, ICE and completed negotiation',async()=>{
 const pcs=[],sent=[],received=[];let finishOld;const track={enabled:true,stop(){}};
 const voice=createGlobeVoice({sendSignal:x=>sent.push(x),onRemoteStream:(id,stream)=>received.push({id,stream}),getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]}),rtcFactory:()=>{
  const index=pcs.length,pc={signalingState:'stable',addTransceiver(){},addTrack(){},getReceivers:()=>[],close(){this.closed=true;},async setLocalDescription(){if(index===0)await new Promise(r=>finishOld=r);this.localDescription={type:'offer',sdp:'synthetic-'+index};}};pcs.push(pc);return pc;
 }});
 voice.setRoom({roomId:'huazang-preview',selfId:'a',peers:['b']});voice.listen();const old=pcs[0],pending=old.onnegotiationneeded();
 await voice.enableMicrophone();const current=pcs[1];assert.equal(old.closed,true);assert.equal(track.enabled,false);
 const count=received.length;old.ontrack({streams:[{id:'old'}]});old.onicecandidate({candidate:{candidate:'old'}});old.onconnectionstatechange();finishOld();await pending;
 assert.equal(received.length,count);assert.equal(sent.length,0);
 const stream={id:'current'};current.ontrack({streams:[stream]});assert.equal(received.at(-1).stream,stream);
 await current.onnegotiationneeded();assert.equal(sent.length,1);assert.equal(JSON.parse(sent[0].data).sdp,'synthetic-1');voice.stop();
});

test('audio permission returned after leaving a fixed room stops the capture',async()=>{
 const track={enabled:true,stop(){this.stopped=true;}};
 let grant;
 const voice=createGlobeVoice({
   allowedRoom:'fixed',
   sendSignal(){assert.fail('left session must not send');},
   getUserMedia:()=>new Promise(resolve=>{grant=resolve;}),
 });
 voice.setRoom({roomId:'fixed',selfId:'member',peers:[]});
 const pending=voice.enableMicrophone();
 voice.stop();
 voice.setRoom({roomId:'fixed',selfId:'new-member',peers:[]});
 grant({getTracks:()=>[track],getAudioTracks:()=>[track]});
 await pending;
 assert.equal(track.stopped,true);
 assert.equal(voice.snapshot().microphoneReady,false);
 assert.equal(voice.snapshot().selfId,'new-member');
 voice.stop();
});

test('a host mute during permission prompt stops the late stream and keeps this session locked',async()=>{
 let resolve,requests=0,peers=0;
 const track={enabled:true,stop(){this.stopped=true}};
 const voice=createGlobeVoice({sendSignal:()=>true,getUserMedia:()=>{requests++;return new Promise(done=>resolve=done)},rtcFactory:()=>{peers++;throw Error('unexpected peer')}});
 voice.setRoom({roomId:'huazang-preview',id:'a'});
 const pending=voice.enableMicrophone();
 await voice.onRoomMessage({type:'error',room:'huazang-preview',code:'host_muted'});
 resolve({getTracks:()=>[track],getAudioTracks:()=>[track]});
 await pending;
 assert.equal(track.stopped,true);assert.equal(voice.snapshot().hostMuted,true);
 voice.setRoom({roomId:'huazang-preview',id:'a',peers:['b']});
 voice.listen();await voice.enableMicrophone();
 assert.equal(requests,1);assert.equal(peers,0);assert.equal(voice.snapshot().microphoneReady,false);
 voice.stop();
});

test('candidate relay options come from the room grant and expired credentials never open a peer',t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'RTCPeerConnection'),config=[];
 Object.defineProperty(globalThis,'RTCPeerConnection',{configurable:true,value:class{
   constructor(options){config.push(options)}addTransceiver(){}close(){}
 }});
 t.after(()=>previous?Object.defineProperty(globalThis,'RTCPeerConnection',previous):delete globalThis.RTCPeerConnection);
 const relay={urls:['turns:relay.example.test:5349?transport=tcp'],username:'fixture',credential:'local-test',expiresAt:Date.now()+60000};
 for(const current of [{...relay,expiresAt:0},{...relay,urls:['https://source.invalid']},relay]){
  const voice=createGlobeVoice({voiceRelay:current,sendSignal:()=>true});
  voice.setRoom({roomId:'huazang-preview',id:'member',peers:['peer']});voice.listen();voice.stop();
 }
 assert.deepEqual(config,[{iceTransportPolicy:'relay',iceServers:[{urls:relay.urls,username:relay.username,credential:relay.credential}]}]);
});

test('adding a local microphone preserves the existing listening connection and its incoming media',async()=>{
 const local={enabled:true,stop(){this.ended=true}},remote={stop(){this.ended=true}};
 const stream={getTracks:()=>[local],getAudioTracks:()=>[local]},events=[],sent=[];
 let count=0;
 const pc={addTransceiver:()=>({direction:'recvonly'}),addTrack:(track,source)=>sent.push([track,source]),
   getReceivers:()=>[{track:remote}],close(){this.closed=true}};
 const voice=createGlobeVoice({sendSignal:()=>true,rtcFactory:()=>{count++;return pc},getUserMedia:async()=>stream,onRemoteStream:(id,s)=>events.push(s)});
 voice.setRoom({roomId:'huazang-preview',selfId:'a',peers:['b']});voice.listen();
 pc.ontrack({streams:[remote]});await voice.enableMicrophone();
 assert.equal(count,1);assert.deepEqual(events,[remote]);assert.equal(remote.ended,undefined);
 assert.deepEqual(sent,[[local,stream]]);assert.equal(local.enabled,false);
 voice.stop();assert.equal(remote.ended,true);assert.equal(local.ended,true);assert.equal(pc.closed,true);
});

test('an early room offer and its ICE are applied only after the listener chooses to listen',async()=>{
 const actions=[],sent=[];
 const pc={
  signalingState:'stable',addTransceiver(){return {}},close(){},
  async setRemoteDescription(description){this.remoteDescription=description;actions.push(description.type)},
  async setLocalDescription(){this.localDescription={type:'answer',sdp:'answer'}},
  async addIceCandidate(candidate){actions.push(candidate.candidate)},
 };
 const voice=createGlobeVoice({sendSignal:command=>sent.push(command),rtcFactory:()=>{actions.push('open');return pc}});
 voice.setRoom({roomId:'huazang-preview',selfId:'a',peers:['b']});
 for(const signal of [{type:'offer',sdp:'offer'},{type:'ice',candidate:{candidate:'first'}}]){
  await voice.onRoomMessage({type:'signal',from:'b',to:'a',kind:signal.type,data:JSON.stringify(signal)});
 }
 assert.deepEqual(actions,[]);voice.listen();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(actions,['open','offer','first']);assert.deepEqual(sent.map(s=>s.kind),['answer']);voice.stop();
});

test('departed, blocked and host-muted members cannot replay an offer buffered before local consent',async()=>{
 const room='huazang-preview';
 for(const action of ['depart','block','host-mute']){
  let remotes=0;
  const voice=createGlobeVoice({sendSignal:()=>true,rtcFactory:()=>({
   signalingState:'stable',addTransceiver(){return {}},close(){},
   async setRemoteDescription(){remotes++},async setLocalDescription(){this.localDescription={type:'answer',sdp:'fixture'}},
  })});
  const roster=peers=>voice.setRoom({roomId:room,selfId:'a',peers});
  roster(['b']);
  await voice.onRoomMessage({type:'signal',room,from:'b',to:'a',kind:'offer',data:JSON.stringify({type:'offer',sdp:'stale-'+action})});
  if(action==='host-mute')await voice.onRoomMessage({type:'voice-host-mute',room,serverAuthorized:true,target:'a'});
  else roster(action==='block'?[{id:'b',canInteract:false}]:[]);
  roster(['b']);voice.listen();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(remotes,0,action);voice.stop();
 }
});

test('leaving during deferred negotiation prevents remaining ICE reaching a rejoined member of the same ID',async()=>{
 const pcs=[],sent=[];
 let resume;
 const voice=createGlobeVoice({sendSignal:s=>sent.push(s),rtcFactory:()=>{
  const first=pcs.length===0;
  const pc={signalingState:'stable',ice:[],addTransceiver(){return {}},close(){},
   async setRemoteDescription(value){if(first)await new Promise(r=>{resume=r});this.remoteDescription=value},
   async setLocalDescription(){this.localDescription={type:'answer',sdp:'fixture'}},
   async addIceCandidate(candidate){this.ice.push(candidate.candidate)}};
  pcs.push(pc);return pc;
 }});
 const roster=peers=>voice.setRoom({roomId:'huazang-preview',selfId:'a',peers});
 const signal=payload=>voice.onRoomMessage({type:'signal',room:'huazang-preview',from:'b',to:'a',kind:payload.type,data:JSON.stringify(payload)});
 roster(['b']);await signal({type:'offer',sdp:'departed'});await signal({type:'ice',candidate:{candidate:'departed-ice'}});
 voice.listen();assert.equal(typeof resume,'function');
 roster([]);roster(['b']);resume();await new Promise(r=>setImmediate(r));
 assert.equal(sent.length,0);
 await signal({type:'offer',sdp:'rejoined'});await signal({type:'ice',candidate:{candidate:'rejoined-ice'}});
 assert.deepEqual(pcs[1].ice,['rejoined-ice']);assert.equal(pcs[1].remoteDescription.sdp,'rejoined');
 assert.equal(sent.length,1);voice.stop();
});

test('capture loss clears local readiness, keeps the incoming track and requires a fresh opt-in',async()=>{
 const tracks=[],commands=[];
 const sender={track:null},inbound={stop(){this.stopped=true}};
 const transceiver={sender};
 const pc={addTrack(track){sender.track=track},getTransceivers(){return [transceiver]},
  removeTrack(value){assert.equal(value,sender);sender.track=null},getReceivers(){return [{track:inbound}]},close(){}};
 const voice=createGlobeVoice({sendSignal:command=>commands.push(command),rtcFactory:()=>pc,getUserMedia:async()=>{
  const track=Object.assign(new EventTarget(),{stop(){this.stopped=true}});
  tracks.push(track);
  return {getAudioTracks:()=>[track],getTracks:()=>[track]};
 }});
 voice.setRoom({roomId:'huazang-preview',selfId:'a',peers:['b']});
 await voice.enableMicrophone();voice.setMuted(false);
 tracks[0].dispatchEvent(new Event('ended'));
 assert.equal(voice.snapshot().microphoneReady,false);
 assert.equal(voice.snapshot().muted,true);
 assert.equal(voice.snapshot().listening,true);
 assert.equal(voice.snapshot().peerCount,1);
 assert.equal(commands.at(-1).muted,true);
 assert.equal(inbound.stopped,undefined);
 assert.equal(sender.track,null);
 assert.equal(tracks.length,1);
 await voice.enableMicrophone();
 assert.equal(sender.track,tracks[1]);
 assert.equal(sender.track.enabled,false);
 assert.equal(voice.snapshot().microphoneReady,true);
 voice.stop();
});

test('a granted stream with no audio track leaves listening active and permits retry',async()=>{
 const live={readyState:'live',enabled:true,stop(){this.readyState='ended'}};
 const orphan={stop(){this.stopped=true}};
 let calls=0;
 const voice=createGlobeVoice({sendSignal:()=>true,getUserMedia:async()=>++calls===1?
  {getAudioTracks:()=>[],getTracks:()=>[orphan]}:{getAudioTracks:()=>[live],getTracks:()=>[live]}});
 voice.setRoom({roomId:'huazang-preview',selfId:'member'});
 voice.listen();
 await voice.enableMicrophone();
 assert.equal(orphan.stopped,true);
 assert.equal(voice.snapshot().listening,true);
 assert.equal(voice.snapshot().microphoneReady,false);
 await voice.enableMicrophone();
 assert.equal(voice.snapshot().microphoneReady,true);
 assert.equal(live.enabled,false);
 voice.stop();
 assert.equal(live.readyState,'ended');
});
