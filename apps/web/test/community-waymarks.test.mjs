import {followUpWindow,followUpControls} from '../src/operations-workbench/event-follow-up.mjs';
import {createFixedPracticeRoom,fixedPracticeRoom} from '../src/earth/fixed-practice-room.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createScheduledEventRooms} from '../src/earth/scheduled-event-room.mjs';
import {createHash} from 'node:crypto';
import {createAssetStorage} from '../src/asset-storage/application.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createRouter} from '../src/create-router.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createD1OperationsStore} from '../src/operations-workbench/store.mjs';

const origin='https://example.test',admin='/admin/waymarks?site=DG-52',index='/community/waymarks',detail=index+'/DG-52';
function connect(filename,{rightsLedger,assetStorage,clock}={}){
  const sql=new DatabaseSync(filename);
  sql.exec(`CREATE TABLE IF NOT EXISTS dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT);
    CREATE TABLE IF NOT EXISTS dg_ops_events(task_id TEXT,revision INTEGER,payload TEXT,PRIMARY KEY(task_id,revision));
    CREATE TABLE IF NOT EXISTS dg_ops_requests(actor TEXT,request_id TEXT,digest TEXT,result TEXT,PRIMARY KEY(actor,request_id));
    CREATE TABLE IF NOT EXISTS grants(subject TEXT PRIMARY KEY,role TEXT);
    INSERT OR IGNORE INTO grants VALUES('staff','all'),('visitor','own');`);
  function statement(query,args=[]){
    const s=sql.prepare(query);
    return {bind:(...v)=>statement(query,v),run:()=>s.run(...args),first:()=>s.get(...args),all:()=>({results:s.all(...args)})};
  }
  const db={prepare:statement,batch(stmts){
    sql.exec('BEGIN IMMEDIATE');
    try{for(const s of stmts)s.run();sql.exec('COMMIT');}
    catch(error){sql.exec('ROLLBACK');throw error;}
  }};
  const store=createD1OperationsStore(db,{mutationGuard:({actor})=>statement(
    'SELECT CASE WHEN EXISTS(SELECT 1 FROM grants WHERE subject=? AND role=?) THEN 1 ELSE abs(-9223372036854775808) END',[actor.subject,actor.scope])});
  const workbench=createOperationsWorkbench({enabled:true,origin,store,rightsLedger,clock,authorize(request,{action}){
    const subject=request.headers.get('test-actor');
    const grant=sql.prepare('SELECT role FROM grants WHERE subject=?').get(subject);
    if(grant&&action==='guide.edit'&&!['editor','staff'].includes(subject))return {allowed:false};
    return grant?{subject,scope:grant.role,allowed:true,sessionRevision:'1',expiresAt:Date.now()+60000}:null;
  }});
  const router=createRouter({fetch:()=>new Response('legacy')},'home',{operationsWorkbench:workbench,assetStorage});
  return {sql,store,workbench,call:(path,actor,form)=>router.fetch(new Request(origin+path,{method:form?'POST':'GET',
    headers:{...(actor?{'test-actor':actor}:{}),...(form?{'origin':origin,'sec-fetch-site':'same-origin'}:{})},
    ...(form?{body:new URLSearchParams(form)}:{})}))};
}
async function form(host,path,actor,action){
  const html=await (await host.call(path,actor)).text();
  const target=[...html.matchAll(/<form method="post">([\s\S]*?)<\/form>/g)]
    .map(m=>Object.fromEntries([...m[1].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(v=>[v[1],v[2]])))
    .find(f=>f.action===action);
  assert.ok(target,action);return target;
}
test('moderation, independent visits after restart and withdrawal at both public entries',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'waymarks-')),file=join(dir,'ops.db');
  let h=connect(file);
  t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  assert.equal((await h.call(admin,'visitor')).status,403);
  assert.equal((await h.call(detail)).status,404);
  const approve=await form(h,admin,'staff','approve');
  assert.equal((await h.call(admin,'staff',approve)).status,303);
  assert.equal((await h.call(admin,'staff',approve)).status,303);
  const route=await (await h.call(detail)).text();
  assert.match(route,/DG-52\/route-notes/);
  assert.match(await (await h.call(index)).text(),/waymarks\/DG-52/);
  h.sql.close();h=connect(file);
  assert.match(await (await h.call(detail)).text(),/DG-52\/route-notes/);
  const stale=await form(h,admin,'staff','withdraw');
  const report={...await form(h,detail,null,'report'),reason:'route'};
  assert.equal((await h.call(detail,null,report)).status,401);
  assert.equal((await h.call(detail,'visitor',report)).status,303);
  assert.equal((await h.call(admin,'staff',stale)).status,409);
  assert.match(await (await h.call(admin,'staff')).text(),/举报原因：路线已变更/);
  assert.doesNotMatch(await (await h.call(detail)).text(),/举报原因：|visitor/);
  const withdraw=await form(h,admin,'staff','withdraw');
  assert.equal((await h.call(admin,'staff',withdraw)).status,303);
  assert.equal((await h.call(detail)).status,404);
  assert.doesNotMatch(await (await h.call(index)).text(),/waymarks\/DG-52/);
  assert.deepEqual((await h.store.events('waymark:DG-52')).map(e=>e.action),['approve','report','withdraw']);
  assert.equal((await h.store.list({})).length,0);

  const fresh=await form(h,admin,'staff','approve');
  await h.call(admin,'staff',fresh);
  // Represent a previously approved guide fingerprint after its guide text changes.
  h.sql.exec("UPDATE dg_ops_tasks SET payload=json_set(payload,'$.version','archived-fingerprint') WHERE id='waymark:DG-52'");
  assert.equal((await h.call(detail)).status,404);
  assert.doesNotMatch(await (await h.call(index)).text(),/waymarks\/DG-52/);
  assert.match(await (await h.call(admin,'staff')).text(),/版本已变更，待复审/);
  assert.equal((await h.call(admin,'staff',await form(h,admin,'staff','approve'))).status,303);
  assert.equal((await h.call(detail)).status,200);
});

