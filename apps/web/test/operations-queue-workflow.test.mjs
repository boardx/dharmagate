import test from 'node:test';
import assert from 'node:assert/strict';
import {mountOperationsQueue} from '../src/operations-workbench/queue-client.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {operationsPage,operationsClient} from '../src/operations-workbench/page.mjs';

class Element {
  constructor(tag='div') {
    this.tagName=tag;
    this.children=[];
    this.dataset={};
    this.events={};
    this.textContent='';
    this.value='';
    this.hidden=false;
    this.disabled=false;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children=[...nodes]; }
  addEventListener(type,fn) { this.events[type]=fn; }
  querySelectorAll() { return this.children.filter(node=>node.tagName==='article'&&node.dataset.task); }
}

function dom(fetch) {
  const nodes=Object.fromEntries(['task-list','task-filter','task-status-filter','more-tasks','operation-status'].map(id=>[id,new Element()]));
  nodes['more-tasks'].dataset.offset='25';
  const events=new EventTarget();
  const document={addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events),querySelector:selector=>nodes[selector.slice(1)],createElement:tag=>new Element(tag)};
  mountOperationsQueue({document,fetch});
  return {nodes,apply(){nodes['task-filter'].events.submit({preventDefault(){}})},more(){nodes['more-tasks'].events.click()}};
}

const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('actual queue UI filters and paginates actual authorized task API with consistent card metadata',async()=>{
  const store=createMemoryOperationsStore();
  const grant={allowed:true,subject:'operator',sessionRevision:'synthetic-grant',expiresAt:Date.now()+60000,scope:'all'};
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,authorize:async()=>grant,readEvidence:async()=>null});
  for(let index=0;index<27;index++) {
    const task={id:'task-'+String(index).padStart(2,'0'),owner:'author',title:'任务 '+index,description:'合成本地任务',category:'typo',status:index<2?'triaged':'open',revision:index<2?2:1,evidence:{versionId:'synthetic-version',locator:'p1.1'},createdAt:index,updatedAt:index};
    await store.commit({requestId:'seed-'+index,digest:'synthetic-'+index,task,event:{fromStatus:null,toStatus:task.status,reason:'fixture',at:index,actor:'author'},expectedRevision:0,result:{id:task.id}},{actor:{subject:'author'},revalidate:async()=>{}});
  }
  const calls=[];
  const ui=dom(async(path,options)=>{
    calls.push({path,options});
    return app.fetch(new Request('https://dharmagate.us'+path),{},{});
  });
  ui.apply();
  await settle();
  assert.equal(ui.nodes['task-list'].children.length,25);
  assert.equal(ui.nodes['more-tasks'].hidden,false);
  assert.equal(ui.nodes['more-tasks'].dataset.offset,'25');
  ui.more();
  await settle();
  assert.equal(ui.nodes['task-list'].children.length,27);
  assert.equal(ui.nodes['more-tasks'].hidden,true);
  assert.match(calls[1].path,/offset=25/);
  ui.nodes['task-status-filter'].value='triaged';
  ui.apply();
  await settle();
  const cards=ui.nodes['task-list'].children;
  assert.equal(cards.length,2);
  assert.equal(cards[0].children[0].textContent,'已受理');
  assert.match(cards[0].children[3].children[0].textContent,/修订 2 · synthetic-version · p1.1/);
  assert.equal(cards[0].children[4].dataset.open,'task-01');
  assert.match(calls[2].path,/offset=0&status=triaged/);
  assert.equal(calls[2].options.cache,'no-store');
  ui.nodes['task-status-filter'].value='resolved';
  ui.apply();
  await settle();
  assert.equal(ui.nodes['task-list'].children[0].textContent,'当前筛选下没有可见任务。');
  assert.equal(ui.nodes['more-tasks'].hidden,true);
  const html=operationsPage([],false);
  assert.match(html,/id="task-filter"/);
  assert.match(html,/id="more-tasks" data-offset="25" hidden/);
  assert.ok(operationsClient.includes(mountOperationsQueue.toString()));
});

test('newer filter selection wins if an earlier normal list response arrives later',async()=>{
  const pending=[];
  const ui=dom(()=>new Promise(resolve=>pending.push(resolve)));
  ui.nodes['task-status-filter'].value='open';
  ui.apply();
  ui.nodes['task-status-filter'].value='resolved';
  ui.apply();
  pending[1](Response.json({items:[],hasMore:false}));
  await settle();
  pending[0](Response.json({items:[{id:'old',status:'open',title:'旧筛选',description:'旧列表',revision:1,evidence:{versionId:'v1',locator:'p1'}}],hasMore:true}));
  await settle();
  assert.equal(ui.nodes['task-list'].children[0].textContent,'当前筛选下没有可见任务。');
  assert.match(ui.nodes['operation-status'].textContent,/已纠正 · 已显示 0/);
  assert.equal(ui.nodes['more-tasks'].hidden,true);
});

test('workbench role recovery and real review transitions share the current grant and revision',async()=>{
  const store=createMemoryOperationsStore();
  let actor='author', scope='own';
  const app=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store,
    authorize:async()=>actor?{allowed:true,subject:actor,sessionRevision:'session',expiresAt:Date.now()+10000,scope}:null,
    readEvidence:async ref=>({...ref,workId:'work',current:true,published:true,actions:{read:true},
      contentSha256:(ref.versionId==='v1'?'1':'2').repeat(64)})});
  const get=path=>app.fetch(new Request('https://dharmagate.us'+path));
  const post=(path,body)=>app.fetch(new Request('https://dharmagate.us'+path,{method:'POST',
    headers:{origin:'https://dharmagate.us','sec-fetch-site':'same-origin','content-type':'application/json','x-dg-operations':'1'},body:JSON.stringify(body)}));
  let denied=await get('/admin/workbench');
  assert.equal(denied.status,403);assert.match(await denied.text(),/返回首页/);
  actor=null;denied=await get('/admin/workbench');
  assert.equal(denied.status,401);assert.match(await denied.text(),/href="\/zh\/login"/);
  actor='author';
  const base='/api/operations/tasks';
  const create=await post(base,{requestId:'submit-1',title:'错字',description:'原文定位错误',category:'typo',evidence:{versionId:'v1',locator:'p1'}});
  assert.equal(create.status,201);
  const {id}=await create.json();
  actor='visitor';assert.equal((await get(base+'/'+id)).status,404);
  actor='reviewer';scope='all';
  const review=base+'/'+id+'/review';
  assert.equal((await post(review,{requestId:'triage',expectedRevision:1,status:'triaged',reason:'已核对'})).status,200);
  const correction={requestId:'correction',expectedRevision:2,status:'resolved',reason:'已核对新版本',replacement:{versionId:'v2',locator:'p2'}};
  assert.equal((await post(review,correction)).status,200);
  assert.equal((await (await post(review,correction)).json()).idempotent,true);
  const result=await (await get(base+'/'+id)).json();
  assert.deepEqual(result.events.map(event=>event.toStatus),['open','triaged','resolved']);
  assert.equal(result.task.replacement.versionId,'v2');
});
