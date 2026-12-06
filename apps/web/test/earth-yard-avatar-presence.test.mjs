import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import test from 'node:test';
import {installBuilderRoom,signedRoomAlternatives,yardInvitationUrl} from '../src/earth/builder-room-client.mjs';

async function enterRoom(t,joinResult={id:'owner'},options={}){
  function element(){
    const item=new EventTarget();
    item.children=[];
    item.append=(...children)=>item.children.push(...children);
    item.replaceChildren=(...children)=>{item.children=children;item.textContent=children.map(child=>
      typeof child==='string'?child:child.textContent).join('');};
    item.setAttribute=()=>{};
    item.focus=()=>{item.focused=true;};
    return item;
  }
  const nodes=new Map();
  const node=id=>{
    if(!nodes.has(id)){
      nodes.set(id,element());
    }
    return nodes.get(id);
  };
  const window=new EventTarget();
  let socket;
  class RoomSocket extends EventTarget {
    static OPEN=1;
    constructor(){super();socket=this;this.readyState=0;}
    open(){this.readyState=1;this.dispatchEvent(new Event('open'));}
    messages=[];
    send(message){this.messages.push(JSON.parse(message));}
    close(){this.readyState=3;}
    receive(message){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(message)}));}
  }
  const requests=[];
  const responses=new Map([
    ['/api/earth/yard/redeem',{room:'fixed',revision:3,layout:{}}],
    ['/api/earth/yard/rooms/fixed/join',joinResult],
  ]);
  for(const [name,value] of Object.entries({
    window,document:{getElementById:node,createElement:element},location:new URL(options.address??'https://example.test/yard'),
    WebSocket:RoomSocket,fetch:async (path,init)=>{
      requests.push(path);
      if(options.fetch)return options.fetch(path,init);
      assert.ok(responses.has(path),path);
      return Response.json(responses.get(path));
    },
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>original?Object.defineProperty(globalThis,name,original):delete globalThis[name]);
  }
  const avatars=new Map();
  const scene={
    updateAvatar:(id,pose)=>avatars.set(id,pose),removeAvatar:id=>avatars.delete(id),
    onAvatarAction:options.onAvatarAction,onPoseChange:options.onPoseChange,setSeated(){},pose:options.pose??(()=>({x:0,z:0,yaw:0})),
  };
  installBuilderRoom({resolveRoomAlternatives:signedRoomAlternatives,site:options.site,siteName:options.siteName,siteEnglish:options.siteEnglish,fragment:new URLSearchParams(options.fragment??{invite:'fixed'}),plot:()=>[20,20],
    serialize:()=>'',restore:()=>true,scene,enterWalk(){}});
  await setImmediate();
  assert.equal(socket,undefined);
  t.after(()=>window.dispatchEvent(new Event('pagehide')));
  if(options.inspectOnly)return {node,requests,window,get socket(){return socket;}};
  assert.deepEqual(requests,['/api/earth/yard/redeem']);
  node('yard-name').value='本地访客';
  node('yard-join').dispatchEvent(new Event('click'));
  await setImmediate();
  socket.open();
  return {node,socket,avatars,window};
}
const person=(id,name)=>({id,name,pose:{u:0,v:0,heading:20}});
test('fixed room updates remove visitors missing from a snapshot or without a current position',async t=>{
  const {node,socket,avatars}=await enterRoom(t);
  const a=person('aa','甲'),b=person('bb','乙');
  socket.receive({type:'snapshot',people:[a,b]});
  assert.deepEqual([...avatars.keys()],['aa','bb']);
  socket.receive({type:'snapshot',people:[b]});
  assert.deepEqual([...avatars.keys()],['bb']);
  assert.equal(node('yard-people').textContent,'在线 1 人 · 乙');
  socket.receive({type:'state',person:{...b,poseReady:false}});
  assert.equal(avatars.size,0);
  socket.receive({type:'state',person:b});
  assert.deepEqual([...avatars.keys()],['bb']);
  node('yard-leave').dispatchEvent(new Event('click'));
  assert.equal(avatars.size,0);
});