test('account submissions stay private until independent review and retain withdrawal across sessions',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'waymark-submissions-')),file=join(dir,'ops.db');
  let h=connect(file);
  t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  h.sql.exec("INSERT INTO grants VALUES ('other','own')");
  const submit='/community/waymarks/submit?site=DG-52',queue='/admin/waymarks/submissions';
  assert.equal((await h.call(submit)).status,401);
  assert.equal((await h.call(queue,'visitor')).status,403);
  await h.call(admin,'staff',await form(h,admin,'staff','approve'));
  const html=await (await h.call(submit,'visitor')).text();
  const stop=html.match(/<select name="stop"><option value="([^"]+)"/)[1];
  const prepare=async(subject,note)=>({...await form(h,submit,subject,'submit'),stop,kind:'direction',note});
  const mark=await prepare('visitor','确认地标后右转 <示例>');
  assert.equal((await h.call(submit,'other',mark)).status,403);
  assert.equal((await h.call(submit,'visitor',{...mark,stop:'unknown.333'})).status,400);
  assert.equal((await h.call(submit,'visitor',mark)).status,303);
  assert.equal((await h.call(submit,'visitor',mark)).status,303);
  assert.equal((await h.store.list({category:'waymark-submission'})).length,1);
  assert.doesNotMatch(await (await h.call(detail)).text(),/确认地标后右转/);
  assert.doesNotMatch(await (await h.call(submit,'other')).text(),/确认地标后右转/);
  assert.match(await (await h.call(submit,'visitor')).text(),/待审核/);
  assert.match(await (await h.call(queue,'staff')).text(),/确认地标后右转 &lt;示例&gt;/);
  const approve=await form(h,queue,'staff','approve');
  const reject=await form(h,queue,'staff','reject');
  assert.equal((await h.call(queue,'staff',approve)).status,303);
  assert.equal((await h.call(queue,'staff',reject)).status,409);
  assert.match(await (await h.call(detail)).text(),/确认地标后右转 &lt;示例&gt;/);
  h.sql.close();h=connect(file);
  assert.match(await (await h.call(detail)).text(),/确认地标后右转 &lt;示例&gt;/);
  await h.call(admin,'staff',await form(h,admin,'staff','withdraw'));
  assert.equal((await h.call(detail)).status,404);
  assert.doesNotMatch(await (await h.call(index)).text(),/waymarks\/DG-52/);
  await h.call(admin,'staff',await form(h,admin,'staff','approve'));
  const approved=queue+'?status=approved';
  assert.equal((await h.call(approved,'staff',await form(h,approved,'staff','withdraw'))).status,303);
  assert.doesNotMatch(await (await h.call(detail)).text(),/确认地标后右转/);
  const staffMark=await prepare('staff','工作人员提出的提示');
  await h.call(submit,'staff',staffMark);
  assert.equal((await h.call(queue,'staff',await form(h,queue,'staff','approve'))).status,403);
  assert.equal((await h.call(queue,'staff',await form(h,queue,'staff','reject'))).status,303);
  assert.equal((await h.store.list({})).length,0);
});

test('guide editor supports ordered stop modules, independent approval and isolated unpublished edits',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'guide-editor-')),file=join(dir,'guides.db');
  let h=connect(file);
  t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  h.sql.exec("INSERT INTO grants VALUES('editor','own')");
  const editor='/guides/editor',queue='/admin/guides';
  async function guideForm(path,actor,op){
    const response=await h.call(path,actor);assert.equal(response.status,200);
    const forms=[...(await response.text()).matchAll(/<form method="post">([\s\S]*?)<\/form>/g)];
    const result=forms.map(m=>Object.fromEntries([...m[1].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(it=>[it[1],it[2]]))).find(f=>f.op===op);
    assert.ok(result,op);return result;
  }
  assert.equal((await h.call(editor)).status,401);
  assert.equal((await h.call(editor,'visitor')).status,403);
  const html=await (await h.call(editor,'editor')).text();
  const options=[...html.matchAll(/<option value="(DG-[^"]+)">/g)].map(m=>m[1]);
  const first=options.find(k=>k.startsWith('DG-28.'));
  const second=options.find(k=>k.startsWith('DG-01.'));
  const draft={...await guideForm(editor,'editor','save'),title:'编辑组未公开草稿',stop1:first,note1:'先观察古校园。',stop2:second,note2:'再到峨眉。'};
  assert.match(html,/<button name="intent" value="preview">预览当前编辑/);
  const transient=await h.call(editor,'editor',{...draft,intent:'preview'});
  assert.equal(transient.status,200);
  assert.match(transient.headers.get('cache-control'),/private, no-store/);
  const transientHtml=await transient.text();
  assert.match(transientHtml,/仅自己可见/);
  assert.match(transientHtml,/name="note2" maxlength="120" value="再到峨眉。"/);
  for(const table of ['dg_ops_tasks','dg_ops_requests','dg_ops_events'])assert.equal(h.sql.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0);
  assert.equal((await h.call(editor,'staff',{...draft,intent:'preview'})).status,403);
  assert.equal((await h.call(editor,'staff',draft)).status,403);
  assert.equal((await h.call(editor,'editor',{...draft,stop2:first})).status,400);
  const previewFields=Object.fromEntries([...transientHtml.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(match=>[match[1],match[2]]));
  assert.notEqual(previewFields.requestId,draft.requestId);
  const continued={...draft,...previewFields};
  const saved=await h.call(editor,'editor',continued);assert.equal(saved.status,303);
  assert.equal((await h.call(editor,'editor',continued)).headers.get('location'),saved.headers.get('location'));
  h.sql.close();h=connect(file);
  const edit=saved.headers.get('location'),id=new URL(edit,origin).searchParams.get('id'),review=queue+'?id='+id,publicUrl='/community/guides/'+id;
  assert.equal((await h.call(publicUrl)).status,404);
  assert.equal((await h.call(review,'staff')).status,404);
  assert.equal((await h.call(edit,'staff')).status,404);
  const preview=await (await h.call(edit,'editor')).text();
  assert.ok(preview.indexOf('先观察古校园。')<preview.indexOf('再到峨眉。'));
  const submit=await guideForm(edit,'editor','submit');
  await h.call(edit,'editor',submit);
  assert.equal((await h.call(publicUrl)).status,404);
  const approve=await guideForm(review,'staff','approve'),back=await guideForm(review,'staff','return');
  assert.equal((await h.call(review,'staff',approve)).status,303);
  assert.equal((await h.call(review,'staff',back)).status,409);
  h.sql.close();h=connect(file);
  assert.match(await (await h.call(publicUrl)).text(),/先观察古校园。/);
  const revised={...await guideForm(edit,'editor','save'),title:'新修订',stop1:second,note1:'修改后先看峨眉。'};
  assert.match(await (await h.call(edit,'editor',{...revised,intent:'preview'})).text(),/修改后先看峨眉/);
  assert.doesNotMatch(await (await h.call(publicUrl)).text(),/新修订|修改后/);
  assert.doesNotMatch(await (await h.call(edit,'editor')).text(),/新修订|修改后/);
  assert.equal((await h.call(edit,'editor',revised)).status,303);
  assert.equal((await h.call(edit,'editor',{...revised,intent:'preview'})).status,409);
  assert.doesNotMatch(await (await h.call(publicUrl)).text(),/新修订|修改后/);
  await h.call(edit,'editor',await guideForm(edit,'editor','submit'));
  const returned={...await guideForm(review,'staff','return'),reason:'请核对路线与版本 <内部>'};
  assert.equal((await h.call(review,'staff',returned)).status,303);
  assert.equal((await h.call(review,'staff',{...returned,reason:'另一条意见'})).status,409);
  h.sql.close();h=connect(file);
  assert.match(await (await h.call(edit,'editor')).text(),/上次退回的修改意见：请核对路线与版本 &lt;内部&gt;/);
  assert.match(await (await h.call(edit+'&view=history','editor')).text(),/修改意见：请核对路线与版本/);
  assert.doesNotMatch(await (await h.call(publicUrl)).text(),/核对路线|内部/);
  assert.doesNotMatch(await (await h.call(publicUrl)).text(),/新修订|修改后/);
  assert.deepEqual((await h.store.events(id)).map(e=>e.action),['save','submit','approve','save','submit','return']);
  assert.equal((await h.store.list({})).length,0);
});

