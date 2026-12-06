const {chromium} = require('playwright'), assert=require('node:assert/strict'), fs=require('node:fs');
(async()=>{
const root=require('node:path').resolve(__dirname,'../..')+'/', client=fs.readFileSync(root+'apps/web/src/earth/globe-preview-client.mjs','utf8');
const {sites:records}=await import(root+'apps/web/src/earth/site-directory-data.mjs');
const pos=[[0,0],[1,1],[80,40]]; // synthetic projection fixture, never a source of real geography
const sites=['DG-01','DG-02','DG-28'].map(id=>records.find(record=>record.id===id)).map((item,i)=>({...item,position:{longitude:pos[i][0],latitude:pos[i][1]}}));
const sample={id:'DG-01',name:'Synthetic gate',anchor:sites[0].position,label:'Fixture',defaultPoint:'huazang',
 childPoints:['baoguo','wannian','huazang'].map((id,i)=>({id,label:id,description:'Synthetic stops',anchor:{longitude:i,latitude:i}})),sources:[],gate:{}};
const ids=new Set(Array.from(client.matchAll(/\$\('([\w-]+)'\)/g),m=>m[1]));
for(const id of ['data','search','sites','count','flat-map','flat-map-svg','sample-title','selection','sample','sample-enter','sample-exit','sample-return'])ids.delete(id);
const empty=[...ids].map(id=>'<div id="'+id+'"></div>').join('');
const shell='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><input id="search"><p id="count"></p><div id="flat-map"><svg id="flat-map-svg" viewBox="0 0 720 360"></svg></div><section id="selection" hidden></section><ul id="sites"></ul><section id="sample" hidden><h3 id="sample-title"></h3><button id="sample-enter"></button><button id="sample-exit"></button><button id="sample-return"></button></section>'+empty+'<script type="application/json" id="data">'+JSON.stringify({sites,samples:[sample]})+'</script><script src="/preview/actual-client.js"></script></body></html>';

const {startStewardPreview}=await import(root+'tools/cloud-practice/steward-preview.mjs');
const {DatabaseSync}=require('node:sqlite'),os=require('node:os'),pathModule=require('node:path');
const dir=fs.mkdtempSync(pathModule.join(os.tmpdir(),'dg-steward-browser-'));
const database=pathModule.join(dir,'applications.sqlite'),preview=await startStewardPreview({fixtureAccounts:true,database});const db=new DatabaseSync(database);const origin=preview.origin;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
try{
for(const [site,lang] of [['DG-01','zh'],['DG-28','en']]){
 const context=await browser.newContext({viewport:{width:320,height:750},hasTouch:true}),page=await context.newPage();
 page.setDefaultTimeout(10000);
 async function act(p,el){await el.waitFor();for(let i=0;i<200;i++){if(await el.evaluate(x=>x===document.activeElement))break;await p.keyboard.press('Tab');}assert(await el.evaluate(x=>x===document.activeElement));await p.keyboard.press('Enter');}
 await context.route('**/preview/globe?**',r=>r.fulfill({contentType:'text/html',body:shell}));
 await context.route('**/preview/actual-client.js',r=>r.fulfill({contentType:'text/javascript',body:client}));
 if(site==='DG-28'){
 await page.goto(origin+'/monastery/earth?q='+site+'&lang='+lang);await act(page,page.locator('#'+site+' a[data-site-archive]'));await act(page,page.locator('a[data-steward-site="'+site+'"]'));
 await page.waitForURL('**/steward?**');assert.equal(new URL(page.url()).searchParams.get('q'),site);
 }
 await page.goto(origin+'/preview/globe?lang='+lang);
 const mark=page.locator('[data-origin-site="'+site+'"]');await act(page,mark);
 const cluster=page.locator('#earth-cluster-sites [data-site="'+site+'"]');
 if(await cluster.isVisible())await act(page,cluster);
 const apply=page.locator('#selection a[data-steward-site="'+site+'"]');
 await act(page,apply);await page.waitForURL('**/steward?**');
 const mapReturn=new URL(await page.locator('[data-map-return]').getAttribute('href'),origin);
 assert.equal(mapReturn.pathname,'/preview/globe');assert.equal(mapReturn.searchParams.get('site'),site);
 assert.equal(mapReturn.searchParams.get('lang'),lang);assert.equal(mapReturn.searchParams.get('focus'),'marker');
 assert.match(mapReturn.searchParams.get('mapState'),/^[a-f0-9]{24}$/);
 if(site==='DG-01')assert.equal(mapReturn.searchParams.get('point'),'huazang');
 // The service canonicalizes the query order and preserves only recognized return state.
 const path=await page.locator('main').getAttribute('data-path');
 const opened=context.waitForEvent('page');await act(page,page.locator('a[target=_blank]'));const login=await opened;await act(login,login.locator('button').first());await login.waitForSelector('p');await login.close();
 await page.waitForSelector('textarea');assert((await page.locator('main').innerText()).includes(site));

 const field=page.locator('textarea'),button=page.locator('form button'),statement='Private draft for '+site+' with maintenance notes.';
 const loginAs=async(as,session=context)=>{
   const response=await session.request.post(origin+'/en/login?as='+as,{headers:{origin,'sec-fetch-site':'same-origin'}});
   assert.equal(response.status(),200);
 };
 const readStatement=async value=>page.waitForFunction(v=>document.querySelector('textarea')?.value===v,value);
 const stored=()=>page.waitForFunction(()=>Object.keys(sessionStorage).some(k=>k.startsWith('dg.steward.')));
 await field.tap();assert(await field.evaluate(el=>el===document.activeElement));
 assert(await page.locator('#limits').isVisible());await field.fill(statement);await stored();
 assert(!(await page.evaluate(()=>JSON.stringify(sessionStorage))).includes(statement));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const other=path.replace(site,'DG-03');
 await page.goto(origin+other);await readStatement('');
 await field.fill('Separate notes about the third site.');
 await page.waitForFunction(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('dg.steward.')).length===2);
 await page.goto(origin+path);await readStatement(statement);
 await context.clearCookies();await button.tap();await page.waitForSelector('a[target=_blank]');assert.equal(await field.count(),0);
 await loginAs('second');await page.goto(origin+path);await readStatement('');
 assert(!(await page.content()).includes(statement));
 await loginAs('primary');await page.goto(origin+path);await readStatement(statement);
 // A local SQLite fault exercises the real service-error response and a fresh retry.
 db.exec("CREATE TRIGGER fail_test_write BEFORE INSERT ON dg_ops_tasks BEGIN SELECT RAISE(ABORT,'test failure'); END;");
 try{
   await button.tap();await page.waitForSelector('[role=alert]');await readStatement(statement);
   assert.equal(await button.isDisabled(),false);assert(await page.locator('#limits').isVisible());
 }finally{db.exec('DROP TRIGGER fail_test_write');}
 // Hold one form write so a second activation arrives before the response.
 let release,entered,posts=0;
 const hold=new Promise(resolve=>{release=resolve;}),inFlight=new Promise(resolve=>{entered=resolve;});
 await page.route('**/sites/'+site+'/steward?**',async route=>{
   if(route.request().method()==='POST'){posts++;entered();await hold;}
   await route.continue();
 });
 await page.evaluate(()=>{
   const form=document.querySelector('form');
   form.addEventListener('submit',()=>{
     window.observedStewardLock={disabled:form.querySelector('button').disabled,busy:form.getAttribute('aria-busy')};
     form.requestSubmit();
   },{once:true});
 });
 const activation=lang==='en'?button.tap({noWaitAfter:true}):act(page,button);
 await inFlight;
 assert.deepEqual(await page.evaluate(()=>window.observedStewardLock),{disabled:true,busy:'true'});
 release();await activation;await page.waitForSelector('main > [role=status]');assert.equal(posts,1);
 const row=db.prepare("SELECT id,revision FROM dg_ops_tasks WHERE json_extract(payload,'$.siteId')=?").get(site);
 assert.equal(row.revision,1);
 const reviewer=await browser.newContext();await loginAs('reviewer',reviewer);
 const choice=lang==='en'?'rejected':'approved';
 const decision=await reviewer.request.post(origin+'/api/operations/stewards/'+row.id+'/review',{headers:{origin,'sec-fetch-site':'same-origin','x-dg-operations':'1'},data:{status:choice,expectedRevision:1,requestId:'review-'+site}});
 assert.equal(decision.status(),200);await reviewer.close();
 await page.reload();const shown=lang==='en'?'Your application was not approved.':'你的申请已通过。';
 assert.equal(await page.locator('main > [role=status]').innerText(),shown);
 await page.locator('main a').first().tap();await page.waitForURL('**/sites/'+site+'?**');await page.goBack();
 await page.waitForFunction(expected=>document.querySelector('main > [role=status]')?.textContent===expected,shown);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log(site,lang,'320px',shown);
 await context.close();
}
}finally{await browser.close();await preview.close();db.close();fs.rmSync(dir,{recursive:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
