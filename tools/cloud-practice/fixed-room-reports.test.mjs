import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openFixedRoomReports} from './fixed-room-reports.mjs';
import {createFixedPracticeRoom,fixedPracticeRoom} from '../../apps/web/src/earth/fixed-practice-room.mjs';

test('private queue reopens without extending retention or changing the subject identifier',t=>{
 const root=mkdtempSync(join(tmpdir(),'dg-fixed-report-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const now=Date.now(),report={id:'row-1',name:'A',author:'participant-id',zone:'court',text:'test excerpt',until:now+600000};
 let store=openFixedRoomReports(root);
 const member=store.memberId('applicant');
 store.save(report);store.save({...report,until:now+900000});store.close();
 store=openFixedRoomReports(root);
 try{
  assert.equal(store.memberId('applicant'),member);
  assert.deepEqual({...store.load(now)[0]},report);
  assert.equal(statSync(join(root,'fixed-room.sqlite3')).mode & 0o777,0o600);
  assert.deepEqual(store.load(report.until),[]);
 }finally{store.close()}
});

test('no acknowledgement on failed report persistence; retry commits and exposes only the private queue',()=>{
 let fail=true,records=[];
 const store={load:()=>[],save(row){if(fail)throw Error('unavailable');records.push(row)},remove(){if(fail)throw Error('unavailable')}};
 const room=createFixedPracticeRoom({reportStore:store});
 function join(id,mayHost=false){
  const seen=[],link=room.connect({id,mayHost,send:m=>seen.push(m)});
  link.command({type:'join',room:fixedPracticeRoom,name:id});link.command({type:'zone_select',zone:'court'});
  return {seen,...link};
 }
 const a=join('a'),b=join('b'),h=join('host',true);
 h.command({type:'hostcreate'});a.command({type:'zone_write',zone:'court',text:'test'});
 const message=b.seen.findLast(m=>m.type==='zone_view').messages[0].id;
 const command={type:'zone_report',message};
 assert.equal(b.command(command),false);assert.ok(!b.seen.some(m=>m.type==='zone_reported'));
 fail=false;assert.equal(b.command(command),true);b.command(command);assert.equal(records.length,1);
 fail=true;assert.equal(h.command({type:'zone_resolve',report:message,action:'dismiss'}),false);
 assert.equal(h.seen.findLast(m=>m.type==='zone_view').reports.length,1);
 assert.equal(b.seen.findLast(m=>m.type==='zone_view').reports.length,0);
 for(const person of [a,b,h])person.leave();
});

for(const action of ['mute','remove']){
 test(action+' survives a room restart up to the original expiry',t=>{
  const root=mkdtempSync(join(tmpdir(),'dg-room-moderation-'));
  let at=Date.now(),store=openFixedRoomReports(root);
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true})});
  let room=createFixedPracticeRoom({reportStore:store,now:()=>at});
  function participant(subject,mayHost=false){
   const seen=[];
   const link=room.connect({id:store.memberId(subject),mayHost,send:m=>seen.push(m)});
   const join=()=>link.command({type:'join',room:fixedPracticeRoom,name:'display'});
   const enter=()=>link.command({type:'zone_select',zone:'court'});
   const write=()=>link.command({type:'zone_write',zone:'court',text:'reported development example'});
   return {link,seen,join,enter,write};
  }
  const author=participant('one'),reporter=participant('two'),moderator=participant('three',true);
  for(const member of [author,reporter,moderator]){assert.equal(member.join(),true);member.enter()}
  moderator.link.command({type:'hostcreate'});
  author.write();
  const id=reporter.seen.findLast(m=>m.type==='zone_view').messages[0].id;
  assert.equal(reporter.link.command({type:'zone_report',message:id}),true);
  assert.equal(moderator.link.command({type:'zone_resolve',report:id,action}),true);
  const expires=at+600000;
  for(const member of [author,reporter,moderator])member.link.leave();
  store.close();store=openFixedRoomReports(root);at=expires-1;
  room=createFixedPracticeRoom({reportStore:store,now:()=>at});
  assert.deepEqual(store.load(at),[]);
  assert.deepEqual({...store.loadRestrictions(at)[0]},{author:store.memberId('one'),action,until:expires});
  const returning=participant('one'),other=participant('four');
  assert.equal(other.join(),true);other.enter();assert.equal(other.write(),true);
  if(action==='mute'){
   assert.equal(returning.join(),true);returning.enter();assert.equal(returning.write(),false);
  }else assert.equal(returning.join(),false);
  at=expires;
  if(action==='remove'){assert.equal(returning.join(),true);returning.enter()}
  assert.equal(returning.write(),true);
  assert.deepEqual(store.loadRestrictions(at),[]);
  returning.link.leave();other.link.leave();
 });
}