test('public guide and scoped attachment follow authoritative rights, immutable pins and withdrawal history',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'guide-rights-')),file=join(dir,'ops.db');
  let bytes='licensed synthetic bytes';
  const hash=value=>createHash('sha256').update(value).digest('hex');
  const registration={assetId:'asset1',status:'approved',rightsVersion:1,expiresAt:null,permissions:{public_display:'allowed',download:'denied'},evidence:{snapshotSha256:hash('proof1'),reviewedBy:'curator'}};
  const rightsLedger={getCurrent:async id=>id==='asset1'?registration:null};
  const assetStorage=createAssetStorage({origin,tenantId:'dev',identity:{resolve:()=>null,canReadPrivate:()=>false},privateBucket:{put(){},get(){}},
    publicBucket:{async get(key){return {key,size:Buffer.byteLength(bytes),body:new Response(bytes).body};}},
    ledger:rightsLedger,resolveAsset:async pin=>({...pin,ownerId:'curator',publicFiles:{thumbnail:{bytes:Buffer.byteLength(bytes),sha256:hash(bytes),rightsVersion:registration.rightsVersion,proofSha256:registration.evidence.snapshotSha256}}})});
  const h=connect(file,{rightsLedger,assetStorage});t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  h.sql.exec("INSERT INTO grants VALUES('editor','own')");
  async function controls(path,actor,op){
    const page=await h.call(path,actor);assert.equal(page.status,200);
    const html=await page.text();
    for(const [,body] of html.matchAll(/<form method="post">([\s\S]*?)<\/form>/g)){
      const f=Object.fromEntries([...body.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(m=>[m[1],m[2]]));
      if(f.op===op)return f;
    }
    assert.fail(op);
  }
  const editor='/guides/editor',queue='/admin/guides';
  const form=await controls(editor,'editor','save');
  const stop=(await (await h.call(editor,'editor')).text()).match(/<option value="(DG-28\.[^"]+)">/)[1];
  const values={...form,title:'已审校路线',stop1:stop,asset:'/assets/public/source1/asset1/v1/thumbnail'};
  assert.equal((await h.call(editor,'editor',{...values,asset:'https://invalid.example/untrusted'})).status,400);
  const draft=await h.call(editor,'editor',values);assert.equal(draft.status,303);
  const edit=draft.headers.get('location'),id=new URL(edit,origin).searchParams.get('id'),review=queue+'?id='+id;
  const history=review+'&view=history',pub='/community/guides/'+id;
  await h.call(edit,'editor',await controls(edit,'editor','submit'));
  const approve=await controls(review,'staff','approve');
  assert.equal((await h.call(review,'staff',approve)).status,409);
  assert.equal((await h.call(pub)).status,404);
  registration.permissions.download='allowed';
  assert.equal((await h.call(review,'staff',approve)).status,303);
  assert.match(await (await h.call(queue+'?view=published','staff')).text(),/已审校路线/);
  const release=await (await h.call(pub)).text();assert.match(release,/下载已许可附件/);
  const download=pub+release.match(/href="(\?view=asset[^"]+)"/)[1].replace('&amp;','&');
  assert.equal(await (await h.call(download)).text(),bytes);
  registration.permissions.public_display='denied';
  assert.equal((await h.call(download)).status,404);assert.equal((await h.call(pub)).status,404);
  registration.permissions.public_display='allowed';registration.rightsVersion++;
  assert.equal((await h.call(pub)).status,404);
  await h.call(edit,'editor',{...await controls(edit,'editor','save'),title:'第二版',stop1:stop,asset:values.asset});
  await h.call(edit,'editor',await controls(edit,'editor','submit'));
  assert.equal((await h.call(review,'staff',await controls(review,'staff','approve'))).status,303);
  assert.equal((await h.call(download)).status,404);
  assert.equal((await h.call(pub)).status,200);
  const real=bytes;bytes+=' accident';assert.equal((await h.call(pub)).status,404);bytes=real;
  const withdraw={...await controls(history,'staff','withdraw'),reason:'合作组要求暂停开放'};
  assert.equal((await h.call(history,'staff',withdraw)).status,303);
  assert.equal((await h.call(history,'staff',withdraw)).status,303);
  assert.equal((await h.call(pub)).status,404);
  const events=await (await h.call(history,'staff')).text();
  assert.match(events,/批准时的附件许可记录/);
  assert.ok(events.includes(hash('proof1'))&&events.includes(hash(real)));
  assert.doesNotMatch(events,/href="[^"]*view=asset/);
  assert.match(events,/合作组要求暂停开放/);assert.match(events,/已审校路线/);assert.match(events,/第二版/);
  assert.equal((await h.call(history,'visitor')).status,403);
  assert.match(await (await h.call(queue+'?view=withdrawn','staff')).text(),/第二版/);
  assert.doesNotMatch(await (await h.call(queue+'?view=published','staff')).text(),/第二版/);
});

