import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom as room} from '../src/earth/fixed-practice-room.mjs';

test('an event reserves one of sixteen places for an eligible host, including after the host disconnects',()=>{
 const event=createFixedPracticeRoom({eventSeating:true});
 function guest(id,mayHost=false){
   const frames=[];
   const link=event.connect({id,mayHost,send:msg=>frames.push(msg)});
   return {join:()=>link.command({type:'join',name:id,room}),command:link.command,leave:link.leave,frames};
 }
 const guests=Array.from({length:15},(_,i)=>guest('g'+i));
 for(const person of guests)assert.equal(person.join(),true);
 const extra=guest('overflow'),host=guest('authorized',true);
 assert.equal(extra.join(),false);assert.equal(extra.frames.at(-1).code,'host_seat_reserved');
 assert.equal(host.join(),true);assert.equal(host.command({type:'hostcreate'}),true);
 assert.equal(event.snapshot().peers.length,16);
 assert.equal(extra.join(),false);assert.equal(extra.frames.at(-1).code,'room_full');
 host.leave();
 assert.equal(extra.join(),false);assert.equal(extra.frames.at(-1).code,'host_seat_reserved');
 // A client cannot designate itself as host by adding fields to join.
 const fake=event.connect({id:'fake',send:()=>{}});
 assert.equal(fake.command({type:'join',room,name:'fake',mayHost:true}),false);
 const returnHost=guest('authorized',true);
 assert.equal(returnHost.join(),true);assert.equal(returnHost.command({type:'hostcreate'}),true);
 assert.equal(guest('g3').join(),false);
 guests[3].leave();assert.equal(extra.join(),true);
 assert.equal(new Set(event.snapshot().peers.map(p=>p.id)).size,16);
 for(const person of [...guests,extra,returnHost])person.leave();
});

test('ordinary fixed practice still admits four guests without reserving a host place',()=>{
 const practice=createFixedPracticeRoom();
 const people=Array.from({length:5},(_,i)=>practice.connect({id:'p'+i,send:()=>{}}));
 assert.deepEqual(people.map((p,i)=>p.command({type:'join',room,name:'p'+i})),[true,true,true,true,false]);
 for(const p of people)p.leave();
});
