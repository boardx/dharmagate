// In-process local event host. Each phase loads its own revision, opens the same SQLite file
// and obtains new synthetic sessions. Only reservations and business records persist.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function eventPhase(root,database,phase,state){
  const load=file=>import(pathToFileURL(join(root,file)).href);
  const {createD1OperationsStore}=await load('apps/web/src/operations-workbench/store.mjs');
  const {createOperationsWorkbench}=await load('apps/web/src/operations-workbench/application.mjs');
  const {createScheduledEventRooms}=await load('apps/web/src/earth/scheduled-event-room.mjs');
  const db=new DatabaseSync(database);
  const origin='https://fixture.invalid',now=state.now;
  const sessions=new Map(['host','one','two','outsider'].map(actor=>[actor,randomUUID()]));
  const scope=actor=>actor==='host'?'all':'own';
  try{
    db.exec('CREATE TEMP TABLE phase_sessions(token TEXT PRIMARY KEY, subject TEXT UNIQUE, scope TEXT)');
    for(const [subject,token] of sessions)db.prepare('INSERT INTO phase_sessions VALUES(?,?,?)').run(token,subject,scope(subject));
    function statement(query,args=[]){
      const sql=db.prepare(query);
      return {bind:(...values)=>statement(query,values),run:()=>sql.run(...args),first:()=>sql.get(...args),all:()=>({results:sql.all(...args)})};
    }
    const store=createD1OperationsStore({prepare:statement,batch(stmts){
      db.exec('BEGIN IMMEDIATE');try{for(const s of stmts)s.run();db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    }},{mutationGuard:({actor})=>statement('SELECT CASE WHEN EXISTS(SELECT 1 FROM phase_sessions WHERE token=? AND subject=? AND scope=?) THEN 1 ELSE abs(-9223372036854775808) END',[actor.sessionRevision,actor.subject,actor.scope])});
    const app=createOperationsWorkbench({enabled:true,origin,store,clock:()=>now,authorize(request,{action}){
      const user=db.prepare('SELECT token,subject,scope FROM phase_sessions WHERE token=?').get(request.headers.get('cookie')||'');
      return user?{allowed:action==='events.attend'||action==='events.host'&&user.scope==='all',
        subject:user.subject,scope:user.scope,sessionRevision:user.token,expiresAt:now+60000}:null;
    }});
    const request=(path,actor,body)=>new Request(origin+path,{headers:{origin,'sec-fetch-site':'same-origin',cookie:sessions.get(actor)||''},
      ...(body?{method:'POST',body:new URLSearchParams(body)}:{})});
    async function post(path,actor,op,values={}){
      const page=await app.fetch(request(path,actor));assert.equal(page.status,200);
      const form=[...(await page.text()).matchAll(/<form method="post">([\s\S]*?)<\/form>/g)]
        .map(m=>Object.fromEntries([...m[1].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(v=>[v[1],v[2]]))).find(f=>f.op===op);
      assert.ok(form,op);
      const result=await app.fetch(request(path,actor,{...form,...values}));
      assert.equal(result.status,303);return result.headers.get('location');
    }
    if(phase==='prior'){
      const start=new Date(Math.floor(now/3600000)*3600000).toISOString().slice(0,16);
      state.manage=await post('/admin/events?lang=en','host','create',{start,zh:'本地演练',en:'Local rehearsal'});
      state.id=new URL(state.manage,origin).searchParams.get('id');
    }
    const path='/world/events/'+state.id+'?lang=en';
    if(phase==='prior'){
      await post(path,'one','reserve');await post(state.manage,'host','start');
    }
    if(phase==='candidate')await post(path,'two','reserve');
    const rooms=createScheduledEventRooms({clock:()=>now,admission:app.eventAdmission});
    const linkFor=async actor=>{
      const page=await app.fetch(request(path,actor));assert.equal(page.status,200);
      const link=(await page.text()).match(/href="([^"]*room=huazang-preview[^"]*event=[^"]+)"/)?.[1]?.replaceAll('&amp;','&');
      return link??null;
    };
    const retained=phase==='prior'?['host','one']:['host','one','two'];
    const messages=[];
    for(const actor of retained){
      const link=await linkFor(actor);assert.ok(link);
      if(!state.link)state.link=link;
      assert.equal(link,state.link);
      const room=new URL(link,origin).searchParams.get('room');
      const member=await rooms.connect({id:state.id,request:request('/world/event-rooms/'+state.id,actor),send:m=>messages.push(m),disconnect(){}});
      try{assert.equal(await member.command({type:'join',room}),true);}finally{member.leave();}
    }
    assert.equal(messages.filter(m=>m.type==='welcome').length,retained.length);
    for(const actor of ['outsider',null,...(phase==='prior'?['two']:[])]){
      assert.equal(await linkFor(actor),null);
      await assert.rejects(rooms.connect({id:state.id,request:request('/world/event-rooms/'+state.id,actor),send(){},disconnect(){}}));
    }
    const records=['dg_ops_tasks','dg_ops_events','dg_ops_requests'].map(table=>db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all());
    const sha256=createHash('sha256').update(JSON.stringify(records)).digest('hex');
    if(phase==='candidate')state.saved=sha256;
    if(phase==='restored')assert.equal(sha256,state.saved);
    return {phase,roomLink:state.link,joined:retained,unbookedAndAnonymousDenied:true,rowCounts:records.map(r=>r.length),sha256};
  }finally{db.close();}
}
