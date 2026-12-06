import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom as room} from '../src/earth/fixed-practice-room.mjs';

test('a ten-minute block ends pairing, both message directions and direct voice across reconnect',()=>{
 let now=1;
 const service=createFixedPracticeRoom({now:()=>now});
 const enter=id=>{
  const frames=[];
  const connection=service.connect({id,send:m=>frames.push(m)});
  connection.command({type:'join',room,name:id});
  connection.command({type:'zone_select',zone:'court'});
  return {send:connection.command,leave:connection.leave,last:type=>frames.findLast(m=>m.type===type)};
 };
 const a=enter('a'),b=enter('b'),c=enter('c');
 let returned;
 try{
  const invite=(from,to)=>from.send({type:'walk_invite',target:to,previous:from.last('state').walkPair?.id??null,
    previousState:from.last('state').walkPair?.state??null});
  assert.equal(invite(a,'b'),true);
  const request=b.last('state').walkPair.id;
  assert.equal(b.send({type:'walk_reply',request,action:'accept'}),true);
  assert.equal(b.send({type:'walk_zone',request,zone:'hall'}),true);
  assert.equal(a.last('state').walkPair.otherZone,'hall');
  assert.equal(a.send({type:'zone_write',zone:'court',text:'first'}),true);
  assert.equal(b.send({type:'zone_block',message:b.last('zone_view').messages[0].id}),true);
  for(const [client,other] of [[a,'b'],[b,'a']]){
   assert.equal(client.last('state').walkPair.state,'ended');
   assert.equal(client.last('state').walkPair.otherZone,null);
   assert.equal(client.last('state').peers.find(p=>p.id===other).canInteract,false);
   assert.equal(invite(client,other),false);
   assert.equal(client.send({type:'signal',to:other,kind:'offer',data:'{"type":"offer","sdp":"test"}'}),false);
   assert.equal(client.send({type:'walk_zone',request,zone:'tea'}),false);
  }
  assert.equal(c.last('state').peers.some(p=>p.canInteract===false),false);
  now+=4000;
  for(const [src,msg] of [[a,'from A'],[b,'from B']])src.send({type:'zone_write',zone:'court',text:msg});
  assert.deepEqual(a.last('zone_view').messages.map(m=>m.text),['first','from A']);
  assert.deepEqual(b.last('zone_view').messages.map(m=>m.text),['from B']);
  assert.equal(c.last('zone_view').messages.length,3);
  b.leave();returned=enter('b');
  assert.equal(invite(returned,'a'),false);
  now+=600001;
  assert.equal(invite(returned,'a'),true);
  assert.equal(a.last('state').walkPair.state,'pending');
 }finally{a.leave();b.leave();returned?.leave();c.leave();}
});