test('a bilingual scheduled slot reserves the fourth seat for its host, authorizes the real room and closes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'event-room-')),db=join(dir,'ops.db');
  let h=connect(db);t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  h.sql.exec("INSERT INTO grants VALUES ('two','own'),('three','own'),('four','own'),('other-host','all')");
  async function eventForm(path,actor,op){
    const res=await h.call(path,actor);assert.equal(res.status,200);
    const html=await res.text();
    const f=[...html.matchAll(/<form method="post">([\s\S]*?)<\/form>/g)].map(m=>Object.fromEntries(
      [...m[1].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(v=>[v[1],v[2]]))).find(v=>v.op===op);
    assert.ok(f,op);return f;
  }
  const admin='/admin/events?lang=en',calendar='/world/events?lang=en';
  assert.equal((await h.call(admin,'visitor')).status,403);
  const now=new Date(Math.floor(Date.now()/3600000)*3600000);
  const fields={start:now.toISOString().slice(0,16),zh:'双语带场',en:'Hosted visit'};
  const create={...await eventForm(admin,'staff','create'),...fields};
  const scheduled=await h.call(admin,'staff',create);assert.equal(scheduled.status,303);
  const manage=scheduled.headers.get('location'),id=new URL(manage,origin).searchParams.get('id'),event='/world/events/'+id+'?lang=en';
  assert.equal((await h.call(admin,'staff',create)).headers.get('location'),manage);
  assert.equal((await h.call(admin,'other-host',{...await eventForm(admin,'other-host','create'),...fields})).status,409);
  assert.match(await (await h.call(calendar)).text(),/Hosted visit/);
  assert.match(await (await h.call(event.replace('lang=en','lang=zh'))).text(),/双语带场/);
  assert.equal((await h.call(manage,'other-host')).status,404);
  const visitor=await eventForm(event,'visitor','reserve'),two=await eventForm(event,'two','reserve');
  assert.equal((await h.call(event,'two',visitor)).status,400);
  assert.deepEqual((await Promise.all([h.call(event,'visitor',visitor),h.call(event,'two',two)])).map(r=>r.status).sort(),[303,409]);
  const existing=await h.store.get(id),missing=['visitor','two'].find(name=>!existing.guests.includes(name));
  await h.call(event,missing,await eventForm(event,missing,'reserve'));
  await h.call(event,'three',await eventForm(event,'three','reserve'));
  assert.match(await (await h.call(event,'four')).text(),/Event full/);
  assert.doesNotMatch(await (await h.call(event)).text(),/visitor|three|two/);
  // Exercise seats written by the earlier event schema, then rebook one of them in the current version.
  h.sql.prepare("UPDATE dg_ops_tasks SET payload=json_remove(payload,'$.reservationVersions') WHERE id=?").run(id);
  h.sql.close();h=connect(db);
  assert.equal((await h.call(manage,'staff',await eventForm(manage,'staff','start'))).status,303);
  assert.match(await (await h.call(event,'visitor')).text(),new RegExp('event='+id));
  const rooms=createScheduledEventRooms({admission:(...args)=>h.workbench.eventAdmission(...args)});
  function seat(name){
    const messages=[];let dropped=false;
    const request=new Request(origin+'/world/event-rooms/'+id,{headers:{'test-actor':name,origin}});
    return rooms.connect({id,request,send:m=>messages.push(m),disconnect:()=>{dropped=true;}}).then(member=>({member,messages,dropped:()=>dropped}));
  }
  await assert.rejects(seat('four'));
  const guest=await seat('visitor'),host=await seat('staff');t.after(()=>{guest.member.leave();host.member.leave();});
  await assert.rejects(seat('visitor'));
  for(const user of [host,guest])assert.equal(await user.member.command({type:'join',room:'huazang-preview'}),true);
  assert.equal(host.messages.findLast(m=>m.type==='state').peers.length,2);
  // Both entrances use the same wire room name. Calendar admission selects a
  // separate authoritative room, even while the public room has active visitors.
  const ordinary=createFixedPracticeRoom(),publicFrames=[];
  const watcher=ordinary.connect({id:'public-observer',send:frame=>publicFrames.push(frame)});
  t.after(watcher.leave);
  watcher.command({type:'join',name:'public-observer',room:fixedPracticeRoom});
  function joinPublic(){
    const link=ordinary.connect({id:'visitor-two',send(){}});
    link.command({type:'join',name:'switching-visitor',room:fixedPracticeRoom});
    return link;
  }
  const publicVisit=joinPublic();
  assert.equal(ordinary.snapshot().peers.length,2);
  publicVisit.leave();
  assert.equal(ordinary.snapshot().peers.length,1);
  const eventVisit=await seat('two');
  try{
    await eventVisit.member.command({type:'join',room:fixedPracticeRoom,name:'switching-visitor'});
    assert.equal(host.messages.findLast(m=>m.type==='state').peers.length,3);
    const before=publicFrames.length;
    await eventVisit.member.command({type:'wave'});
    assert.equal(host.messages.at(-1).type,'wave');
    assert.equal(publicFrames.length,before);
  }finally{eventVisit.member.leave();}
  assert.equal(host.messages.at(-1).peers.length,2);
  const returned=joinPublic(),before=host.messages.length;
  returned.command({type:'wave'});
  assert.equal(publicFrames.at(-1).type,'wave');
  assert.equal(host.messages.length,before);
  returned.leave();
  assert.equal(await guest.member.command({type:'hostcreate'}),false);
  assert.equal(await host.member.command({type:'hostcreate'}),true);
  const second=await seat('two'),third=await seat('three');
  t.after(()=>{second.member.leave();third.member.leave();});
  for(const other of [second,third])assert.equal(await other.member.command({type:'join',room:'huazang-preview'}),true);
  assert.equal(host.messages.findLast(m=>m.type==='state').peers.length,4);
  const oldLeave=await eventForm(event,'visitor','leave'),leave=await eventForm(event,'visitor','leave');
  assert.equal((await h.call(event,'visitor',leave)).status,303);
  const reserve=await eventForm(event,'visitor','reserve'),oldReserve=await eventForm(event,'visitor','reserve');
  assert.equal((await h.call(event,'visitor',reserve)).status,303);
  assert.equal((await h.call(event,'visitor',leave)).status,303); // Original receipt, not a second cancellation.
  assert.equal((await h.call(event,'visitor',oldLeave)).status,409);
  const replacement=await seat('visitor');
  t.after(replacement.member.leave);
  assert.equal(guest.dropped(),true);
  assert.equal(await guest.member.command({type:'join'}),false);
  assert.equal(await replacement.member.command({type:'join',room:'huazang-preview'}),true);
  assert.equal(host.messages.findLast(m=>m.type==='state').peers.length,4);
  assert.equal((await h.call(event,'visitor',await eventForm(event,'visitor','leave'))).status,303);
  assert.equal((await h.call(event,'visitor',oldReserve)).status,409);
  assert.equal((await h.store.get(id)).guests.length,2);
  assert.equal((await h.call(event,'four',await eventForm(event,'four','reserve'))).status,303);
  const nextGuest=await seat('four');
  t.after(nextGuest.member.leave);
  assert.equal(replacement.dropped(),true);
  assert.equal(await nextGuest.member.command({type:'join',room:'huazang-preview'}),true);
  assert.equal(await replacement.member.command({type:'join'}),false);
  assert.equal(host.messages.findLast(m=>m.type==='state').peers.length,4);
  await h.call(manage,'staff',await eventForm(manage,'staff','finish'));
  assert.equal(await host.member.command({type:'join'}),false);assert.equal(host.dropped(),true);
  assert.match(await (await h.call(event)).text(),/Finished/);
  assert.match(await (await h.call(event)).text(),/Revisit the Mount Emei archive/);
  assert.doesNotMatch(await (await h.call(event,'visitor')).text(),/Enter the shared room/);
  const next=new Date(now.getTime()+3600000);
  const other={...await eventForm(admin,'staff','create'),...fields,start:next.toISOString().slice(0,16)};
  const nextManage=(await h.call(admin,'staff',other)).headers.get('location');
  assert.equal((await h.call(nextManage,'staff',await eventForm(nextManage,'staff','start'))).status,409);
  await h.call(nextManage,'staff',await eventForm(nextManage,'staff','cancel'));
  assert.match(await (await h.call(nextManage,'staff')).text(),/Cancelled/);
});

