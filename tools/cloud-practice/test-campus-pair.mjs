import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {startPreview} from './preview.mjs';

test('two campus participants exchange model positions only after joining',async()=>{
  const server=await startPreview({port:0});
  try{
    const a=randomUUID(),b=randomUUID(),third=randomUUID();
    const send=(action,person,invitation='',origin=server.url)=>fetch(server.url+'/monastery/earth/campus-pair',{method:'POST',
      headers:{origin,'x-campus-action':action,'x-campus-member':person,'x-campus-invite':invitation,
        'x-campus-x':'2.1','x-campus-z':'4.7','x-campus-stop':'path'}});
    const start=await send('create',a);assert.equal(start.status,200);
    const {invite,partner}=await start.json();assert.equal(partner,null);
    assert.equal((await send('pose',third,invite)).status,403);
    assert.equal((await send('join',b,invite,'https://example.invalid')).status,403);
    const joined=await send('join',b,invite);assert.equal(joined.status,200);
    assert.deepEqual((await joined.json()).partner,{x:2.1,z:4.7,stop:'path'});
    assert.equal((await send('join',third,invite)).status,409);
    await send('leave',b,invite);
    assert.equal((await (await send('pose',a,invite)).json()).partner,null);
    await send('leave',a,invite);
    assert.equal((await send('join',third,invite)).status,410);
  }finally{await server.close();}
});

test('meetings are site and recipient scoped and reset when someone leaves', async () => {
  const preview=await startPreview({port:0});
  try {
    const a=randomUUID(), b=randomUUID(), c=randomUUID();
    const send=(action,member,invite='',extra={})=>fetch(preview.url+'/monastery/earth/campus-pair',{
      method:'POST',headers:{origin:preview.url,'x-campus-action':action,'x-campus-member':member,
        'x-campus-invite':invite,'x-campus-site':'DG-23','x-campus-meeting':'direct-v1','x-campus-x':'0','x-campus-z':'-194',
        'x-campus-stop':'visit-1',...extra}});
    const {invite}=await (await send('create',a)).json();
    assert.equal((await send('join',b,invite,{'x-campus-site':'DG-28'})).status,410);
    const old=await (await send('join',b,invite,{'x-campus-meeting':'position-only'})).json();
    assert.equal(Object.hasOwn(old,'events'),false);
    assert.equal((await (await send('pose',a,invite)).json()).partnerRef,null);
    await send('leave',b,invite);
    await send('join',b,invite);
    const {partnerRef}=await (await send('pose',a,invite)).json();
    const message={'x-campus-target':partnerRef,'x-campus-kind':'chat','x-campus-text':encodeURIComponent('同伴你好')};
    assert.equal((await send('message',c,invite,message)).status,403);
    assert.equal((await send('message',b,invite,message)).status,403);
    assert.equal((await send('message',a,invite,{...message,'x-campus-text':'x'.repeat(121)})).status,400);
    assert.equal((await send('message',a,invite,message)).status,200);
    assert.equal((await send('message',a,invite,message)).status,429);
    const {events}=await (await send('pose',b,invite)).json();
    assert.deepEqual(events.map(event=>event.text),['同伴你好']);
    assert.ok(![a,b].includes(events[0].from));
    await send('leave',b,invite);
    assert.deepEqual((await (await send('join',c,invite)).json()).events,[]);
    assert.equal((await send('message',a,invite,message)).status,403);
  } finally { await preview.close(); }
});

test('a named meeting stays at its creation stop even when its host walks away',async()=>{
 const preview=await startPreview({port:0});
 try{
  const host=randomUUID(),guest=randomUUID();
  const send=(action,member,invite,stop,extra={})=>fetch(preview.url+'/monastery/earth/campus-pair',{method:'POST',headers:{
    origin:preview.url,'x-campus-action':action,'x-campus-member':member,'x-campus-invite':invite,
    'x-campus-x':'6.2','x-campus-z':'2.1','x-campus-stop':stop,...extra}});
  const created=await (await send('create',host,'','m9-court')).json();
  assert.equal(created.meetAt,'m9-court');
  const moved=await (await send('pose',host,created.invite,'path')).json();
  assert.equal(moved.meetAt,'m9-court');
  assert.equal((await send('join',guest,created.invite,'gallery',{'x-campus-meet-at':'gallery'})).status,422);
  const joined=await (await send('join',guest,created.invite,'m9-court',{'x-campus-meet-at':'m9-court'})).json();
  assert.equal(joined.meetAt,'m9-court');assert.equal(joined.partner.stop,'path');
 }finally{await preview.close();}
});