test('avatar and roster action entries share the confirmed room capability and exclude self',async t=>{
  for(const [room,capability,enabled] of [[undefined,'yard-recipient-v1',false],['fixed','unknown',false],['fixed','yard-recipient-v1',true]]){
    await t.test(room+' '+capability,async t=>{
      let handler;
      const {node,socket}=await enterRoom(t,{id:'owner',room,capabilities:{privateSocial:capability}},
        {onAvatarAction:fn=>{handler=fn;}});
      socket.receive({type:'snapshot',people:[person('owner','我'),person('guest','访客')]});
      assert.equal(node('yard-private').hidden,!enabled);
      assert.equal(typeof handler==='function',enabled);
      const actors=node('yard-people').children.filter(item=>typeof item==='object'&&item.type==='button');
      assert.deepEqual(actors.map(item=>item.textContent),enabled?['访客']:[]);
      node('yard-leave').dispatchEvent(new Event('click'));
      assert.equal(handler,null);
    });
  }
});

test('directed greetings require a confirmed yard-recipient room and its separate greeting capability',async t=>{
  for(const [room,social,greet,enabled] of [
    [undefined,'yard-recipient-v1','yard-directed-wave-v1',false],
    ['fixed',undefined,'yard-directed-wave-v1',false],
    ['fixed','yard-recipient-v1',undefined,false],
    ['fixed','yard-recipient-v1','yard-directed-wave-v1',true],
  ])await t.test([room,social,greet].join('/'),async t=>{
    const {node,socket}=await enterRoom(t,{id:'owner',room,capabilities:{privateSocial:social,directedGreeting:greet}});
    socket.receive({type:'snapshot',people:[person('owner','我'),person('guest','访客')]});
    const recipient=node('yard-recipient'),button=node('yard-greet');
    recipient.value='guest';recipient.dispatchEvent(new Event('change'));
    assert.equal(button.hidden,!enabled);
    assert.equal(button.disabled,!enabled);
    node('yard-leave').dispatchEvent(new Event('click'));
    assert.equal(button.hidden,true);
    assert.equal(node('yard-greet-retry').hidden,true);
    assert.equal(node('yard-greeting-status').textContent,'');
  });
});

test('both yard protocols require a matching authenticated join confirmation',async t=>{
  for(const join of [
    {id:'owner'},
    {id:'owner',capabilities:{voice:'globe-webrtc-v1',appearance:'globe-preset-v1'}},
    {id:'owner',room:'fixed',capabilities:{voice:true,appearance:true}},
  ])await t.test(JSON.stringify(join),async t=>{
    const {node,socket}=await enterRoom(t,join);
    assert.equal(node('yard-voice').hidden,true);
    assert.equal(node('yard-avatar-choice').hidden,true);
    socket.receive({type:'signal',room:'fixed',from:'other',kind:'offer',data:'{}'});
    assert.equal(node('yard-voice').children.length,0);
  });
});

