import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {createHostedEvents} from '../src/operations-workbench/hosted-events.mjs';
import {createD1OperationsStore,createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {m9PilotProgram} from '../src/operations-workbench/event-programs.mjs';
import {createM9EventRooms} from '../src/earth/m9-event-room.mjs';
import {OperationsFault} from '../src/operations-workbench/model.mjs';

test('M9 reserves the requested guest seats, closes after 30 minutes and stays off the public calendar',async()=>{
  const origin='https://event.test';
  const start=Date.UTC(2027,0,1,10);
  let now=start-60000;
  const store=createMemoryOperationsStore();
  const principal=async(request)=>{
    const subject=request.headers.get('x-test-subject');
    if(!subject)throw new OperationsFault(401,'AUTH_REQUIRED');
    return {subject,scope:['host','other-host'].includes(subject)?'all':'own',sessionRevision:1};
  };
  const events=createHostedEvents({store,principal,clock:()=>now,origin,headers:{'cache-control':'private, no-store'},
    m9PilotEnabled:true,digest:async value=>createHash('sha256').update(JSON.stringify(value)).digest('hex'),sameActor:(a,b)=>a.subject===b.subject});
  const request=(path,subject,fields)=>events.handle(new Request(origin+path,{
    method:fields?'POST':'GET',
    headers:{origin,'sec-fetch-site':'same-origin',...(subject?{'x-test-subject':subject}:{})},
    body:fields?new URLSearchParams(fields):undefined
  }));
  async function formFields(path,subject,op){
    const page=await (await request(path,subject)).text();
    const form=[...page.matchAll(/<form method="post">(.*?)<\/form>/gs)].find(match=>match[1].includes('name="op" value="'+op+'"'));
    assert.ok(form,'Missing form for '+op);
    const input=Object.fromEntries([...form[1].matchAll(/<input type="hidden" name="(\w+)" value="(.*?)">/g)].map(match=>match.slice(1)));
    return input;
  }
  async function submit(path,subject,op,fields={}){
    return request(path,subject,{...await formFields(path,subject,op),...fields});
  }
  const admin='/admin/events?lang=en';
  const fields={zh:'M9',en:'M9 pilot',start:'2027-01-01T10:00',timeZone:'UTC',program:m9PilotProgram};
  assert.equal((await submit(admin,'host','create',{...fields,guestLimit:'9'})).status,400);
  const created=await submit(admin,'host','create',{...fields,guestLimit:'4'});
  assert.equal(created.status,303,await created.text());
  const id='event-'+start/1000;
  const detail='/world/events/'+id+'?lang=en';
  const archive=detail+'&view=archive';
  assert.doesNotMatch(await (await request('/world/events?lang=en')).text(),/M9 pilot/);
  assert.match(await (await request(admin,'host')).text(),/M9 pilot/);
  const hostDetail=admin+'&id='+id;
  assert.equal((await request(hostDetail,'other-host')).status,404);
  const hostInvite=await formFields(hostDetail,'host','invite');
  assert.equal((await request(hostDetail,'other-host',{...hostInvite,guestSubject:'guest1'})).status,404);
  const uninvited=await (await request(detail,'guest1')).text();
  assert.match(uninvited,/needs an invitation/);
  assert.doesNotMatch(uninvited,/Reserve a seat/);
  for(let i=1;i<=5;i++){
    assert.equal((await submit(hostDetail,'host','invite',{guestSubject:'guest'+i})).status,303);
  }
  for(let i=1;i<=4;i++)assert.equal((await submit(detail,'guest'+i,'reserve')).status,303);
  const full=await (await request(detail,'guest5')).text();
  assert.match(full,/host seat reserved/);
  assert.match(full,/Event full/);
  assert.equal((await submit(hostDetail,'host','revoke')).status,303);
  assert.deepEqual((await store.get(id)).guests,['guest2','guest3','guest4']);
  assert.equal((await submit(detail,'guest5','reserve')).status,303);
  assert.equal((await submit(hostDetail,'host','invite',{guestSubject:'guest1'})).status,303);
  assert.equal((await submit(hostDetail,'host','revoke',{guestSubject:'guest2'})).status,303);
  const stale=await formFields(detail,'guest1','reserve');
  assert.equal((await submit(hostDetail,'host','revoke',{guestSubject:'guest1'})).status,303);
  assert.equal((await request(detail,'guest1',stale)).status,403);
  assert.doesNotMatch(await (await request(detail,'guest1')).text(),/guest[345]/);
  now=start;
  assert.equal((await submit(admin+'&id='+id,'host','start')).status,303);
  assert.equal((await request(archive,'guest4')).status,404);
  assert.doesNotMatch(await (await request(hostDetail,'host')).text(),/Publish reply/);
  assert.doesNotMatch(await (await request(detail,'guest1')).text(),/Enter the shared room/);
  await assert.rejects(events.admission(new Request(origin+detail,{
    headers:{origin,'x-test-subject':'guest3'}
  }),id),{status:403});
  const joinRequest=subject=>new Request(origin+detail,{headers:{origin,'x-test-subject':subject}});
  const guestGrant=await events.m9Admission(joinRequest('guest3'),id);
  assert.equal(guestGrant.capacity,5);
  assert.equal(guestGrant.mayHost,false);
  assert.equal((await events.m9Admission(joinRequest('host'),id)).mayHost,true);
  await assert.rejects(events.m9Admission(joinRequest('guest1'),id),{status:403});
  const rooms=createM9EventRooms({
    admission:events.m9Admission,clock:()=>now,
    cardsForEvent:roomId=>roomId===id?['m9-map']:[]
  });
  const connections=[];
  async function open(subject){
    const frames=[];
    let disconnects=0;
    const link=await rooms.connect({id,request:joinRequest(subject),
      send:frame=>frames.push(frame),disconnect(){disconnects++;}});
    connections.push(link);
    return {
      frames,leave:link.leave,
      send:(type,fields={})=>link.command({event:id,type,...fields}),
      state:()=>frames.findLast(frame=>frame.type==='m9-state'),
      disconnects:()=>disconnects,
    };
  }
  try{
    const host=await open('host'),guest=await open('guest3');
    await assert.rejects(open('guest3'),/EVENT_SEAT_IN_USE/);
    assert.equal(await host.send('m9-join',{name:'Host',mode:'3d'}),true);
    assert.equal(await guest.send('m9-wave'),false);
    guest.frames.length=0;
    assert.equal(await host.send('m9-card',{card:'m9-map'}),true);
    assert.deepEqual(guest.frames,[]);
    assert.equal(await guest.send('m9-join',{name:'Visitor',mode:'light'}),true);
    assert.deepEqual(guest.state().roster.map(peer=>peer.mode),['3d','light']);
    assert.deepEqual(host.state().availableCards,['m9-map']);
    assert.equal(Object.hasOwn(guest.state(),'availableCards'),false);
    assert.equal(guest.state().card,'m9-map');
    assert.equal(guest.state().stop,'m9-court');
    assert.equal(await guest.send('m9-wave'),true);
    assert.deepEqual(host.frames.at(-1),{type:'m9-wave',event:id,name:'Visitor',self:false});
    assert.equal(await guest.send('m9-wave'),false);
    assert.equal(guest.frames.at(-1).code,'wave_rate');
    assert.deepEqual(host.state().messages,[]);
    assert.equal(await guest.send('m9-card',{card:null}),false);
    assert.equal(await host.send('m9-card',{card:'unapproved'}),false);
    assert.equal(await guest.send('m9-text',{event:'some-other-event',key:'retry',text:'wrong'}),false);
    const hostId=host.state().self;
    assert.equal(await guest.send('m9-block',{target:hostId,blocked:true}),true);
    assert.equal(guest.state().roster.find(peer=>peer.id===hostId).blocked,true);
    assert.equal(await host.send('m9-text',{key:'blocked',text:'Visible only to host'}),true);
    assert.deepEqual(guest.state().messages,[]);
    await host.send('m9-wave');
    assert.equal(guest.frames.some(frame=>frame.type==='m9-wave'&&!frame.self),false);
    assert.equal(await guest.send('m9-block',{target:hostId,blocked:false}),true);
    assert.equal(guest.state().messages.length,1);
    const message={key:'retry',text:'Question about the courtyard'};
    assert.equal(await guest.send('m9-text',message),true);
    const witness=await open('guest4');
    assert.equal(await witness.send('m9-join',{name:'Witness',mode:'light'}),true);
    const reportedMessage=witness.state().messages.find(row=>row.text===message.text);
    assert.equal(await witness.send('m9-report',{message:reportedMessage.id}),true);
    const reportId=witness.frames.at(-1).id;
    assert.match(reportId,/^[a-f0-9-]{36}$/);
    assert.equal(await witness.send('m9-report',{message:reportedMessage.id}),true);
    assert.equal(witness.frames.at(-1).id,reportId);
    assert.deepEqual(host.state().reports,[{id:reportId,name:'Visitor',text:message.text,status:'pending',restriction:null}]);
    assert.equal(Object.hasOwn(guest.state(),'reports'),false);
    assert.equal(await witness.send('m9-moderate',{report:reportId,action:'remove'}),false);
    assert.equal(await host.send('m9-moderate',{report:reportId,action:'mute'}),true);
    assert.equal(guest.state().muted,true);
    assert.equal(await guest.send('m9-text',{key:'muted',text:'This must not be broadcast'}),false);
    assert.equal(await host.send('m9-moderate',{report:reportId,action:'restore'}),true);
    assert.equal(guest.state().muted,false);
    witness.leave();
    guest.leave();
    const returning=await open('guest3');
    assert.equal(await returning.send('m9-join',{name:'Visitor',mode:'3d'}),true);
    assert.equal(returning.state().card,'m9-map');
    assert.equal(await returning.send('m9-text',message),true);
    assert.equal(host.state().messages.length,2);
    assert.equal(await returning.send('m9-text',{...message,text:'conflict'}),false);
    assert.equal((await submit(hostDetail,'host','revoke',{guestSubject:'guest3'})).status,303);
    assert.equal(await returning.send('m9-text',{key:'revoked',text:'denied'}),false);
    assert.equal(returning.disconnects(),1);
    assert.equal(host.state().roster.length,1);
    assert.equal(host.state().messages.length,2);
    await assert.rejects(open('guest3'),{status:403});
    host.leave();
    const afterEmpty=await open('guest4');
    assert.equal(await afterEmpty.send('m9-join',{name:'Second visitor',mode:'light'}),true);
    assert.equal(afterEmpty.state().card,'m9-map');
    assert.equal(afterEmpty.state().stop,'m9-court');
    assert.equal(afterEmpty.state().roster.length,1);
    assert.deepEqual(afterEmpty.state().messages,[]);
    afterEmpty.leave();
    now=start+1800000;
    await assert.rejects(open('guest4'),{status:403});
  }finally{for(const link of connections)link.leave();}
  now=start+1800000;
  const finished=await (await request(detail,'guest1')).text();
  assert.match(finished,/Finished/);
  assert.doesNotMatch(finished,/Cancel my reservation/);
  assert.equal((await request(archive,'guest4')).status,404);
  assert.equal((await submit(hostDetail,'host','publish-m9-reply',{reply:' '})).status,400);
  assert.equal((await submit(hostDetail,'host','publish-m9-reply',{reply:'a'.repeat(351)})).status,400);
  const publish=await formFields(hostDetail,'host','publish-m9-reply');
  const reply='An answer <script>alert(1)</script>\nSecond line.';
  assert.equal((await request(hostDetail,'guest4',{...publish,reply})).status,403);
  assert.equal((await request(hostDetail,'other-host',{...publish,reply})).status,404);
  assert.equal((await request(hostDetail,'host',{...publish,reply})).status,303);
  assert.equal((await request(hostDetail,'host',{...publish,reply})).status,303);
  assert.equal((await request(hostDetail,'host',{...publish,reply:'Changed body'})).status,409);
  assert.match(await (await request(detail,'guest4')).text(),/Open the follow-up page/);
  assert.doesNotMatch(await (await request(detail,'guest3')).text(),/Open the follow-up page/);
  for(const subject of [null,'guest1','guest3','other-host'])assert.equal((await request(archive,subject)).status,404);
  const archivedReply=await request(archive,'guest4');
  assert.equal(archivedReply.headers.get('cache-control'),'private, no-store');
  const replyPage=await archivedReply.text();
  assert.equal(archivedReply.status,200);
  assert.match(replyPage,/An answer &lt;script&gt;alert\(1\)&lt;\/script&gt;<br>Second line./);
  assert.match(replyPage,/destination=m9/);
  assert.doesNotMatch(replyPage,/Question about the courtyard|Visible only to host|<script>/);
  assert.equal((await request(archive,'host')).status,200);
  assert.equal((await request(archive,'guest4',publish)).status,405);
  assert.equal((await submit(hostDetail,'host','publish-m9-reply',{reply:'Updated reply'})).status,303);
  const updated=await (await request(archive,'guest4')).text();
  assert.match(updated,/Updated reply/);
  assert.doesNotMatch(updated,/An answer/);
  assert.equal((await submit(hostDetail,'host','withdraw-m9-reply')).status,303);
  assert.doesNotMatch(await (await request(detail,'guest4')).text(),/Open the follow-up page/);
  assert.equal((await request(archive,'guest4')).status,404);

  const laterStart=start+3600000;
  const laterId='event-'+laterStart/1000;
  assert.equal((await submit(admin,'host','create',{
    ...fields,start:'2027-01-01T11:00',guestLimit:'8'
  })).status,303);
  const laterDetail='/world/events/'+laterId+'?lang=en';
  assert.match(await (await request(laterDetail,'guest1')).text(),/0\/8/);
  assert.equal((await submit(admin+'&id='+laterId,'host','cancel')).status,303);
  const cancelled=await (await request(laterDetail,'guest1')).text();
  assert.match(cancelled,/Cancelled/);
  assert.doesNotMatch(cancelled,/Reserve a seat/);
  assert.doesNotMatch(await (await request(admin+'&id='+laterId,'host')).text(),/Publish reply/);
});

test('SQLite calendar applies the same M9 visibility and expiry rules',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY, owner TEXT, status TEXT, payload TEXT)');
  const store=createD1OperationsStore({
    batch(){throw new Error('Calendar is read-only');},
    prepare(sql){
      return {bind(...params){
        return {all:()=>({results:db.prepare(sql).all(...params)})};
      }};
    },
  },{mutationGuard(){}});
  const now=Date.UTC(2027,0,1,10,35);
  const rows=[
    {id:'event-1798797600',program:m9PilotProgram,start:now-35*60000},
    {id:'event-1798801200',start:now+25*60000},
  ];
  for(const row of rows){
    db.prepare('INSERT INTO dg_ops_tasks VALUES (?,?,?,?)').run(row.id,'host','scheduled',JSON.stringify({...row,category:'hosted-event'}));
  }
  assert.deepEqual((await store.eventCalendar(0,now)).map(row=>row.id),[rows[1].id]);
  assert.deepEqual((await store.eventCalendar(0,now,'host')).map(row=>row.id),[rows[1].id,rows[0].id]);
  assert.deepEqual((await store.eventCalendar(0,now,'other')).map(row=>row.id),[rows[1].id]);
});
