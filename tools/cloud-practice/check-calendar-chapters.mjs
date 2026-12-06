import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createOperationsWorkbench} from '../../apps/web/src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';

const origin='https://dharmagate.us',store=createMemoryOperationsStore();
for(let index=0;index<21;index++){
  const start=Date.UTC(2027,0,1,index);
  const task={id:'event-'+start/1000,revision:1,category:'hosted-event',owner:'fixture',status:'scheduled',start,zh:'本地测试 '+index,en:'Local fixture '+index};
  await store.commit({task,requestId:task.id,expectedRevision:0,event:{},digest:task.id},{actor:{subject:'fixture'},revalidate:async()=>{}});
}
const world=createOperationsWorkbench({enabled:true,origin,store,allowSyntheticStore:true,authorize:()=>null,clock:()=>Date.UTC(2026,0,1)});
const earth=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const router=createRouter(earth,'home',{operationsWorkbench:world});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const traces=[];
try{
 for(const [initial,width,js] of [['zh',320,false],['en',1024,true]]){
  const ctx=await browser.newContext({javaScriptEnabled:js,viewport:{width,height:790},hasTouch:!js});
  await ctx.route('**/*',async route=>{
    assert.equal(new URL(route.request().url()).origin,origin);
    const res=await router.fetch(new Request(route.request().url(),{headers:{'accept-encoding':'identity'}}),{},{});
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  await p.goto(origin+'/world/events?lang='+initial);
  await p.locator('a[href$="page=1"]').click();
  const eventTitle=await p.locator('main li a').textContent();
  await p.locator('[data-world-chapters]').click();await p.locator('.pin.emei').press('Enter');
  let language=initial;const stops=[];
  for(const id of ['emei','nalanda']){
    assert.equal(new URL(p.url()).pathname.split('/').at(-1),id);
    const source=await p.locator('[data-chapter-source]').getAttribute('href');
    await p.locator('[data-chapter-guide]').click();
    const guide=new URL(p.url());assert.equal(guide.searchParams.get('calendarPage'),'1');
    // Switch language in the actual guide and use its explicit return control.
    language=language==='en'?'zh':'en';
    await p.locator('nav a[href*="lang='+language+'"][href*="chapter='+id+'"]').first().click();
    assert.equal(new URL(p.url()).searchParams.get('lang'),language);
    await p.locator('[data-chapter-return]').click();
    assert.equal(new URL(p.url()).searchParams.get('calendarPage'),'1');
    assert.equal(new URL(p.url()).pathname.split('/').at(-1),id);
    stops.push({id,source,guide:guide.pathname,returnedLanguage:language});
    if(id==='emei')await p.locator('[data-switch-chapter]').click();
  }
  await p.locator('nav a[href$="#nalanda"]').click();assert.equal(new URL(p.url()).hash,'#nalanda');
  await p.locator('[data-calendar-return]').click();
  const back=new URL(p.url());assert.equal(back.pathname,'/world/events');assert.equal(back.searchParams.get('page'),'1');
  assert.equal(back.searchParams.get('lang'),initial);assert.equal(await p.locator('main li a').textContent(),eventTitle);
  traces.push({initial,width,js,stops,returned:back.pathname+back.search,eventTitle});await ctx.close();
 }
 for(const query of ['','?calendarPage=javascript:foo','?calendarPage=1&calendarPage=2','?calendarPage=123456']){
   const html=await(await router.fetch(new Request(origin+'/monastery/earth/chapters'+query),{},{})).text();
   assert.ok(!html.includes('data-calendar-return'));
 }
 await writeFile(process.argv[2],JSON.stringify({scope:'local browser; normal world calendar and Earth route handlers; 21 synthetic event records',traces},null,2)+'\n');
}finally{await browser.close();}