test('confirmed invitation uses the current socket and roster for appearance, voice, sitting and exit',async t=>{
  const {node,socket,window,avatars}=await enterRoom(t,{id:'owner',room:'fixed',
    capabilities:{voice:'globe-webrtc-v1',appearance:'globe-preset-v1'}});
  const tracks=[],peers=[];
  const originals=['navigator','RTCPeerConnection'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{
    getUserMedia:async()=>{const track={enabled:true,stop(){this.stopped=true;}};tracks.push(track);
      return {getTracks:()=>[track],getAudioTracks:()=>[track]};
    },
  }}});
  class Peer {
    constructor(){peers.push(this);}
    addTransceiver(){}
    addTrack(){}
    close(){this.closed=true;}
    getReceivers(){return [];}
    async setRemoteDescription(value){this.remoteDescription=value;}
    async setLocalDescription(){this.localDescription={type:'answer',sdp:'fixture'};}
    signalingState='stable';
  }
  Object.defineProperty(globalThis,'RTCPeerConnection',{configurable:true,value:Peer});
  t.after(()=>{for(const [key,original] of originals)original?Object.defineProperty(globalThis,key,original):delete globalThis[key];});
  const friend={...person('friend','朋友'),preset:'plum'};
  const self={...person('owner','主人'),seated:false};
  socket.receive({type:'snapshot',people:[self,friend]});
  assert.equal(avatars.get('friend').preset,'plum');
  const select=node('yard-avatar-preset');
  assert.equal(select.value,'sage');
  socket.receive({type:'state',person:{...friend,preset:'unknown'}});
  assert.equal(avatars.get('friend').preset,'sage');
  socket.receive({type:'state',person:friend});
  select.value='gold';
  select.dispatchEvent(new Event('change'));
  assert.deepEqual(socket.messages.at(-1),{type:'appearance',preset:'gold'});
  const [listen,mic,toggle]=node('yard-voice').children;
  const signal=(room,from,sdp)=>({type:'signal',room,from,to:'owner',kind:'offer',data:JSON.stringify({type:'offer',sdp})});
  socket.receive(signal('fixed','friend','early-member-offer'));
  assert.equal(peers.length,0);
  listen.onclick();
  assert.equal(tracks.length,0);
  assert.equal(peers.length,1);
  socket.receive(signal('other','friend','wrong-room-offer'));
  socket.receive(signal('fixed','outsider','unlisted-member-offer'));
  await setImmediate();
  assert.deepEqual(peers[0].remoteDescription,{type:'offer',sdp:'early-member-offer'});
  socket.receive(signal('fixed','friend','current-member-offer'));
  await setImmediate();
  assert.equal(peers[0].remoteDescription.sdp,'current-member-offer');
  assert.equal(socket.messages.at(-1).kind,'answer');
  await mic.onclick();
  assert.equal(tracks[0].enabled,false);
  toggle.onclick();
  assert.equal(tracks[0].enabled,true);
  socket.receive({type:'state',person:{...self,seated:true}});
  assert.equal(tracks[0].enabled,false);
  socket.receive({type:'state',person:self});
  assert.equal(tracks[0].enabled,false);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(tracks[0].stopped,true);
  assert.ok(peers.every(peer=>peer.closed));
  assert.equal(node('yard-voice').children.length,0);
  const before=socket.messages.length;
  socket.receive(signal('fixed','friend','departed-member-offer'));
  assert.equal(socket.messages.length,before);
});

test('fixed courtyard invitations preserve only the site, language and issued token; membership requires an action',async t=>{
  const address=yardInvitationUrl('https://example.test/yard?site=wrong&room=other&lang=en&q=private#stale','DG-23','server-token');
  assert.equal(address.href,'https://example.test/yard?site=DG-23&lang=en#invite=server-token');
  assert.equal(yardInvitationUrl('https://example.test/yard?lang=en&lang=zh',null,'token').search,'?lang=zh');
  const {node,requests}=await enterRoom(t,undefined,{address:address.href,fragment:address.hash.slice(1),inspectOnly:true});
  assert.deepEqual(requests,['/api/earth/yard/redeem']);
  assert.match(node('yard-status').textContent,/room fixed, revision 3/);
  assert.equal(node('yard-join').textContent,'Join the courtyard');
});

test('duplicate courtyard invitation tokens send no redemption or membership request',async t=>{
  const {node,requests}=await enterRoom(t,undefined,{fragment:'invite=a&invite=b',inspectOnly:true});
  assert.deepEqual(requests,[]);
  assert.equal(node('yard-entry').hidden,true);
});

const redeemed={room:'fixed',revision:3,layout:{}};
const redeemPath='/api/earth/yard/redeem',joinPath='/api/earth/yard/rooms/fixed/join';
const click=(view,id)=>view.node(id).dispatchEvent(new Event('click'));

