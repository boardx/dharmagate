import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom} from '../src/earth/fixed-practice-room.mjs';
test('private invitation arbitration, re-invite, expiry, duplicate replies and disconnect',()=>{
 let at=1000;const room=createFixedPracticeRoom({now:()=>at});
 function member(id){
   const events=[],p=room.connect({id,send:x=>events.push(x)});p.command({type:'join',room:fixedPracticeRoom});
   const state=()=>events.filter(x=>x.type==='state').at(-1).walkPair;
   const invite=target=>p.command({type:'walk_invite',target,previous:state()?.id??null,previousState:state()?.state??null});
   const reply=(action,request=state()?.id)=>p.command({type:'walk_reply',action,request});
   return {invite,reply,state,leave:p.leave,events};
 }
 const a=member('a'),b=member('b'),c=member('c');
 assert.equal(a.invite('b'),true);const first=a.state().id;
 assert.equal(c.state(),null);assert.equal(c.reply('accept',first),false);
 assert.equal(b.invite('a'),false);assert.equal(a.reply('accept'),false);
 assert.equal(b.reply('decline'),true);assert.equal(a.state().state,'declined');
 assert.equal(a.invite('b'),true);assert.notEqual(first,a.state().id);
 assert.equal(b.reply('accept',first),false);assert.equal(b.reply('accept'),true);
 assert.equal(c.invite('a'),false);assert.equal(a.reply('end'),true);assert.equal(b.state().state,'ended');
 assert.equal(a.invite('b'),true);assert.equal(a.reply('cancel'),true);assert.equal(b.state().state,'cancelled');
 assert.equal(a.invite('b'),false);at+=61000;
 assert.equal(a.invite('b'),true);at+=60001;
 assert.equal(b.reply('accept'),false);assert.equal(a.state().state,'expired');assert.equal(b.state().state,'expired');
 b.invite('a');a.reply('accept');b.leave();assert.equal(a.state().state,'departed');
 const b2=member('b');assert.equal(b2.state(),null);assert.equal(c.state(),null);
 a.leave();b2.leave();c.leave();
});
