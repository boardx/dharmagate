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