test('two signed-out guests retain their own nickname and consciously join the same redeemed invitation',async t=>{
  for(const name of ['小林','小徐'])await t.test(name,async t=>{
    let signedIn=false,joinedName;
    const view=await enterRoom(t,undefined,{inspectOnly:true,site:'DG-23',siteName:'法鼓山',fetch:async(path,init)=>{
      if(!signedIn)return new Response('signed out',{status:401});
      if(path===redeemPath){
        assert.deepEqual(JSON.parse(init.body),{token:'fixed'});
        return Response.json(redeemed);
      }
      assert.equal(path,joinPath);
      joinedName=JSON.parse(init.body).name;
      return Response.json({id:name});
    }});
    assert.equal(view.node('yard-login').hidden,false);
    assert.equal(view.node('yard-nickname-field').hidden,false);
    assert.equal(view.node('yard-entry').hidden,true);
    assert.match(view.node('yard-invitation-context').textContent,/法鼓山/);
    view.node('yard-name').value=name;
    signedIn=true;
    view.window.dispatchEvent(new Event('focus'));
    await setImmediate();
    assert.deepEqual(view.requests,[redeemPath,redeemPath]);
    assert.equal(view.node('yard-name').value,name);
    assert.match(view.node('yard-invitation-context').textContent,/法鼓山.*fixed/);
    click(view,'yard-join');click(view,'yard-join');
    await setImmediate();
    assert.equal(joinedName,name);
    assert.deepEqual(view.requests,[redeemPath,redeemPath,joinPath]);
    assert.equal(view.node('yard-connect-cancel').hidden,false);
    view.socket.open();
    assert.equal(view.node('yard-connect-cancel').hidden,true);
    assert.equal(view.node('yard-room').hidden,false);
    click(view,'yard-leave');
    assert.equal(view.node('yard-entry').hidden,false);
    assert.equal(view.node('yard-join').disabled,false);
  });
});

test('join timeout, service error and expired session each expose their own recovery action',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let attempt=0;
  const view=await enterRoom(t,undefined,{inspectOnly:true,fetch:async(path,init)=>{
    if(path===redeemPath)return Response.json(redeemed);
    assert.equal(path,joinPath);
    switch(++attempt){
      case 1:return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)));
      case 2:return new Response('service unavailable',{status:503});
      case 3:return new Response('session expired',{status:401});
      default:return Response.json({id:'guest'});
    }
  }});
  view.node('yard-name').value='访客';
  click(view,'yard-join');
  t.mock.timers.tick(15000);
  await setImmediate();
  assert.match(view.node('yard-status').textContent,/超时/);
  assert.match(view.node('yard-join').textContent,/重试/);
  click(view,'yard-join');await setImmediate();
  assert.match(view.node('yard-status').textContent,/暂时无法连接/);
  assert.equal(view.node('yard-join').disabled,false);
  click(view,'yard-join');await setImmediate();
  assert.equal(view.node('yard-login').hidden,false);
  assert.equal(view.node('yard-entry').hidden,true);
  assert.equal(view.node('yard-name').value,'访客');
  view.window.dispatchEvent(new Event('focus'));await setImmediate();
  assert.equal(attempt,3);
  click(view,'yard-join');await setImmediate();
  assert.equal(attempt,4);
  t.mock.timers.tick(15000);
  assert.equal(view.socket.readyState,3);
  assert.match(view.node('yard-status').textContent,/超时/);
});

test('service outage while loading an invitation can be retried without logging in or auto-joining',async t=>{
  let attempts=0;
  const view=await enterRoom(t,undefined,{inspectOnly:true,fetch:async()=>++attempts===1?
    new Response('service unavailable',{status:503}):Response.json(redeemed)});
  assert.equal(view.node('yard-login').hidden,true);
  assert.equal(view.node('yard-invite-retry').hidden,false);
  click(view,'yard-invite-retry');await setImmediate();
  assert.deepEqual(view.requests,[redeemPath,redeemPath]);
  assert.equal(view.node('yard-entry').hidden,false);
});

