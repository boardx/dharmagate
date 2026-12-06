import test from 'node:test';
import assert from 'node:assert/strict';
import {createFixedPracticeRoom,fixedPracticeRoom} from '../src/earth/fixed-practice-room.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('fixed room rejects wrong-room joins, guest commands, stale revisions and departed connections',()=>{
 let at=1000;
 const room=createFixedPracticeRoom({now:()=>at});
 const guest=(id,mayHost=false)=>{
  const seen=[],connection=room.connect({id,mayHost,send:m=>seen.push(m)});return {...connection,seen};
 };
 const host=guest('a',true),peer=guest('b');
 const join={type:'join',room:fixedPracticeRoom};
 assert.equal(host.command({...join,room:'other'}),false);
 assert.equal(room.snapshot().peers.length,0);
 host.command(join);peer.command(join);host.command({type:'hostcreate'});
 const start={type:'shared_timer',action:'start',minutes:1,revision:room.snapshot().revision};
 assert.equal(peer.command(start),false);
 assert.equal(host.command({...start,room:'other'}),false);
 assert.equal(host.command(start),true);
 assert.equal(host.command(start),false);
 at+=20000;assert.equal(room.snapshot().timer.pausedRemaining,40000);
 host.leave();assert.equal(room.snapshot().timer.phase,'paused');
 assert.equal(host.command({...start,action:'resume',revision:room.snapshot().revision}),false);
 assert.equal(guest('b').command(join),false);
 peer.leave();assert.equal(room.snapshot().timer.phase,'idle');
 const replacement=guest('a',true);replacement.command(join);host.leave();assert.equal(room.snapshot().peers.length,1);replacement.leave();
});

test('room panel is served through enabled monastery fallback without replacing existing host or auth response',async()=>{
 const path='https://development.invalid/preview/globe/fixed-practice-panel.js';
 for(const code of [200,401,403,404]){
  const host={fetch:()=>new Response('host',{status:code})};
  const response=await createMonasteryEntry(host,{enabled:true}).fetch(new Request(path),{});
  if(code===404){assert.equal(response.status,200);assert.match(await response.text(),/export function mountFixedPracticePanel/)}
  else{assert.equal(response.status,code);assert.equal(await response.text(),'host')}
 }
});

test('optional palms belongs to the joined sender and leaves host timer revisions intact',()=>{
 const room=createFixedPracticeRoom(),receiver=[],sender=room.connect({id:'fixture-a',send(){}}),observer=room.connect({id:'fixture-b',send:m=>receiver.push(m)});
 const gesture={type:'hall_palms',active:true},join={type:'join',room:fixedPracticeRoom};
 assert.equal(sender.command(gesture),false);
 sender.command(join);observer.command(join);
 const revision=room.snapshot().revision;
 assert.equal(sender.command({...gesture,id:'fixture-b'}),false);
 assert.equal(sender.command({...gesture,room:'another'}),false);
 assert.equal(sender.command(gesture),true);
 const count=receiver.length;
 assert.equal(sender.command(gesture),true);assert.equal(receiver.length,count);
 assert.deepEqual(room.snapshot().peers.map(p=>p.palms),[true,false]);
 assert.equal(room.snapshot().revision,revision);
 sender.leave();assert.deepEqual(room.snapshot().peers.map(p=>p.palms),[false]);observer.leave();
});

test('wave events bind the active membership, respect quiet and never replay to a rejoin',()=>{
 const room=createFixedPracticeRoom(), join={type:'join',room:fixedPracticeRoom};
 const connect=id=>{
  const messages=[], member=room.connect({id,send:event=>messages.push(event)});
  member.command(join);
  return {...member,waves:()=>messages.filter(event=>event.type==='wave')};
 };
 const first=connect(crypto.randomUUID()),second=connect(crypto.randomUUID());
 assert.equal(first.command({type:'wave',id:'other'}),false);
 assert.equal(first.command({type:'wave',room:'other'}),false);
 assert.equal(second.waves().length,0);
 assert.equal(first.command({type:'wave'}),true);
 const event=second.waves()[0];
 assert.equal(event.id,room.snapshot().peers[0].id);
 assert.equal(event.room,fixedPracticeRoom);
 assert.match(event.eventId,/^[a-f0-9-]{36}$/);
 second.command({type:'social_quiet',active:true});
 first.command({type:'wave'});
 assert.equal(second.waves().length,1);
 first.leave();
 assert.equal(first.command({type:'wave'}),false);
 const returning=connect(event.id);
 assert.deepEqual(returning.waves(),[]);
 returning.leave();second.leave();
});

test('clue-board membership belongs to the admitted socket and changes on rejoin',()=>{
 const service=createFixedPracticeRoom(),identity=crypto.randomUUID();
 const first=service.connect({id:identity,send(){}});
 const other=service.connect({id:identity,send(){}});
 const join={type:'join',room:fixedPracticeRoom};
 assert.equal(first.boardMembership(),null);
 assert.equal(first.command(join),true);
 const binding=first.boardMembership();
 assert.equal(binding.subject,identity);
 assert.equal(binding.room,fixedPracticeRoom);
 assert.equal(other.command(join),false);
 assert.equal(other.boardMembership(),null);
 first.leave();
 assert.equal(first.boardMembership(),null);
 assert.equal(other.command(join),true);
 assert.notEqual(other.boardMembership().membershipKey,binding.membershipKey);
 assert.equal(first.boardMembership(),null);
 other.leave();
});

