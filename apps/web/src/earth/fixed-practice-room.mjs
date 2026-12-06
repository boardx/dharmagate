import {yardAvatarPresets,defaultYardPreset} from './yard-avatar-presets.mjs';
import {createWalkPairs} from './walk-pair-room.mjs';
import {createCourtyardChat} from './courtyard-chat-room.mjs';
import {createMeditationTimer} from '../practice/timer.mjs';

export const fixedPracticeRoom='huazang-preview';
const stepDelta={north:[0,.8],south:[0,-.8],east:[.8,0],west:[-.8,0]};
// In the 240-unit map, one world unit spans two pixels and a person has a
// seven-pixel radius. Start near the gate when clear. The wider grid provides
// 16 alternatives, 16 units apart, so one member can obstruct at most one.
const entrancePositions=[{x:0,z:0},{x:-4,z:8},{x:4,z:8},{x:-8,z:8}];
for(const z of [-16,0,16,32])for(const x of [-16,0,16,32])entrancePositions.push({x,z});

// One instance belongs to one authoritative room. The transport supplies connection
// identity and host eligibility. Neither is taken from a command's payload.
export function createFixedPracticeRoom({now=Date.now,eventSeating=false,reportStore=null}={}){
 const sessions=new Map();
 const capacity=eventSeating?16:4;
 const compass=['north','east','south','west'];
 let host=null,revision=0,expires,seatSessionActive=false;
 const unavailable=(a,b)=>a!==b&&(sessions.get(a)?.socialQuiet||sessions.get(b)?.socialQuiet||chat.blocked(a,b));
 const pairs=createWalkPairs({sessions,now,notify:broadcast,blocked:unavailable});
 const chat=createCourtyardChat({sessions,host:()=>host,now,room:fixedPracticeRoom,reportStore,
   onBlock(a,b){pairs.interrupt(a,b);broadcast()},onBlocksExpired:broadcast});
 const timer=createMeditationTimer();
 const reset=()=>{seatSessionActive=false;timer.finish(now());timer.configure({minutes:1,preparationSeconds:0});};
 reset();
 function snapshot(){
  const at=now(),s=timer.snapshot(at);
  if(seatSessionActive&&s.state==='finished'){clearSeats();seatSessionActive=false}
  return {type:'state',room:fixedPracticeRoom,roomFacing:'cardinal-v1',appearance:'globe-preset-v1',sharedTimer:'huazang-timer-v1',quietHallGesture:'palms-v1',zoneChat:'court-tea-v1',quietSeats:'quiet-seat-v1',walkInvites:'walk-pair-v1',walkBlock:'ten-minute-v1',socialQuiet:'session-quiet-v1',walkMeetup:'public-zone-v1',host,revision,serverTime:at,
   peers:[...sessions.values()].map(({id,name,muted,hostMuted,mode,preset,position,facing,palms,seat,seatVersion})=>({id,name,muted,...(hostMuted?{muteReason:'host'}:{}),mode,preset,position,facing,palms:palms===true,seat:seat??null,seatVersion:seatVersion??0})),
   timer:{phase:s.state,durationMs:s.durationMs,pausedRemaining:s.remainingMs,
    startedAt:s.state==='running'?at-(s.durationMs-s.remainingMs):null}};
 }
 function clearSeats(){
  for(const member of sessions.values())if(member.seat){member.seat=null;member.seatVersion++}
 }
 function broadcast(movedId){
  clearTimeout(expires);
  const state=snapshot();
  for(const member of sessions.values()){
   const view={...state,peers:state.peers.map(p=>p.id===member.id&&member.socialQuiet?{...p,quietSelf:true}:unavailable(member.id,p.id)?{...p,canInteract:false,palms:false}:p),walkPair:pairs.publicView(member)};
   let message=view;
   if(member.poseUpdates){
    const previous=member.lastView;
    const moved=previous&&typeof movedId==='string'&&view.peers.find(peer=>peer.id===movedId);
    if(moved){
     // Use a compact update only when the recipient's full view is otherwise identical.
     // Pair expiry, room timers, seat changes and interaction restrictions still reach the client.
     // A ticking clock can travel with a negotiated pose. Any other timer
     // change (including start, pause or expiry) still requires a full view.
     const ticking=member.timedPose&&previous.timer.phase==='running'&&view.timer.phase==='running'&&
       previous.timer.pausedRemaining-(view.serverTime-previous.serverTime)===view.timer.pausedRemaining;
     const preview={...previous,serverTime:view.serverTime,
       timer:ticking?{...previous.timer,pausedRemaining:view.timer.pausedRemaining}:previous.timer,
       peers:previous.peers.map(peer=>
       peer.id===movedId?{...peer,position:moved.position,facing:moved.facing}:peer)};
     if(JSON.stringify(preview)===JSON.stringify(view))message={type:'pose',room:fixedPracticeRoom,id:movedId,
       position:moved.position,facing:moved.facing,serverTime:view.serverTime,...(ticking?{remainingMs:view.timer.pausedRemaining}:{})};
    }
    member.lastView=view;
   }
   member.send(message);
  }
  if(state.timer.phase==='running')expires=setTimeout(()=>{revision++;broadcast()},Math.max(1,state.timer.pausedRemaining));
 }
 function connect({id,mayHost=false,preferences={},send}){
  if(typeof id!=='string'||!id||typeof send!=='function')throw Error('ROOM_TRANSPORT_ID_REQUIRED');
  let member;
  const error=code=>{send({type:'error',room:fixedPracticeRoom,code});return false};
  function leave(){
   if(!member||sessions.get(id)!==member)return;
   pairs.leave(member);sessions.delete(id);member=null;
   if(host===id){host=null;timer.pause(now())}
   if(!sessions.size)reset();
   revision++;broadcast();
  }
  function command(data){
   if(!data||typeof data!=='object'||Array.isArray(data))return error('invalid_command');
   if(data.room!==undefined&&data.room!==fixedPracticeRoom)return error('wrong_room');
   if(data.type==='join'){
    if(data.room!==fixedPracticeRoom)return error('wrong_room');
    if(chat.removed(id))return error('zone_removed');
    if(member||sessions.has(id))return error('already_joined');
    const reserveHost=eventSeating&&mayHost!==true&&![...sessions.values()].some(peer=>peer.hostEligible);
    if(sessions.size>=capacity)return error('room_full');
    if(reserveHost&&sessions.size===capacity-1)return error('host_seat_reserved');
    const present=[...sessions.values()];
    const position=entrancePositions.find(p=>present.every(({position:q})=>Math.hypot(p.x-q.x,p.z-q.z)>=7.5));
    member={id,send,membershipKey:crypto.randomUUID(),socialQuiet:preferences.socialQuiet===true,hostEligible:mayHost===true,disconnect:leave,name:String(data.name||'访客').slice(0,32),muted:true,mode:'2d',position:{...position},facing:'north',preset:typeof data.preset==='string'&&Object.hasOwn(yardAvatarPresets,data.preset)?data.preset:defaultYardPreset};
    sessions.set(id,member);send({type:'welcome',room:fixedPracticeRoom,id,relativeSteps:true,poseUpdates:true,timedPose:true,mayClaimHost:member.hostEligible});revision++;broadcast();return true;
   }
   if(!member||sessions.get(id)!==member)return error('join_required');
   if(data.type==='social_quiet'){
    if(typeof data.active!=='boolean'||Object.keys(data).some(k=>!['type','room','active'].includes(k)))return error('invalid_quiet');
    member.socialQuiet=preferences.socialQuiet=data.active;
    if(member.socialQuiet){
     member.muted=true;member.palms=false;
     const pair=member.walkPair;
     if(pair)pairs.interrupt(id,pair.from===id?pair.to:pair.from);
    }
    broadcast();chat.refresh();return true;
   }
   if(member.socialQuiet&&data.type==='zone_write')return error('zone_quiet');
   if(typeof data.type==='string'&&data.type.startsWith('zone_'))return chat.command(member,data,error);
   if(data.type==='walk_block'){
    if(Object.keys(data).some(k=>!['type','room','target'].includes(k))||data.target===id||!sessions.has(data.target))return error('walk_target');
    chat.block(id,data.target);return true;
   }
   if(['walk_invite','walk_reply','walk_zone'].includes(data.type))return pairs.command(member,data,error);
   if(data.type==='leave'){leave();return true}
   if(data.type==='wave'){
    if(Object.keys(data).some(key=>key!=='type'&&key!=='room'))return error('invalid_gesture');
    const gesture={type:'wave',id:member.id,room:fixedPracticeRoom,eventId:crypto.randomUUID()};
    for(const peer of sessions.values())if(!unavailable(id,peer.id))peer.send(gesture);
    return true;
   }
   if(data.type==='appearance'){
    if(typeof data.preset!=='string'||!Object.hasOwn(yardAvatarPresets,data.preset)||
       Object.keys(data).some(k=>!['type','room','preset'].includes(k)))return error('invalid_appearance');
    if(member.preset!==data.preset){member.preset=data.preset;broadcast();}
    return true;
   }
   if(data.type==='turn'){
    if(!['left','right'].includes(data.direction)||Object.keys(data).some(k=>!['type','room','direction'].includes(k)))return error('invalid_turn');
    member.facing=compass[(compass.indexOf(member.facing)+(data.direction==='right'?1:3))%4];
    broadcast(id);return true;
   }
   if(data.type==='step'){
    if(typeof data.direction!=='string'||!Object.hasOwn(stepDelta,data.direction)||Object.keys(data).some(k=>!['type','room','direction'].includes(k)))return error('invalid_position');
    const [dx,dz]=stepDelta[data.direction];
    data={type:'position',x:Math.max(-45,Math.min(45,member.position.x+dx)),z:Math.max(-45,Math.min(45,member.position.z+dz))};
   }
   if(data.type==='position'){
    if(Object.keys(data).some(k=>!['type','room','x','z'].includes(k))||
      ![data.x,data.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=45))return error('invalid_position');
    const dx=data.x-member.position.x,dz=data.z-member.position.z;
    if(dx||dz)member.facing=Math.abs(dx)>Math.abs(dz)?(dx>0?'east':'west'):(dz>0?'north':'south');
    member.position={x:data.x,z:data.z};broadcast(id);return true;
   }
   if(data.type==='signal'){
    if(Object.keys(data).some(k=>!['type','room','to','kind','data'].includes(k))||
      !['offer','answer','ice'].includes(data.kind)||typeof data.data!=='string'||data.data.length>16000)return error('invalid_signal');
    if(member.hostMuted)return error('host_muted');
    let signal;
    try{signal=JSON.parse(data.data)}catch{return error('invalid_signal')}
    if(signal?.type!==data.kind||(data.kind==='ice'?!signal.candidate||typeof signal.candidate.candidate!=='string':typeof signal.sdp!=='string'))return error('invalid_signal');
    const peer=sessions.get(data.to);
    if(!peer||peer===member||peer.hostMuted||unavailable(id,peer.id))return error('voice_unavailable');
    peer.send({type:'signal',room:fixedPracticeRoom,from:id,to:peer.id,kind:data.kind,data:data.data});return true;
   }
   if(data.type==='mute'){
    if(typeof data.muted!=='boolean')return error('invalid_mute');
    if(!data.muted&&member.socialQuiet)return error('social_quiet');
    if(!data.muted&&member.hostMuted)return error('host_muted');
    if(!data.muted&&['running','paused'].includes(timer.snapshot(now()).state))return error('meditation_muted');
    member.muted=data.muted;broadcast();return true;
   }
   if(data.type==='hostmute'){
    if(host!==id)return error('host_required');
    for(const peer of sessions.values()){
     if(peer===member)continue;
     peer.muted=true;peer.hostMuted=true;
     peer.send({type:'voice-host-mute',room:fixedPracticeRoom,target:peer.id,serverAuthorized:true});
    }
    broadcast();return true;
   }
   if(data.type==='mode'&&['2d','3d'].includes(data.mode)){member.mode=data.mode;if(data.poseUpdates===true){member.poseUpdates=true;member.timedPose=data.timedPose===true}broadcast();return true}
   if(data.type==='quiet_seat'){
    if(Object.keys(data).some(key=>!['type','room','action','expect'].includes(key)))return error('invalid_seat');
    if(data.expect!==(member.seatVersion??0))return error('stale_seat');
    const from=member.seat??null;
    const next=data.action;
    const allowed=next==='ready'&&[null,'left','paused'].includes(from) ||
      next==='paused'&&from==='ready' || next==='left'&&['ready','paused'].includes(from);
    if(!allowed)return error('invalid_seat');
    member.seat=next;member.seatVersion=(member.seatVersion??0)+1;broadcast();return true;
   }
   if(data.type==='hall_palms'){
    if(data.active===true&&member.socialQuiet)return error('social_quiet');
    if(typeof data.active!=='boolean'||Object.keys(data).some(key=>!['type','active','room'].includes(key)))return error('invalid_gesture');
    if(Boolean(member.palms)!==data.active){member.palms=data.active;broadcast()}
    return true;
   }
   if(data.type==='hostcreate'){
    if(mayHost!==true||host&&host!==id)return error('host_forbidden');
    if(!host){host=id;revision++;broadcast();chat.refresh()}return true;
   }
   if(data.type!=='shared_timer')return error('unsupported');
   if(host!==id)return error('host_required');
   if(data.revision!==revision)return error('stale_revision');
   const phase=timer.snapshot(now()).state;
   if(data.action==='start'&&['idle','finished'].includes(phase)&&Number.isInteger(data.minutes)&&data.minutes>=1&&data.minutes<=180){
    timer.configure({minutes:data.minutes,preparationSeconds:0});timer.start(now());seatSessionActive=true;
    // The first shared snapshot must agree with the mute applied by every practice client.
    for(const peer of sessions.values())peer.muted=true;
   }else if(data.action==='pause'&&phase==='running')timer.pause(now());
   else if(data.action==='resume'&&phase==='paused')timer.resume(now());
   else if(data.action==='finish'&&['running','paused','finished'].includes(phase)){timer.finish(now());clearSeats();seatSessionActive=false}
   else return error('invalid_transition');
   revision++;broadcast();return true;
  }
  function boardMembership(){
   if(!member||sessions.get(id)!==member)return null;
   return {subject:id,room:fixedPracticeRoom,membershipKey:member.membershipKey};
  }
  return {command,leave,boardMembership};
 }
 return {connect,snapshot};
}
