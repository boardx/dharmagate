import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom as room} from '../src/earth/fixed-practice-room.mjs';

test('mixed peers share bounded positions and deliver voice only to the addressed room member',()=>{
  const service=createFixedPracticeRoom();
  function enter(id,mayHost=false){
    const received=[];
    const link=service.connect({id,mayHost,send:msg=>received.push(msg)});
    assert.equal(link.command({type:'join',name:id,room}),true);
    return {send:link.command,received,leave:link.leave};
  }
  const a=enter('alice',true),b=enter('bob'),c=enter('cara');
  assert.equal(a.send({type:'position',x:.8,z:1.6}),true);
  for(const command of [{type:'position',x:Infinity,z:0},{type:'position',x:0,z:46},
    {type:'position',x:0,z:0,id:'bob'},{type:'position',room:'other',x:0,z:0}])assert.equal(a.send(command),false);
  assert.deepEqual(service.snapshot().peers[0].position,{x:.8,z:1.6});
  const signal={type:'signal',to:'bob',kind:'offer',data:'{"type":"offer","sdp":"development"}'};
  assert.equal(a.send(signal),true);
  assert.deepEqual(b.received.at(-1),{...signal,from:'alice',room});
  assert.equal(c.received.some(v=>v.type==='signal'),false);
  for(const command of [{...signal,room:'other'},{...signal,to:'nobody'},{...signal,from:'cara'}])assert.equal(a.send(command),false);
  assert.equal(c.send({type:'hostmute'}),false);
  assert.equal(a.send({type:'hostcreate'}),true);
  assert.equal(a.send({type:'hostmute'}),true);
  assert.equal(b.send({type:'mute',muted:false}),false);
  assert.equal(a.send(signal),false);
  b.leave();assert.equal(b.send(signal),false);
  const rejoined=enter('bob');
  const returned=service.snapshot().peers.find(p=>p.id==='bob').position;
  for(const peer of service.snapshot().peers.filter(p=>p.id!=='bob'))assert.ok(Math.hypot(returned.x-peer.position.x,returned.z-peer.position.z)>=7.5);
  assert.equal(service.snapshot().peers.find(p=>p.id==='bob').muted,true);
  rejoined.leave();a.leave();c.leave();
});

test('starting shared practice atomically mutes its first snapshot and pausing preserves that boundary',()=>{
  const service=createFixedPracticeRoom();
  const received=[];
  const host=service.connect({id:'host',mayHost:true,send:()=>{}});
  const guest=service.connect({id:'guest',send:msg=>received.push(msg)});
  host.command({type:'join',name:'主持',room});
  guest.command({type:'join',name:'同坐',room});
  host.command({type:'hostcreate'});
  function change(action){return host.command({type:'shared_timer',action,minutes:2,revision:service.snapshot().revision});}
  try{
    assert.equal(guest.command({type:'mute',muted:false}),true);
    assert.equal(received.at(-1).peers.find(p=>p.id==='guest').muted,false);
    assert.equal(change('start'),true);
    assert.equal(received.at(-1).timer.phase,'running');
    assert.ok(received.at(-1).peers.every(p=>p.muted));
    assert.equal(change('pause'),true);
    assert.equal(guest.command({type:'mute',muted:false}),false);
    assert.equal(received.at(-1).code,'meditation_muted');
    assert.equal(change('finish'),true);
    assert.ok(service.snapshot().peers.every(p=>p.muted));
    assert.equal(guest.command({type:'mute',muted:false}),true);
  }finally{host.leave();guest.leave();}
});
