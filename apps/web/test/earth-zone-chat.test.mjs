import assert from 'node:assert/strict';
import test from 'node:test';
import {createFixedPracticeRoom,fixedPracticeRoom as name} from '../src/earth/fixed-practice-room.mjs';
test('zone admission, audience, moderation, expiry and returning identities',()=>{
 let time=10000;const room=createFixedPracticeRoom({now:()=>time});
 function member(id,mayHost=false){
   const seen=[],peer=room.connect({id,mayHost,send:m=>seen.push(m)});
   const send=(type,fields={})=>peer.command({type,...fields});
   return {seen,send,join:()=>send('join',{room:name}),zone:zone=>send('zone_select',{zone}),leave:peer.leave,
     view:()=>seen.filter(x=>x.type==='zone_view').at(-1)};
 }
 const a=member('a'),b=member('b'),c=member('c'),h=member('host',true);
 for(const p of [a,b,c,h])p.join();
 h.send('hostcreate');a.zone('court');b.zone('court');c.zone('tea');h.zone('tea');
 const write=text=>a.send('zone_write',{zone:'court',text});
 assert.equal(write('first'),true);const id=b.view().messages[0].id;
 assert.deepEqual(c.view().messages,[]);assert.deepEqual(h.view().messages,[]);
 assert.equal(c.send('zone_report',{message:id}),false);assert.equal(write('fast'),false);
 assert.equal(b.send('zone_report',{message:id}),true);assert.equal(h.view().reports.length,1);
 assert.equal(c.send('zone_resolve',{report:id,action:'remove'}),false);
 assert.equal(b.send('zone_block',{message:id}),true);assert.deepEqual(b.view().messages,[]);
 assert.equal(h.send('zone_resolve',{report:id,action:'mute'}),true);assert.deepEqual(h.view().reports,[]);
 a.leave();const again=member('a');again.join();again.zone('court');assert.equal(again.view().muted,true);
 time+=600001;again.zone('court');assert.equal(again.view().muted,false);assert.deepEqual(again.view().messages,[]);
 again.send('zone_write',{zone:'court',text:'second'});const next=b.view().messages[0].id;
 b.send('zone_report',{message:next});h.send('zone_resolve',{report:next,action:'remove'});
 assert.ok(again.seen.some(x=>x.type==='zone_removed'));assert.equal(again.join(),false);
 time+=600001;assert.equal(again.join(),true);again.zone('court');
 again.send('zone_write',{zone:'court',text:'last'});b.send('zone_report',{message:b.view().messages[0].id});
 time+=600001;h.zone('tea');assert.deepEqual(h.view().reports,[]);assert.deepEqual(b.view().messages,[]);
 for(const p of [again,b,c,h])p.leave();
});
