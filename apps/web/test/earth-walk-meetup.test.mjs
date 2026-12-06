import test from 'node:test';
import assert from 'node:assert/strict';
import {createFixedPracticeRoom,fixedPracticeRoom} from '../src/earth/fixed-practice-room.mjs';
test('public area indications are scoped, ephemeral, replaced on movement and revoked on exit',()=>{
 let at=1000;const room=createFixedPracticeRoom({now:()=>at});
 function member(id){
   const events=[],socket=room.connect({id,send:m=>events.push(m)});
   const send=(type,params)=>socket.command({type,...params});send('join',{room:fixedPracticeRoom});
   return {send,view:()=>events.filter(e=>e.type==='state').at(-1).walkPair,leave:socket.leave};
 }
 const a=member('a'),b=member('b'),c=member('c');
 a.send('walk_invite',{target:'b',previous:null,previousState:null});const request=a.view().id;
 const zone=(p,value)=>p.send('walk_zone',{request,zone:value});
 assert.equal(zone(b,'court'),false);b.send('walk_reply',{request,action:'accept'});
 assert.equal(zone(c,'court'),false);assert.equal(zone(b,'other'),false);
 assert.equal(b.send('walk_zone',{request,zone:'tea',lat:1,lon:2}),false);
 zone(b,'tea');assert.equal(a.view().otherZone,'tea');assert.equal(c.view(),null);
 zone(b,'hall');assert.equal(a.view().otherZone,'hall');
 at+=60001;a.send('mode',{mode:'2d'});assert.equal(a.view().otherZone,null);
 zone(b,'tea');zone(b,null);assert.equal(a.view().otherZone,null);
 zone(b,'tea');a.send('walk_reply',{request,action:'end'});assert.equal(a.view().otherZone,null);assert.equal(zone(a,'court'),false);
 b.leave();a.leave();c.leave();
});