test('versioned bilingual event collection reports explicit unique returns, missing costs and priced open minutes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'event-collection-')),db=join(dir,'ops.db');
  // Keep the established test session live while advancing only the event's clock.
  let at=Math.floor(Date.now()/3600000)*3600000+1000;
  const clock=()=>at;
  let h=connect(db,{clock});t.after(()=>{h.sql.close();rmSync(dir,{recursive:true,force:true});});
  h.sql.exec("INSERT INTO grants VALUES ('other','own')");
  async function op(path,actor,action){
    const response=await h.call(path,actor);assert.equal(response.status,200);
    for(const [,body] of (await response.text()).matchAll(/<form method="post">([\s\S]*?)<\/form>/g)){
      const f=Object.fromEntries([...body.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(m=>[m[1],m[2]]));
      if(f.op===action)return f;
    }
    assert.fail(action);
  }
  const admin='/admin/events?lang=en';
  const start=new Date(at).toISOString().slice(0,13)+':00';
  const made=await h.call(admin,'staff',{...await op(admin,'staff','create'),start,zh:'带场',en:'Hosted event'});
  const manage=made.headers.get('location'),id=new URL(manage,origin).searchParams.get('id'),publicPage='/world/events/'+id+'?lang=en',archive=publicPage+'&view=archive';
  assert.match(await (await h.call(publicPage)).text(),/resources\/search\/original\/en/);
  assert.match(await (await h.call(publicPage.replace('lang=en','lang=zh'))).text(),/resources\/search\/original\/zh/);
  assert.equal((await h.call(archive)).status,404);
  const beforeOpen=await (await h.call(manage,'staff')).text();
  assert.doesNotMatch(beforeOpen,/name="minutes"/);
  const premature={...await op(manage,'staff','start'),op:'support',minutes:'45'};
  assert.equal((await h.call(manage,'staff',premature)).status,409);
  await h.call(publicPage,'visitor',await op(publicPage,'visitor','reserve'));
  await h.call(manage,'staff',await op(manage,'staff','start'));at+=61000;
  await h.call(manage,'staff',await op(manage,'staff','finish'));
  assert.match(await (await h.call(manage,'staff')).text(),/unit rate is unavailable/);
  const rate=await op(manage,'staff','rate');
  assert.equal((await h.call(manage,'staff',{...rate,currency:'USD',price:'-1'})).status,400);
  await h.call(manage,'staff',{...rate,currency:'USD',price:'0.25'});
  const report=await (await h.call(manage,'staff')).text();
  assert.match(report,/USD 0\.50 · 2 × 0\.25/);assert.match(report,/Actual supplier charges are unavailable/);
  assert.doesNotMatch(await (await h.call(archive)).text(),/USD 0\.50|Confirm my return/);
  assert.doesNotMatch(await (await h.call(archive,'other')).text(),/Confirm my return/);
  const needs=async()=> (await (await h.call(manage+'&view=measurements','staff')).json()).currentSessionNeeds;
  const feedback=await op(archive,'visitor','session-need');
  assert.doesNotMatch(await (await h.call(archive)).text(),/name="need"/);
  assert.doesNotMatch(await (await h.call(archive,'other')).text(),/name="need"/);
  assert.equal((await h.call(archive,'visitor',{...feedback,need:'other'})).status,400);
  assert.equal((await h.call(archive,'visitor',{...feedback,need:'voice'})).status,303);
  assert.equal((await h.call(archive,'visitor',{...feedback,need:'voice'})).status,303);
  assert.equal((await h.call(archive,'visitor',{...feedback,need:'space'})).status,409);
  h.sql.close();h=connect(db,{clock});
  assert.deepEqual(await needs(),{none:0,space:0,separate:0,voice:1});
  assert.match(await (await h.call(manage,'staff')).text(),/Voice conversation · 1/);
  assert.match(await (await h.call(archive.replace('lang=en','lang=zh'),'visitor')).text(),/<option value="voice" selected>语音交流/);
  const decision=async()=> (await (await h.call(manage+'&view=measurements','staff')).json()).currentExperiment;
  assert.equal(await decision(),null);
  const choose=await op(manage,'staff','choose-experiment');
  assert.doesNotMatch(await (await h.call(archive,'visitor')).text(),/choose-experiment/);
  assert.equal((await h.call(manage,'staff',{...choose,need:'voice'})).status,400);
  assert.equal((await h.call(manage,'staff',{...choose,need:'voice,space',basis:'reviewed'})).status,400);
  const staleChoice=await op(manage,'staff','choose-experiment');
  const voice={...choose,need:'voice',basis:'reviewed'};
  assert.equal((await h.call(manage,'staff',voice)).status,303);
  assert.equal((await h.call(manage,'staff',voice)).status,303);
  h.sql.close();h=connect(db,{clock});
  assert.deepEqual(await decision(),{option:'voice',reviewedRevision:Number(choose.revision),at});
  const selected=await (await h.call(manage,'staff')).text();
  assert.ok(selected.includes('Event revision reviewed: '+choose.revision));
  assert.ok(selected.includes(new Date(at).toISOString()));
  assert.doesNotMatch(selected,/event record has changed since/);
  const withdrawNeed=await op(archive,'visitor','session-need');
  assert.equal((await h.call(archive,'visitor',{...withdrawNeed,need:''})).status,303);
  const revised=await (await h.call(manage,'staff')).text();
  assert.match(revised,/Voice conversation · 0/);
  assert.match(revised,/Current option to test: Voice conversation/);
  assert.match(revised,/event record has changed since/);
  assert.doesNotMatch(await (await h.call(archive,'visitor')).text(),/Event revision reviewed/);
  assert.match(await (await h.call(manage.replace('lang=en','lang=zh'),'staff')).text(),/本场记录已有更新/);
  assert.equal((await h.call(manage,'staff',{...staleChoice,need:'separate',basis:'reviewed'})).status,409);
  const update=await op(manage,'staff','choose-experiment');
  assert.equal((await h.call(manage,'staff',{...update,need:'separate',basis:'reviewed'})).status,303);
  assert.equal((await decision()).option,'separate');
  assert.match(await (await h.call(manage.replace('lang=en','lang=zh'),'staff')).text(),/当前待验证项：分成小房间/);
  assert.equal((await h.call(manage,'staff',await op(manage,'staff','clear-experiment'))).status,303);
  assert.equal(await decision(),null);
  const changeNeed=async need=>h.call(archive,'visitor',{...await op(archive,'visitor','session-need'),need});
  assert.equal((await changeNeed('none')).status,303);
  assert.deepEqual(await needs(),{none:1,space:0,separate:0,voice:0});
  assert.equal((await changeNeed('')).status,303);
  assert.deepEqual(await needs(),{none:0,space:0,separate:0,voice:0});
  assert.doesNotMatch(await (await h.call(archive,'visitor')).text(),/Your return is confirmed/);
  const mark=await op(archive,'visitor','return');
  assert.equal((await h.call(archive,'other',mark)).status,400);
  assert.equal((await h.call(archive,'visitor',mark)).status,303);
  assert.equal((await h.call(archive,'visitor',mark)).status,303);
  h.sql.close();h=connect(db,{clock});
  assert.match(await (await h.call(manage,'staff')).text(),/1\/1 \(100%\)/);
  assert.match(await (await h.call(archive,'visitor')).text(),/Your return is confirmed/);
  const measures=manage+'&view=measurements';
  const changedRate=await op(manage,'staff','rate');
  assert.equal((await h.call(manage,'staff',{...changedRate,currency:'USD',price:'0.50'})).status,303);
  assert.equal((await h.call(manage,'staff',{...changedRate,currency:'USD',price:'0.50'})).status,303);
  h.sql.close();h=connect(db,{clock});
  const measured=await (await h.call(measures,'staff')).json();
  assert.deepEqual(measured.history.map(s=>s.action),['rate','return','rate','finish','start']);
  const [corrected,visit,estimate,closed,opened]=measured.history.map(s=>s.measurement);
  assert.deepEqual(measured.current,corrected);
  assert.equal(opened.reservedAtClose,null);assert.equal(closed.reservedAtClose,1);assert.equal(closed.openMinutes,2);
  assert.equal(closed.estimatedMinor,null);assert.equal(estimate.estimatedMinor,50);
  assert.equal(estimate.confirmedReturns,0);assert.equal(visit.confirmedReturns,1);assert.equal(corrected.estimatedMinor,100);
  assert.ok(measured.history.every(s=>s.measurement.actualSupplierCharges===null && s.measurement.program==='emei-heart-sutra-v1'));
  assert.doesNotMatch(JSON.stringify(measured),/visitor|staff|sessionRevision|confirmedReturns":\[/);
  assert.equal((await h.call(measures)).status,401);assert.equal((await h.call(measures,'visitor')).status,403);
  assert.equal((await h.call(publicPage+'&view=measurements','visitor')).status,400);
  assert.equal((await h.call(measures+'&before=bad','staff')).status,400);
  assert.equal((await h.call(measures,'staff',changedRate)).status,405);
  assert.equal((await h.call(publicPage.replace('lang=en','lang=zh')+'&view=archive','visitor')).status,200);
  for(let i=0;i<17;i++)await h.call(manage,'staff',{...await op(manage,'staff','rate'),currency:'USD',price:'0.50'});
  const first=await (await h.call(measures,'staff')).json();assert.equal(first.history.length,20);
  const next=await (await h.call(first.next,'staff')).json();assert.equal(next.next,null);
  const revisions=[...first.history,...next.history].map(r=>r.revision);assert.equal(revisions.length,22);assert.equal(new Set(revisions).size,22);
  const reason=await op(archive,'visitor','reason');
  const currentReasons=async()=> (await (await h.call(measures,'staff')).json()).currentReturnReasons;
  assert.deepEqual(await currentReasons(),{walk:0,source:0,collection:0});
  assert.equal((await h.call(archive,'other',{...reason,reason:'source'})).status,400);
  assert.equal((await h.call(archive,'visitor',{...reason,reason:'unlisted'})).status,400);
  assert.equal((await h.call(archive,'visitor',{...reason,reason:'source'})).status,303);
  assert.equal((await h.call(archive,'visitor',{...reason,reason:'source'})).status,303);
  assert.equal((await h.call(archive,'visitor',{...reason,reason:'walk'})).status,409);
  h.sql.close();h=connect(db,{clock});
  assert.deepEqual(await currentReasons(),{walk:0,source:1,collection:0});
  assert.match(await (await h.call(manage,'staff')).text(),/Reread a text or source · 1/);
  assert.doesNotMatch(await (await h.call(archive)).text(),/currently shared reasons|name="reason"/i);
  const changed=await op(archive,'visitor','reason');
  assert.equal((await h.call(archive,'visitor',{...changed,reason:'walk'})).status,303);
  assert.deepEqual(await currentReasons(),{walk:1,source:0,collection:0});
  const zh=archive.replace('lang=en','lang=zh');
  assert.match(await (await h.call(zh,'visitor')).text(),/本次回访的主要原因/);
  assert.equal((await h.call(zh,'visitor',{...await op(zh,'visitor','reason'),reason:''})).status,303);
  const withdrawn=await (await h.call(measures,'staff')).json();
  assert.deepEqual(withdrawn.currentReturnReasons,{walk:0,source:0,collection:0});
  assert.equal(withdrawn.current.confirmedReturns,1);
  assert.doesNotMatch(JSON.stringify(withdrawn.history),/returnReasons|visitor/);
  const follow=manage+'&view=follow-up';
  assert.equal((await h.call(follow,'staff')).status,404);
  assert.equal((await h.call(follow)).status,401);
  assert.equal((await h.call(follow,'visitor')).status,403);
  const publicFollow=publicPage+'&view=follow-up';
  assert.equal((await h.call(publicFollow,'visitor')).status,400);
  const schedule=await op(manage,'staff','follow-up');
  assert.equal((await h.call(manage,'staff',{...schedule,followTime:'24:01'})).status,400);
  assert.equal((await h.call(manage,'staff',{...schedule,followTime:'10:20'})).status,303);
  assert.equal((await h.call(manage,'staff',{...schedule,followTime:'10:20'})).status,303);
  assert.equal((await h.call(manage,'staff',{...schedule,followTime:'10:21'})).status,409);
  const firstCalendar=await h.call(follow,'staff');
  assert.equal(firstCalendar.headers.get('cache-control'),'private, no-store');
  assert.match(firstCalendar.headers.get('content-type'),/^text\/calendar/);
  const ics=await firstCalendar.text(),daySeven=new Date(at+7*86400000).toISOString().slice(0,10).replaceAll('-','');
  const uid=ics.match(/^UID:(.+)\r$/m)[1],oldSeq=Number(ics.match(/^SEQUENCE:(\d+)/m)[1]);
  assert.ok(ics.includes('DTSTART:'+daySeven+'T102000Z\r\n'));
  assert.doesNotMatch(ics,/ATTENDEE|ORGANIZER|mailto:|visitor|staff/);
  const changeTime=await op(manage,'staff','follow-up');
  assert.equal((await h.call(manage,'staff',{...changeTime,followTime:'11:00'})).status,303);
  h.sql.close();h=connect(db,{clock});
  const changedCalendar=await (await h.call(follow.replace('lang=en','lang=zh'),'staff')).text();
  assert.ok(changedCalendar.includes('UID:'+uid+'\r\n')&&changedCalendar.includes('SUMMARY:试点七日跟进'));
  assert.ok(changedCalendar.includes('DTSTART:'+daySeven+'T110000Z')&&Number(changedCalendar.match(/^SEQUENCE:(\d+)/m)[1])>oldSeq);
  assert.equal((await (await h.call(measures,'staff')).json()).current.hostReportedSupportMinutes,null);
  assert.doesNotMatch(await (await h.call(publicPage,'visitor')).text(),/support minutes|name="minutes"/i);
  const cancelFollow=await op(manage,'staff','cancel-follow-up');
  const staleChange=await op(manage,'staff','follow-up');
  assert.equal((await h.call(manage,'visitor',cancelFollow)).status,403);
  assert.equal((await h.call(manage,'staff',cancelFollow)).status,303);
  assert.equal((await h.call(manage,'staff',cancelFollow)).status,303);
  assert.equal((await h.call(manage,'staff',{...staleChange,followTime:'10:21'})).status,409);
  h.sql.close();h=connect(db,{clock});
  const cancelled=await (await h.call(follow,'staff')).text();
  const sequence=value=>Number(value.match(/^SEQUENCE:(\d+)/m)[1]);
  assert.ok(cancelled.includes('UID:'+uid+'\r\n')&&cancelled.includes('STATUS:CANCELLED'));
  assert.ok(sequence(cancelled)>sequence(changedCalendar));
  const clearedPage=await (await h.call(manage,'staff')).text();
  assert.match(clearedPage,/Download the calendar cancellation/);
  assert.doesNotMatch(clearedPage,/Cancel this follow-up/);
  const rebook=await op(manage,'staff','follow-up');
  assert.equal((await h.call(manage,'staff',{...rebook,followTime:'10:30'})).status,303);
  const rebooked=await (await h.call(follow,'staff')).text();
  assert.ok(rebooked.includes('UID:'+uid+'\r\n')&&rebooked.includes('STATUS:CONFIRMED'));
  assert.ok(rebooked.includes('DTSTART:'+daySeven+'T103000Z')&&sequence(rebooked)>sequence(cancelled));
  const support=await op(manage,'staff','support');
  const correction=await op(manage,'staff','support');
  for(const minutes of ['', '-1', '2.5', '9007199254740992']){
    assert.equal((await h.call(manage,'staff',{...support,minutes})).status,400);
  }
  assert.equal((await h.call(manage,'visitor',{...support,minutes:'45'})).status,403);
  assert.equal((await h.call(manage,'staff',{...support,minutes:'45'})).status,303);
  assert.equal((await h.call(manage,'staff',{...support,minutes:'45'})).status,303);
  assert.equal((await h.call(manage,'staff',{...support,minutes:'60'})).status,409);
  assert.equal((await h.call(manage,'staff',{...correction,minutes:'60'})).status,409);
  h.sql.close();h=connect(db,{clock});
  const saved=await (await h.call(measures,'staff')).json();
  assert.equal(saved.current.hostReportedSupportMinutes,45);
  assert.equal(saved.current.openMinutes,2);
  assert.equal(saved.current.actualSupplierCharges,null);
  assert.equal(saved.history.filter(r=>r.action==='support').length,1);
  const correctedTime=await op(manage,'staff','support');
  await h.call(manage,'staff',{...correctedTime,minutes:'0'});
  assert.equal((await (await h.call(measures,'staff')).json()).current.hostReportedSupportMinutes,0);
  assert.match(await (await h.call(manage.replace('lang=en','lang=zh'),'staff')).text(),/0 分钟/);
  await h.call(manage,'staff',await op(manage,'staff','clear-support'));
  const cleared=await (await h.call(measures,'staff')).json();
  assert.equal(cleared.current.hostReportedSupportMinutes,null);
  assert.deepEqual(cleared.history.slice(0,3).map(s=>s.measurement.hostReportedSupportMinutes),[null,0,45]);
  // Withdrawing an unsupported price must not turn missing cost evidence into a zero-cost session.
  const clearRate=await op(manage,'staff','clear-rate');
  const staleRate=await op(manage,'staff','rate');
  assert.equal((await h.call(manage,'visitor',clearRate)).status,403);
  assert.equal((await h.call(manage,'staff',clearRate)).status,303);
  assert.equal((await h.call(manage,'staff',clearRate)).status,303);
  assert.equal((await h.call(manage,'staff',{...staleRate,currency:'CNY',price:'8.00'})).status,409);
  h.sql.close();h=connect(db,{clock});
  const missingRate=await (await h.call(measures,'staff')).json();
  assert.equal(missingRate.current.rate,null);
  assert.equal(missingRate.current.estimatedMinor,null);
  assert.equal(missingRate.current.actualSupplierCharges,null);
  assert.equal(missingRate.current.openMinutes,2);
  assert.equal(missingRate.current.confirmedReturns,1);
  assert.deepEqual(missingRate.currentReturnReasons,withdrawn.currentReturnReasons);
  assert.equal(missingRate.history[0].action,'clear-rate');
  assert.equal(missingRate.history[0].measurement.estimatedMinor,null);
  assert.equal(missingRate.history[1].measurement.estimatedMinor,100);
  assert.match(await (await h.call(manage,'staff')).text(),/Opening time or unit rate is unavailable/);
  const free=await op(manage,'staff','rate');
  assert.equal((await h.call(manage,'staff',{...free,currency:'CNY',price:'0.00'})).status,303);
  const freeRate=await (await h.call(measures,'staff')).json();
  assert.equal(freeRate.current.rate.currency,'CNY');assert.equal(freeRate.current.estimatedMinor,0);
  for(const lang of ['en','zh']){
    const admin=await (await h.call(manage.replace('lang=en','lang='+lang),'staff')).text();
    assert.ok(admin.includes('<option selected>CNY</option>'),'editor retains the recorded CNY rate currency');
    assert.match(admin,/<input name="price"[^>]* value="0.00"/);
  }
  assert.equal((await h.call(manage,'staff',{...await op(manage,'staff','rate'),currency:'CNY',price:'12.35'})).status,303);
  h.sql.close();h=connect(db,{clock});
  const persisted=await (await h.call(manage,'staff')).text();
  assert.match(persisted,/<option selected>CNY<\/option>/);
  assert.match(persisted,/<input name="price"[^>]* value="12.35"/);
  assert.equal((await h.call(manage,'staff',await op(manage,'staff','clear-rate'))).status,303);
  const blank=await (await h.call(manage,'staff')).text();
  assert.match(blank,/<input name="price"[^>]* value=""/);
  assert.doesNotMatch(blank,/<option selected>CNY<\/option>/);
  // A legacy row has no evidence that this itinerary was offered.
  h.sql.prepare("UPDATE dg_ops_tasks SET payload=json_remove(payload,'$.program') WHERE id=?").run(id);
  assert.equal((await h.call(archive)).status,404);
});

test('follow-up uses the seventh UTC date after a held session, including automatic closure across year end',async()=>{
  const start=Date.UTC(2026,11,31,23),openedAt=start+1000;
  const live={start,openedAt,status:'live'};
  assert.equal(followUpWindow(live,start+1800000),null);
  assert.deepEqual(followUpWindow(live,start+3600000),{date:'2027-01-08',defaultTime:'00:00'});
  assert.deepEqual(followUpWindow({...live,status:'ended',closedAt:start+900000},start+900000),{date:'2027-01-07',defaultTime:'23:15'});
  const past=await followUpControls(live,start+9*86400000,'en','',()=>assert.fail('past-date form'));
  assert.match(past,/follow-up date has passed/);
  for(const row of [{...live,status:'cancelled'},{start,status:'scheduled'},{start,status:'ended'}]){
    assert.equal(followUpWindow(row,start+8*86400000),null);
  }
});

test('on day seven the host form offers a remaining UTC minute or reports the window closed',async()=>{
  const start=Date.UTC(2026,0,1,9),event={start,openedAt:start,status:'ended',closedAt:start+3600000};
  const fields=(_op,html)=>html;
  const controls=(time,lang='en')=>followUpControls(event,Date.parse('2026-01-08T'+time+'Z'),lang,'',fields);
  for(const [now,first] of [['13:20:00.000','13:20'],['13:20:00.001','13:21'],['23:59:00.000','23:59']]){
    const html=await controls(now);
    assert.ok(html.includes('min="'+first+'"')&&html.includes('value="'+first+'"'));
  }
  for(const lang of ['en','zh']){
    const html=await controls('23:59:00.001',lang);
    assert.doesNotMatch(html,/name="followTime"/);
    assert.match(html,lang==='en'?/no remaining time/i:/没有可用/);
  }
});