test('fixed-room facing belongs to the admitted member and survives an in-place turn',()=>{
 const room=createFixedPracticeRoom(),seen=[];
 const sender=room.connect({id:'a',send:()=>{}}),other=room.connect({id:'b',send:m=>seen.push(m)});
 const turn={type:'turn',direction:'left'};
 assert.equal(sender.command(turn),false);
 for(const member of [sender,other])member.command({type:'join',room:fixedPracticeRoom});
 assert.equal(room.snapshot().roomFacing,'cardinal-v1');
 sender.command({type:'position',x:.8,z:0});
 assert.equal(seen.at(-1).peers[0].facing,'east');
 assert.equal(sender.command({...turn,id:'b'}),false);
 assert.equal(sender.command({...turn,room:'another-room'}),false);
 assert.equal(sender.command({...turn,direction:'north'}),false);
 assert.equal(sender.command(turn),true);
 assert.equal(seen.at(-1).peers[0].facing,'north');
 assert.deepEqual(seen.at(-1).peers[0].position,{x:.8,z:0});
 assert.equal(seen.at(-1).peers[1].facing,'north');
 sender.leave();
 assert.equal(sender.command(turn),false);
 assert.equal(seen.at(-1).peers.length,1);
 other.leave();
});

test('host eligibility is disclosed only on the authorized connection and never taken from join data',()=>{
 const room=createFixedPracticeRoom(),visitorFrames=[],hostFrames=[];
 const visitor=room.connect({id:'visitor',send:msg=>visitorFrames.push(msg)});
 const organizer=room.connect({id:'organizer',mayHost:true,send:msg=>hostFrames.push(msg)});
 visitor.command({type:'join',room:fixedPracticeRoom,name:'room host',mayClaimHost:true});
 organizer.command({type:'join',room:fixedPracticeRoom,name:'Participant'});
 assert.equal(visitorFrames[0].mayClaimHost,false);
 assert.equal(hostFrames[0].mayClaimHost,true);
 assert.ok(visitorFrames.filter(m=>m.type==='state').every(m=>m.peers.every(p=>!('hostEligible' in p)&&!('mayClaimHost' in p))));
 assert.equal(visitor.command({type:'hostcreate'}),false);
 assert.equal(organizer.command({type:'hostcreate'}),true);
 assert.equal(room.snapshot().host,'organizer');
 organizer.leave();
 assert.equal(room.snapshot().host,null);
 assert.equal(visitor.command({type:'hostcreate'}),false);
 visitor.leave();
});

test('appearance is an allowed project preset for the joined identity only',()=>{
 const room=createFixedPracticeRoom(),others=[];
 const watch=room.connect({id:'a',send:frame=>others.push(frame)});
 const visitor=room.connect({id:'b',send(){}});
 watch.command({type:'join',room:fixedPracticeRoom,name:'same name',preset:'not-a-preset'});
 visitor.command({type:'join',room:fixedPracticeRoom,name:'same name',preset:'plum'});
 const current=()=>room.snapshot().peers.map(p=>[p.id,p.preset]);
 assert.deepEqual(current(),[['a','sage'],['b','plum']]);
 assert.equal(room.snapshot().appearance,'globe-preset-v1');
 const change={type:'appearance',room:fixedPracticeRoom,preset:'gold'};
 for(const invalid of [{...change,to:'a'},{...change,room:'other'},{...change,preset:'constructor'},{...change,preset:['gold']}]){
   assert.equal(visitor.command(invalid),false);
   assert.deepEqual(current(),[['a','sage'],['b','plum']]);
 }
 assert.equal(visitor.command(change),true);
 assert.equal(others.at(-1).peers.find(p=>p.id==='b').preset,'gold');
 const snapshotCount=others.length;
 assert.equal(visitor.command(change),true);assert.equal(others.length,snapshotCount);
 visitor.leave();
 assert.equal(visitor.command(change),false);assert.deepEqual(current(),[['a','sage']]);
 watch.leave();
});

test('all sixteen event entrants can distinguish their figures without relocating anyone',()=>{
 const room=createFixedPracticeRoom({eventSeating:true}),members=[];
 for(let i=0;i<16;i++){
   const before=room.snapshot().peers.map(p=>p.position);
   const member=room.connect({id:'member-'+i,mayHost:i===0,send(){}});
   members.push(member);
   assert.ok(member.command({type:'join',room:fixedPracticeRoom}));
   const after=room.snapshot().peers.map(p=>p.position),last=after.at(-1);
   assert.deepEqual(after.slice(0,-1),before);
   assert.ok(before.every(p=>Math.hypot(p.x-last.x,p.z-last.z)>=7.5));
 }
 for(const member of members)member.leave();
});

