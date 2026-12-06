import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {practicePaths,pathFeedbackChoices,practiceSupport} from '../../apps/web/src/learning-paths.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const out=process.argv[2];
if(!out)throw Error('Usage: node check-practice-self-assessment.mjs OUTPUT');
await mkdir(out,{recursive:true});
const db=new DatabaseSync(':memory:'),origin='https://dharmagate.us';
const identity=createIdentityBoundary({readLegacySession(request){
  const subject={'dev_session=one':'learner-a','dev_session=two':'learner-b'}[request.headers.get('cookie')];
  return subject?{user:{id:subject},expires:new Date(Date.now()+60000).toISOString()}:null;
},lookupMembership(subjectId,tenantId){return {subjectId,tenantId,role:'member'};}});
const privateStudy=createPrivateStudyApplication({enabled:true,db,identity,tenantId:'development',resolveCitation:async()=>null});
const portal=createPublicPortalApplication(),privatePortal=createPublicPortalApplication({privateStudy});
const {chromium}=createRequire(import.meta.url)('playwright');
const certDir=await mkdtemp(join(tmpdir(),'dg035-tls-')),certPath=join(certDir,'cert.pem'),keyPath=join(certDir,'key.pem');
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyPath,'-out',certPath,
  '-days','1','-subj','/CN=dharmagate.us','-addext','subjectAltName=DNS:dharmagate.us'],{stdio:'ignore'});