test('hosts cannot close reports about themselves; the next independent host can resolve them',()=>{
 const room=createFixedPracticeRoom();
 function person(id,mayHost){
  const seen=[];
  const peer=room.connect({id,mayHost,send:msg=>seen.push(msg)});
  peer.command({type:'join',room:fixedPracticeRoom,name:id});
  peer.command({type:'zone_select',zone:'tea'});
  return {seen,...peer};
 }
 const first=person('first',true),visitor=person('visitor',false),next=person('next',true);
 first.command({type:'hostcreate'});
 first.command({type:'zone_write',zone:'tea',text:'synthetic reported excerpt'});
 const message=visitor.seen.at(-1).messages[0].id;
 assert.equal(visitor.command({type:'zone_report',message}),true);
 assert.deepEqual(first.seen.findLast(m=>m.type==='zone_view').reports,[]);
 for(const action of ['dismiss','mute','remove'])assert.equal(first.command({type:'zone_resolve',report:message,action}),false);
 first.leave();
 assert.equal(next.command({type:'hostcreate'}),true);
 assert.equal(next.seen.findLast(m=>m.type==='zone_view').reports[0].id,message);
 assert.equal(next.command({type:'zone_resolve',report:message,action:'dismiss'}),true);
 next.leave();visitor.leave();
});

test('reviewed room grants expire, fail closed on conflicting declarations and keep no age data',async t=>{
 const {governedRoomGrants}=await import('./governed-room-grants.mjs');
 const {writeFileSync}=await import('node:fs');
 const directory=mkdtempSync(join(tmpdir(),'dg-permits-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const file=join(directory,'test.json');let clock=1000;
 const check=governedRoomGrants(file,{now:()=>clock});
 const config=grants=>({room:'huazang-preview',purpose:'development-reviewed-participation',grants});
 const member={subject:'participant',expiresAt:2500,mayHost:false};
 assert.equal(check(member.subject),null);
 writeFileSync(file,JSON.stringify(config([member])));clock=2000;
 assert.equal(check(member.subject).mayHost,false);
 clock=2500;assert.equal(check(member.subject),null);
 for(const bad of [config([{...member,expiresAt:90000,underReview:true}]),config([member,member]),
     {...config([member]),room:'different-room'}]){
  writeFileSync(file,JSON.stringify(bad));clock+=1000;assert.equal(check(member.subject),null);
 }
});

test('retrying a previously dismissed report does not reopen it, another audience member may report',()=>{
 const store=openFixedRoomReports();
 const room=createFixedPracticeRoom({reportStore:store});
 function join(id,mayHost=false){
  const seen=[],member=room.connect({id,mayHost,send:m=>seen.push(m)});
  member.command({type:'join',room:fixedPracticeRoom,name:id});
  member.command({type:'zone_select',zone:'court'});
  return {...member,seen};
 }
 const author=join('author'),reporter=join('reporter'),other=join('other'),host=join('host',true);
 try{
  host.command({type:'hostcreate'});
  author.command({type:'zone_write',zone:'court',text:'synthetic note'});
  const id=reporter.seen.findLast(m=>m.type==='zone_view').messages[0].id;
  const send={type:'zone_report',message:id},dismiss={type:'zone_resolve',report:id,action:'dismiss'};
  assert.equal(reporter.command(send),true);
  assert.equal(reporter.command(dismiss),false);
  assert.equal(host.command(dismiss),true);
  assert.equal(reporter.command(send),true);
  assert.deepEqual(store.load(Date.now()),[]);
  assert.deepEqual(host.seen.findLast(m=>m.type==='zone_view').reports,[]);
  assert.equal(other.command(send),true);
  assert.equal(store.load(Date.now()).length,1);
 }finally{
  for(const member of [author,reporter,other,host])member.leave();
  store.close();
 }
});
