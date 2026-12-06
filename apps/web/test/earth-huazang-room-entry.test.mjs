import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {huazangRoomHref,huazangRoomPath} from '../src/earth/huazang-room-entry.mjs';

test('canonical room requires its configured host while the text guide and both returns stay available',async()=>{
 const base={fetch:()=>new Response(null,{status:404})};
 const url='https://dharmagate.us'+huazangRoomHref('en');
 const disabled=createMonasteryEntry(base,{enabled:true});
 const offline=await disabled.fetch(new Request(url));
 assert.equal(offline.status,503);
 const html=await offline.text();
 assert.match(html,/data-room-guide/);assert.match(html,/data-world-return/);assert.match(html,/data-main-return/);
 let logged=false;
 const app=createMonasteryEntry(base,{enabled:true,huazangRoom:(request,en)=>{
  logged=en&&request.headers.get('cookie')==='test-session';
  return new Response(request.method==='HEAD'?null:'live');
 }});
 const canonical=await app.fetch(new Request('https://dharmagate.us'+huazangRoomPath+'?lang=en&next=https://example.invalid'));
 assert.equal(canonical.status,302);assert.equal(canonical.headers.get('location'),huazangRoomHref('en'));
 for(const query of ['site=DG-52','point=baoguo','site=DG-01&site=DG-02','room=wrong','room=other&room=huazang-preview','event=','event=wrong','event=event-1234567890&event=event-9876543210']){
  const response=await app.fetch(new Request('https://dharmagate.us'+huazangRoomPath+'?lang=en&'+query));
  assert.equal(response.status,400);assert.match(await response.text(),/Open the event calendar/);
 }
 const event=await app.fetch(new Request(url+'&event=event-1234567890'));
 assert.equal(event.status,302);assert.equal(event.headers.get('location'),'/world/events/event-1234567890?lang=en');
 assert.equal(await (await app.fetch(new Request(url,{headers:{cookie:'test-session'}}))).text(),'live');
 assert.equal(logged,true);
 assert.equal((await app.fetch(new Request(url,{method:'POST'}))).status,404);
 assert.equal((await app.fetch(new Request(url,{headers:{rsc:'1'}}))).status,404);
 for(const status of [401,403,200]){
  const legacy=createMonasteryEntry({fetch:()=>new Response('upstream',{status})},{enabled:true,huazangRoom:()=>assert.fail()});
  assert.equal((await legacy.fetch(new Request(url))).status,status);
 }
});