test('late room timers, messages and renewal failure cannot affect a rejoined guest',async t=>{
  const timers=[];
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{timers.push({fn,ms});return timers.length;});
  t.mock.method(globalThis,'clearInterval',()=>{});
  let rejectRenewal,x=0;
  const view=await enterRoom(t,undefined,{inspectOnly:true,pose:()=>({x:++x,z:0,yaw:0}),fetch:async(path)=>{
    if(path===redeemPath)return Response.json(redeemed);
    if(path===joinPath)return Response.json({id:'guest'});
    return new Promise((_,reject)=>{rejectRenewal=reject;});
  }});
  view.node('yard-name').value='访客';
  click(view,'yard-join');await setImmediate();
  const old=view.socket;old.open();
  const oldTimers=timers.slice(),renewal=oldTimers.find(timer=>timer.ms===22000).fn();
  view.node('yard-text').value='待发草稿';
  old.dispatchEvent(new Event('error'));
  assert.equal(view.node('yard-join').focused,true);
  click(view,'yard-join');await setImmediate();view.socket.open();
  assert.equal(view.node('yard-text').value,'待发草稿');
  assert.equal(view.node('yard-text').focused,true);
  view.socket.receive({type:'snapshot',people:[person('friend','新访客')]});
  const before=view.socket.messages.length;
  old.receive({type:'snapshot',people:[person('stale','旧访客')]});
  old.receive({type:'earth_circle',count:99,endsAt:0,now:0});
  old.dispatchEvent(new Event('close'));
  const poses=x;view.node('yard-circle').textContent='新连接的状态';
  for(const timer of oldTimers)await timer.fn();
  assert.equal(x,poses);
  assert.equal(view.node('yard-circle').textContent,'新连接的状态');
  rejectRenewal(new Error('old lease ended'));await renewal;
  assert.equal(view.socket.messages.length,before);
  assert.match(view.node('yard-people').textContent,/新访客/);
  assert.doesNotMatch(view.node('yard-circle').textContent,/99/);
  assert.equal(view.node('yard-room').hidden,false);
  click(view,'yard-leave');
  assert.equal(view.node('yard-text').value,'');
});

test('a conflicting join only exposes signed alternatives for an explicit capacity response in this site and room',async t=>{
  const full={error:'YARD_ROOM_FULL',room:'fixed',site:'DG-23',capabilities:{alternatives:'signed-yard-invites-v1'},
    alternatives:[{room:'alternative',token:'issued-by-room-service'}]};
  for(const [label,changes,status] of [
    ['unrelated conflict',{error:'YARD_REVISION_CONFLICT'},409],['different room',{room:'other'},409],
    ['different site',{site:'DG-01'},409],['no capability',{capabilities:{}},409],['unavailable',{},503],
  ])await t.test(label,async t=>{
    const view=await enterRoom(t,undefined,{inspectOnly:true,site:'DG-23',fetch:async path=>path===redeemPath?
      Response.json(redeemed):Response.json({...full,...changes},{status})});
    view.node('yard-name').value='访客';click(view,'yard-join');await setImmediate();
    assert.equal(view.node('yard-room-options').children.length,0);
    assert.equal(view.node('yard-room-options').hidden,true);
    assert.equal(view.node('yard-entry').hidden,false);
  });
});

test('expired membership clears the private chat draft before the next sign-in',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const view=await enterRoom(t,undefined,{inspectOnly:true,fetch:async path=>{
    if(path===redeemPath)return Response.json(redeemed);
    if(path===joinPath)return Response.json({id:'guest'});
    return new Response('expired session',{status:401});
  }});
  view.node('yard-name').value='访客';click(view,'yard-join');await setImmediate();view.socket.open();
  view.node('yard-text').value='本次身份的草稿';
  t.mock.timers.tick(22000);
  await setImmediate();
  assert.equal(view.node('yard-text').value,'');
  assert.equal(view.node('yard-login').hidden,false);
  assert.equal(view.node('yard-entry').hidden,true);
});

test('motion after idle sends its first pose immediately then coalesces the newest movement',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0,x=0,changed;
  t.mock.method(performance,'now',()=>now);
  const {socket}=await enterRoom(t,undefined,{pose:()=>({x,z:0,yaw:0}),onPoseChange:fn=>{changed=fn;}});
  const moves=()=>socket.messages.filter(value=>value.type==='move');
  const initial=moves().length;
  now=1000;x=1;changed();
  assert.equal(moves().length,initial+1);
  now=1020;x=2;changed();
  now=1030;x=3;changed();
  assert.equal(moves().length,initial+1);
  now=1135;t.mock.timers.tick(115);
  assert.equal(moves().length,initial+2);
  assert.equal(moves().at(-1).pose.u,3/20);
});