let handler=portal,writes=0,oldHeader=false,controlOrigin;
const server=createServer({key:await readFile(keyPath),cert:await readFile(certPath)},async(incoming,outgoing)=>{
  try{
    const url=new URL(incoming.url,origin),headers=incoming.headers;
    assert.equal(url.origin,origin);assert.equal(headers.host,'dharmagate.us');
    const data=[];for await(const chunk of incoming)data.push(chunk);
    if(incoming.method==='POST'){
      writes++;
      if(oldHeader)controlOrigin=headers.origin;
      else {
        assert.equal(headers.origin,origin);assert.equal(headers['sec-fetch-site'],'same-origin');
        assert.equal(headers.referer,origin+'/');
      }
    }
    const res=await handler.fetch(new Request(url,{method:incoming.method,headers,body:data.length?Buffer.concat(data):undefined}))||
      (url.pathname===SITE_NAV_STYLE_PATH?new Response(SITE_NAV_CSS,{headers:{'content-type':'text/css'}}):new Response(null,{status:404}));
    const sent=Object.fromEntries(res.headers);
    if(oldHeader&&incoming.method==='GET'&&url.pathname.startsWith('/study/practice-feedback/'))sent['referrer-policy']='no-referrer';
    outgoing.writeHead(res.status,sent);outgoing.end(Buffer.from(await res.arrayBuffer()));
  }catch(error){console.error(error);outgoing.writeHead(500);outgoing.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address();
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-proxy-server','--host-resolver-rules=MAP dharmagate.us:443 127.0.0.1:'+address.port+', MAP * ~NOTFOUND']});
const evidence=[];
try{
  // Restore only the previous GET response header for this native browser
  // comparison; keep the actual form, submit route, and origin checks identical.
  handler=privatePortal;oldHeader=true;
  const control=await browser.newContext({ignoreHTTPSErrors:true});
  await control.addCookies([{name:'dev_session',value:'one',url:origin}]);
  const sample=await control.newPage();
  await sample.goto(origin+'/study/practice-feedback/read-citation');
  await sample.getByRole('radio',{name:'还不确定'}).check();
  const legacyPost=sample.waitForResponse(r=>r.request().method()==='POST');
  await sample.getByRole('button',{name:'保存我的反馈'}).click();
  assert.equal((await legacyPost).status(),403);assert.equal(controlOrigin,'null');
  await control.close();oldHeader=false;
  for(const touch of [false,true]){
    const ctx=await browser.newContext({hasTouch:touch,ignoreHTTPSErrors:true,viewport:{width:touch?390:1100,height:820}});
    handler=portal;writes=0;
    const page=await ctx.newPage();
    const activate=async element=>{if(touch)await element.tap();else{await element.focus();await element.press('Enter');}};
    const choose=async radio=>{if(touch)await radio.tap();else{await radio.focus();await radio.press('Space');}};
    for(const [i,path] of practicePaths.entries()){
      await page.goto(origin+'/zh/practice');
      await choose(page.locator('#suggestion-'+i));
      const suggestion=page.locator('.suggestion:visible');
      assert.ok((await suggestion.innerText()).includes(path.scope));
      await activate(suggestion.getByRole('link'));
      const detail=page.locator('details').filter({has:page.locator('#practice-path-'+i)});
      assert.ok(await detail.evaluate(d=>d.open));
      await activate(detail.getByRole('link',{name:'跳过练习，直接反思'}));
      assert.equal(await page.evaluate(()=>document.activeElement.id),'practice-path-'+i+'-reflection');
      await choose(detail.getByRole('radio',{name:'不适合我'}));
      assert.ok(await detail.getByRole('radio',{name:'不适合我'}).isChecked());
      const support=page.locator('details.practice-support');
      await activate(support.locator('summary'));
      assert.ok((await support.innerText()).includes(practiceSupport.guidance));
      await activate(detail.getByRole('link',{name:'结束本条路径'}));
      await page.waitForURL(origin+'/zh/practice');
      assert.equal(await page.locator('.practice-paths details[open]').count(),0);
      evidence.push({device:touch?'touch':'keyboard',path:path.id,skip:true,choice:'unsuitable',exit:true,support:true});
    }
    assert.equal(writes,0);
    handler=privatePortal;
    await ctx.addCookies([{name:'dev_session',value:'one',url:origin}]);
    await page.goto(origin+'/zh/practice');
    for(const [i,path] of practicePaths.entries()){
      const detail=page.locator('details').filter({has:page.locator('#practice-path-'+i)});
      await activate(detail.locator('summary'));await activate(detail.getByRole('link',{name:'自愿提交这次练习的反馈'}));
      const starting=writes;
      await activate(page.locator('details summary'));
      assert.ok((await page.locator('details').innerText()).includes(practiceSupport.guidance));
      await activate(page.getByRole('link',{name:'返回学习路径'}));
      assert.equal(writes,starting);
      const summary=detail.locator('summary');
      if(!await detail.evaluate(d=>d.open))await activate(summary);
      await activate(detail.getByRole('link',{name:'自愿提交这次练习的反馈'}));
      const choice=Object.keys(pathFeedbackChoices)[i];
      await choose(page.getByRole('radio',{name:pathFeedbackChoices[choice]}));
      if(i===2)await page.getByRole('textbox').fill('练习让我很难受，我想先停下来。');
      await activate(page.getByRole('button',{name:'保存我的反馈'}));
      await page.getByRole('status').waitFor();assert.ok((await page.locator('main').innerText()).includes(pathFeedbackChoices[choice]));
      if(choice==='unsuitable'){
        await activate(page.locator('details summary'));
        assert.ok((await page.locator('details').innerText()).includes(practiceSupport.guidance));
      }
      const text=await page.locator('main').innerText();
      assert.doesNotMatch(text,/业障|業障|证悟|證悟|功德分|排名|觉悟分/);
      const receipt=page.url();
      await ctx.addCookies([{name:'dev_session',value:'two',url:origin}]);
      assert.equal((await page.goto(receipt)).status(),404);
      await ctx.addCookies([{name:'dev_session',value:'one',url:origin}]);
      await page.goto(origin+'/zh/practice');
      assert.equal(writes,starting+1);
    }
    assert.equal(writes,3);
    await activate(page.locator('details.practice-support summary'));
    await page.locator('.practice-support').scrollIntoViewIfNeeded();
    await page.screenshot({path:join(out,touch?'touch.png':'keyboard.png')});
    await ctx.close();
  }
  const stored=db.prepare('SELECT path,choice,count(*) AS n FROM study_path_feedback GROUP BY path,choice ORDER BY path').all();
  assert.equal(stored.length,3);assert.ok(stored.every(row=>row.n===2));
  await writeFile(join(out,'paths.json'),JSON.stringify({evidence,stored,scope:'Local Chromium with desktop keyboard and touch emulation; two synthetic local account bindings.',
    oldHeaderControl:{origin:controlOrigin,status:403},nativeSubmit:{referrer:'origin only',sameOrigin:true},anonymousWrites:0,privateSkippedWrites:0,privateReceipts:6,otherAccount:404},null,2)+'\n');
  console.log('Three paths × two input modes; scopes, skip/focus, exit, public self-assessment, distress guidance, six voluntary private receipts and account isolation verified.');
}finally{
  await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  db.close();await rm(certDir,{recursive:true,force:true});
}
