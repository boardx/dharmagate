import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom as room} from '../src/earth/fixed-practice-room.mjs';

test('quiet preferences are transport-owned, private to the identity, and enforced on both participants',()=>{
 const service=createFixedPracticeRoom(),aPrefs={},bPrefs={};
 const join=(id,preferences)=>{
   const messages=[];
   const link=service.connect({id,preferences,send:m=>messages.push(m)});
   assert.equal(link.command({type:'join',room,name:id,socialQuiet:true}),true);
   return {messages,last:()=>messages.findLast(m=>m.type==='state'),act:link.command,leave:link.leave};
 };
 const a=join('a',aPrefs),b=join('b',bPrefs),c=join('c',{});
 let returned;
 try{
   assert.ok(a.last().peers.every(p=>!p.quietSelf));
   a.act({type:'walk_invite',target:'b',previous:null,previousState:null});
   const request=b.last().walkPair.id;
   b.act({type:'walk_reply',request,action:'accept'});
   assert.equal(b.act({type:'social_quiet',active:true,target:'a'}),false);
   assert.equal(b.act({type:'social_quiet',active:true}),true);
   assert.equal(bPrefs.socialQuiet,true);assert.equal(aPrefs.socialQuiet,undefined);
   assert.equal(b.last().walkPair.state,'ended');assert.equal(a.last().walkPair.state,'ended');
   assert.equal(b.last().peers.find(p=>p.id==='b').quietSelf,true);
   assert.ok(c.last().peers.every(p=>!p.quietSelf));
   const signal={type:'signal',kind:'offer',data:'{"type":"offer","sdp":"example"}'};
   assert.equal(b.act({...signal,to:'c'}),false);assert.equal(c.act({...signal,to:'b'}),false);
   assert.equal(b.act({type:'mute',muted:false}),false);
   assert.equal(b.act({type:'zone_write',zone:'court',text:'quiet'}),false);
   assert.equal(b.act({type:'position',x:1,z:0}),true);
   assert.equal(c.act({type:'walk_invite',target:'b',previous:null,previousState:null}),false);
   b.leave();returned=join('b',bPrefs);
   assert.equal(returned.last().peers.find(p=>p.id==='b').quietSelf,true);
   returned.act({type:'social_quiet',active:false});
   assert.equal(returned.last().peers.find(p=>p.id==='b').muted,true);
   assert.equal(c.act({type:'walk_invite',target:'b',previous:null,previousState:null}),true);
 }finally{a.leave();b.leave();returned?.leave();c.leave();}
});

test('joined palms are visible only to available observers and a quiet sender must opt in again',()=>{
 const service=createFixedPracticeRoom();
 function join(id){
  let state;
  const link=service.connect({id,send:message=>{if(message.type==='state')state=message}});
  link.command({type:'join',room,name:id});
  return {...link,sees:peer=>state.peers.find(p=>p.id===peer)?.palms};
 }
 const a=join('a'),b=join('b'),c=join('c');
 try{
  assert.equal(a.command({type:'hall_palms',active:true}),true);
  assert.equal(b.sees('a'),true);assert.equal(c.sees('a'),true);
  b.command({type:'walk_block',target:'a'});
  assert.equal(b.sees('a'),false);assert.equal(c.sees('a'),true);
  a.command({type:'social_quiet',active:true});
  assert.equal(c.sees('a'),false);
  assert.equal(a.command({type:'hall_palms',active:true}),false);
  a.command({type:'social_quiet',active:false});assert.equal(c.sees('a'),false);
  a.command({type:'hall_palms',active:true});assert.equal(c.sees('a'),true);
 }finally{a.leave();b.leave();c.leave()}
});