test('relative steps follow authoritative socket order, legacy positions and room limits',()=>{
 const service=createFixedPracticeRoom(),messages=[],member=service.connect({id:'a',send:m=>messages.push(m)});
 const step={type:'step',direction:'east'};
 assert.equal(member.command(step),false);
 member.command({type:'join',room:fixedPracticeRoom});
 assert.equal(messages.find(m=>m.type==='welcome').relativeSteps,true);
 for(const invalid of [{...step,id:'b'},{...step,room:'other'},{...step,direction:null},{...step,direction:'constructor'}]){
  assert.equal(member.command(invalid),false);
 }
 for(let i=0;i<6;i++)assert.equal(member.command(step),true);
 const own=()=>service.snapshot().peers[0];
 assert.ok(Math.abs(own().position.x-4.8)<1e-8);
 member.command({type:'position',x:44.8,z:-45});
 member.command(step);member.command({type:'step',direction:'south'});
 assert.deepEqual(own().position,{x:45,z:-45});
 assert.equal(own().facing,'east');
 member.leave();
 assert.equal(member.command(step),false);
});

test('movement sends a compact pose only after opt-in and leaves full room changes intact',()=>{
 const room=createFixedPracticeRoom({now:()=>1000});
 const open=id=>{
   const seen=[];
   const member=room.connect({id,send:message=>seen.push(message)});
   member.command({type:'join',room:fixedPracticeRoom});
   return {member,seen};
 };
 const modern=open('viewer'),legacy=open('walker');
 modern.member.command({type:'mode',mode:'2d',poseUpdates:true});
 assert.equal(modern.seen.at(-1).type,'state');
 legacy.member.command({type:'step',direction:'east'});
 const pose=modern.seen.at(-1);
 assert.deepEqual(pose,{type:'pose',room:fixedPracticeRoom,id:'walker',position:{x:-3.2,z:8},facing:'east',serverTime:1000});
 assert.equal(legacy.seen.at(-1).type,'state');
 legacy.member.command({type:'appearance',preset:'plum'});
 assert.equal(modern.seen.at(-1).type,'state');
 legacy.member.leave();
 assert.deepEqual(modern.seen.at(-1).peers.map(p=>p.id),['viewer']);
 modern.member.leave();
});

test('a movement update carries a full timer snapshot when the room timer has advanced',()=>{
 let at=1000;
 const room=createFixedPracticeRoom({now:()=>at}),seen=[];
 const host=room.connect({id:'host',mayHost:true,send:message=>seen.push(message)});
 try{
  host.command({type:'join',room:fixedPracticeRoom});
  host.command({type:'mode',mode:'2d',poseUpdates:true});
  host.command({type:'hostcreate'});
  host.command({type:'shared_timer',action:'start',minutes:1,revision:room.snapshot().revision});
  at+=1000;
  host.command({type:'turn',direction:'left'});
  assert.equal(seen.at(-1).type,'state');
  assert.equal(seen.at(-1).timer.pausedRemaining,59000);
  assert.equal(seen.at(-1).peers[0].facing,'west');
 }finally{host.leave()}
});

test('negotiated timed poses keep the running clock authoritative and send complete transitions',()=>{
 let at=1000;
 const room=createFixedPracticeRoom({now:()=>at}),seen=[],old=[];
 const host=room.connect({id:'host',mayHost:true,send:m=>seen.push(m)});
 const visitor=room.connect({id:'visitor',send:m=>old.push(m)});
 try{
  host.command({type:'join',room:fixedPracticeRoom});
  assert.equal(seen.find(m=>m.type==='welcome').timedPose,true);
  host.command({type:'mode',mode:'2d',poseUpdates:true,timedPose:true});
  visitor.command({type:'join',room:fixedPracticeRoom});
  visitor.command({type:'mode',mode:'2d',poseUpdates:true});
  host.command({type:'hostcreate'});
  const action=name=>host.command({type:'shared_timer',action:name,minutes:1,revision:room.snapshot().revision});
  assert.equal(action('start'),true);
  at+=1000;
  visitor.command({type:'step',direction:'east'});
  assert.equal(seen.at(-1).type,'pose');
  assert.equal(seen.at(-1).remainingMs,59000);
  assert.equal(old.at(-1).type,'state');
  assert.equal(old.at(-1).timer.pausedRemaining,59000);
  assert.equal(action('pause'),true);
  assert.equal(seen.at(-1).timer.phase,'paused');
  at+=500;
  assert.equal(action('resume'),true);
  assert.equal(seen.at(-1).timer.phase,'running');
  at+=250;
  visitor.command({type:'turn',direction:'left'});
  assert.equal(seen.at(-1).remainingMs,58750);
  at+=59000;
  visitor.command({type:'turn',direction:'left'});
  assert.equal(seen.at(-1).type,'state');
  assert.equal(seen.at(-1).timer.phase,'finished');
 }finally{visitor.leave();host.leave()}
});