test('movement-only updates preserve a remote sitter until an authoritative standing update',async t=>{
  const {node,socket,avatars}=await enterRoom(t);
  const peer={...person('friend','访客'),seated:true};
  socket.receive({type:'snapshot',people:[peer]});
  socket.receive({type:'state',person:{id:'friend',x:1,z:2}});
  assert.equal(avatars.get('friend').seated,true);
  assert.match(node('yard-people').textContent,/访客（静坐）/);
  socket.receive({type:'state',person:{id:'friend',seated:false}});
  assert.equal(avatars.get('friend').seated,false);
  assert.doesNotMatch(node('yard-people').textContent,/静坐/);
  socket.receive({type:'state',person:{id:'owner',name:'本地',seated:true}});
  assert.equal(node('yard-circle-join').textContent,'结束静坐');
  socket.receive({type:'snapshot',people:[peer]});
  assert.equal(node('yard-circle-join').textContent,'加入静坐');
});

test('a slow seat response waits for confirmation, permits retry and cancels the timer on exit',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const view=await enterRoom(t),{node,socket}=view;
  click(view,'yard-circle-join');click(view,'yard-circle-join');
  assert.equal(socket.messages.filter(value=>value.type==='circle_join').length,1);
  socket.receive({type:'state',person:{id:'owner',seated:false}});
  assert.equal(node('yard-circle-join').disabled,true);
  t.mock.timers.tick(6000);
  assert.equal(node('yard-circle-join').disabled,false);
  assert.equal(socket.messages.at(-1).type,'circle_status');
  assert.match(node('yard-status').textContent,/尚未收到静坐确认/);
  click(view,'yard-circle-join');
  socket.receive({type:'notice',code:'EARTH_CIRCLE_FULL'});
  assert.equal(node('yard-circle-join').disabled,false);
  assert.match(node('yard-status').textContent,/静坐席已满/);
  click(view,'yard-circle-join');click(view,'yard-leave');
  const sent=socket.messages.length;
  t.mock.timers.tick(7000);
  assert.equal(socket.messages.length,sent);
  assert.match(node('yard-status').textContent,/已离开同游/);
});

test('yard chat confirms only the exact sender, room and message and keeps a newer draft',async t=>{
  const {node,socket}=await enterRoom(t,{id:'owner',room:'fixed',capabilities:{chatEcho:'yard-chat-echo-v1'}});
  const input=node('yard-text'),status=node('yard-chat-send-status');
  input.value='原草稿';node('yard-chat').dispatchEvent(new Event('submit'));
  const {requestId,text}=socket.messages.at(-1);
  assert.equal(text,'原草稿');
  input.value='新草稿';input.dispatchEvent(new Event('input'));
  const echo={type:'chat',sender:'owner',name:'甲',room:'fixed',text,requestId};
  socket.receive({...echo,room:'other'});
  socket.receive({...echo,sender:'another'});
  assert.equal(status.textContent,'正在发送…');
  socket.receive(echo);
  assert.equal(status.textContent,'消息已发送。');
  assert.equal(input.value,'新草稿');
  const count=node('yard-log').children.length;
  socket.receive(echo);
  assert.equal(node('yard-log').children.length,count);
});

test('an older room keeps the existing chat command and reports only socket submission',async t=>{
  const {node,socket}=await enterRoom(t);
  node('yard-text').value='原有房间';
  node('yard-chat').dispatchEvent(new Event('submit'));
  assert.equal(socket.messages.at(-1).text,'原有房间');
  assert.match(node('yard-chat-send-status').textContent,/不提供发送确认/);
  socket.receive({type:'chat',name:'甲',text:'原有信封'});
  assert.equal(node('yard-log').children.at(-1).textContent,'甲：原有信封');
});

