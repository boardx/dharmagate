// Run with Node 22.13+, Playwright and Chromium. All accounts and sessions are synthetic.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {chromium}=require('playwright');
async function main(){
  const {openChantReceiptStore}=await import('./chant-receipt-store.mjs');
  const {createPracticeApplication}=await import('../../apps/web/src/practice/application.mjs');
  const {emptyState,CHANT_STORAGE_KEY}=await import('../../apps/web/src/chant/model.mjs');
  const dir=await mkdtemp(join(tmpdir(),'chant-receipt-test-')),filename=join(dir,'dev.sqlite');
  const actorOf=req=>/^fixture=(dev-a|dev-b)$/.exec(req.headers.get('cookie')||'')?.[1];
  const options={authorize(req,group){const actor=actorOf(req);return ['g1','g2'].includes(group)?actor:null}};
  let store=openChantReceiptStore(filename,options),writes=0,drop='after',origin;
  const app=createPracticeApplication({chantCommunity:{async fetch(req){
    const url=new URL(req.url),actor=actorOf(req);
    if(url.pathname==='/api/chant/live'&&actor){
      const group={id:url.searchParams.get('group')||'g1',name:'开发组',description:'开发记录',rawGroups:0,voices:0,members:[{id:actor,name:actor,role:'owner'}]};
      return Response.json({user:{id:actor,name:actor},group,groups:[{...group,member_count:1}],project:{rawGroups:0,voices:0},target:1000000000000,serverTime:Date.now(),capabilities:{recordReceipts:'chant-record-receipts-v1'}});
    }
    return store.fetch(req);
  }}});
  function truncateResponse(out){
    out.writeHead(200,{'content-type':'application/json','content-length':'100'});
    out.write('{',()=>out.destroy());
  }
  const server=createServer(async (incoming,outgoing)=>{
    try {
      const parts=[];for await(const part of incoming)parts.push(part);
      const req=new Request(origin+incoming.url,{method:incoming.method,headers:incoming.headers,...(parts.length?{body:Buffer.concat(parts)}:{})});
      if(req.method==='POST'){writes++;if(drop==='before'){drop='';truncateResponse(outgoing);return}}
      const result=await app.fetch(req)||new Response(null,{status:404});
      if(req.method==='POST'&&drop==='after'){drop='';truncateResponse(outgoing);return}
      outgoing.writeHead(result.status,Object.fromEntries(result.headers));outgoing.end(Buffer.from(await result.arrayBuffer()));
    }catch(error){outgoing.writeHead(500);outgoing.end(String(error))}
  });
  let browser;
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
    const context=await browser.newContext({viewport:{width:390,height:844}});
    await context.addCookies([{name:'fixture',value:'dev-a',url:origin}]);
    const page=await context.newPage(),state=emptyState();
    page.setDefaultTimeout(10000);
    if(process.env.CHANT_TEST_DEBUG){page.on('pageerror',console.error);page.on('console',m=>console.error(m.text()));page.on('response',r=>console.error(r.status(),r.url()))}
    const row={id:'synthetic-one',rawGroups:2,groupSize:10,ruleVersion:'ten-v1',startedAt:1700000000000,endedAt:1700000003000,timerEnabled:true,elapsedSeconds:3,minutes:1,outcome:'ended'};
    state.records=[row,{...row,id:'synthetic-two'}];
    await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:CHANT_STORAGE_KEY,state});
    await page.goto(origin+'/practice/chant?view=community&group=g1');
    const selected=id=>page.locator('#chant-upload-rows input[value="'+id+'"]');
    const status=async text=>{try{await page.waitForFunction(t=>document.querySelector('#chant-community-status')?.textContent.includes(t),text)}catch(error){throw Error(text+' / '+await page.locator('#chant-community-status').innerText(),{cause:error})}};
    await selected(row.id).waitFor();assert.equal(await selected(row.id).isChecked(),false);
    await selected(row.id).check();await page.click('#chant-group-upload');await status('提交回执未确认');
    assert.equal(writes,1);store.close();store=openChantReceiptStore(filename,options);
    await page.reload();await selected(row.id).check();await page.click('#chant-group-check');await status('已有回执 1');assert.equal(writes,1);
    await page.click('#chant-group-upload');await status('已有回执 1');assert.equal(writes,1);
    await selected(row.id).uncheck();await selected('synthetic-two').check();await page.click('#chant-group-check');await status('尚未关联 1');
    drop='before';await page.click('#chant-group-upload');await status('提交回执未确认');await page.click('#chant-group-check');await status('尚未关联 1');assert.equal(writes,2);
    await page.click('#chant-group-upload');await status('本次新增关联 1');assert.equal(writes,3);
    await selected(row.id).check();await page.click('#chant-group-upload');await status('已有回执 2');assert.equal(writes,3);
    async function call(actor,group,id,body,overrides={}){
      const path='/api/chant/groups/'+group+'/records'+(body?'':'/'+id+'/receipt');
      return fetch(origin+path,{method:body?'POST':'GET',headers:{cookie:'fixture='+actor,'X-DG-Chant-Account':actor,'X-DG-Chant':'1',origin,...overrides},...(body?{body:JSON.stringify(body)}:{})});
    }
    const repeated=await Promise.all(Array.from({length:6},()=>call('dev-a','g2',null,row).then(r=>r.json())));
    assert.equal(repeated.filter(x=>x.allocated).length,1);assert.equal(repeated.filter(x=>x.added).length,0);
    assert.equal((await (await call('dev-b','g1',row.id)).json()).digest,null);
    assert.equal((await call('dev-a','g1',null,{...row,rawGroups:3})).status,409);
    assert.equal((await call('dev-a','g1',null,row,{origin:'https://elsewhere.invalid'})).status,403);
    assert.equal((await call('dev-a','g1',row.id,null,{'X-DG-Chant-Account':'dev-b'})).status,409);
    assert.equal((await call('dev-a','removed',row.id)).status,403);
    console.log(JSON.stringify({development:true,viewport:'390x844 Chromium',fixture:'two synthetic records, two accounts, two groups',lostAfterCommit:'read-only recovery after SQLite reopen and page reload',lostBeforeCommit:'absent receipt, explicit retry',parallelLinks:6,newLinks:1,newAccountRecordsOnSecondGroup:0,checked:['unselected row','two selected confirmed without POST','identity switch','cross-origin','membership denied','conflict']}));
  }finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));store.close();await rm(dir,{recursive:true,force:true})}
}
main().catch(error=>{console.error(error);process.exitCode=1});