test('pending free lotus is retriable only with the same participant, room and host epoch',async t=>{
  const {bindYardLotus}=await import('../src/earth/yard-lotus.mjs');
  for(const changed of ['none','identity','room','epoch','capability'])await t.test(changed,()=>{
    const control=()=>Object.assign(new EventTarget(),{focus(){}});
    const confirm=control(),retry=control(),status=control(),commands=[];
    const ctx={room:'room',self:'me',target:'peer',name:()=>'同行',allowed:()=>true,canRetry:()=>true,present:()=>true};
    const cap={protocol:'yard-lotus-receipt-v1',epoch:'a'.repeat(32)};
    const gift=bindYardLotus({confirm,retry,status,tr:zh=>zh,current:()=>ctx,send:cmd=>{commands.push(cmd);return true;}});
    gift.join(ctx.room,ctx.self,cap);
    assert.equal(gift.choose(),true);
    assert.equal(commands.length,0);
    confirm.dispatchEvent(new Event('click'));
    confirm.dispatchEvent(new Event('click'));
    assert.equal(commands.length,1);
    gift.disconnect(true);
    if(changed==='identity')ctx.self='another';
    if(changed==='room')ctx.room='another';
    if(changed==='epoch')cap.epoch='b'.repeat(32);
    gift.join(ctx.room,ctx.self,changed==='capability'?null:cap);
    assert.equal(retry.hidden,changed!=='none');
    retry.dispatchEvent(new Event('click'));
    if(changed==='none')assert.deepEqual(commands,[commands[0],commands[0]]);
    else assert.equal(commands.length,1);
    gift.disconnect(false);
  });
});

test('private reports require a confirmed capability and accept only their own room receipt',async t=>{
  for(const [confirmedRoom,capability,allowed] of [[undefined,'yard-report-v1',false],['fixed',null,false],['fixed','yard-report-v1',true]]){
    await t.test(confirmedRoom+'/'+capability,async t=>{
      const {node,socket}=await enterRoom(t,{id:'owner',room:confirmedRoom,capabilities:{
        privateSocial:'yard-recipient-v1',privateReport:capability}});
      socket.receive({type:'snapshot',people:[person('owner','我'),person('guest','同行')]});
      const recipient=node('yard-recipient'),reason=node('yard-report-reason');
      recipient.value='guest';recipient.dispatchEvent(new Event('change'));
      reason.value='spam';reason.dispatchEvent(new Event('change'));
      assert.equal(node('yard-report').hidden,!allowed);
      const button=node('yard-report-send');
      assert.equal(button.disabled,!allowed);
      button.dispatchEvent(new Event('click'));
      const report=socket.messages.find(m=>m.type==='yard_report');
      assert.equal(Boolean(report),allowed);
      if(report){
        assert.deepEqual(Object.keys(report).sort(),['reason','requestId','to','type']);
        const ack={type:'yard_report_receipt',code:'stored',room:'fixed',requestId:report.requestId};
        socket.receive({...ack,room:'other'});
        socket.receive({...ack,requestId:'c'.repeat(32)});
        assert.equal(node('yard-report-status').textContent,'正在提交举报…');
        socket.receive(ack);
        assert.equal(node('yard-report-status').textContent,'已私下提交对 同行 的举报。');
      }
      node('yard-leave').dispatchEvent(new Event('click'));
      assert.equal(node('yard-report-status').textContent,'');
    });
  }
});

test('an explicitly mismatched room confirmation requires invitation redemption before opening the socket',async t=>{
  const state=await enterRoom(t,{id:'owner',room:'different'},{inspectOnly:true});
  state.node('yard-name').value='Lotus';
  state.node('yard-join').dispatchEvent(new Event('click'));
  await setImmediate();
  assert.equal(state.socket,undefined);
  assert.equal(state.node('yard-invite-retry').hidden,false);
  state.node('yard-invite-retry').dispatchEvent(new Event('click'));
  await setImmediate();
  assert.equal(state.requests.filter(p=>p.endsWith('/redeem')).length,2);
});
