// Loopback browser drill using two independent sessions of one synthetic owner, plus a separate owner.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';

const output=process.argv[2];assert.ok(output,'Expected output directory');await mkdir(output,{recursive:true});
const temp=await mkdtemp(join(tmpdir(),'garden-')),origin='https://dharmagate.us';
const users=new Map([['first','owner-a'],['second','owner-a'],['other','owner-b']]);
const identity=createIdentityBoundary({readLegacySession:r=>{
  const id=users.get(r.headers.get('cookie')?.slice(4));return id&&{user:{id},expires:new Date(Date.now()+120000).toISOString()};
},lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
let db,portal;
function reopen(){
  db?.close();db=new DatabaseSync(join(temp,'study.sqlite'));
  portal=createPublicPortalApplication({privateStudy:createPrivateStudyApplication({enabled:true,privateGarden:true,worldRoutes:true,db,identity,tenantId:'local',resolveCitation:()=>null})});
}
reopen();
const server=createServer(async(req,res)=>{
  try{
    const headers=new Headers(req.headers);if(headers.get('origin')===local)headers.set('origin',origin);
    const init={method:req.method,headers};if(req.method==='POST'){init.body=req;init.duplex='half';}
    const r=await portal.fetch(new Request(new URL(req.url,origin),init));
    if(!r){res.writeHead(404).end();return;}
    res.writeHead(r.status,Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const local='http://127.0.0.1:'+server.address().port;
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const secondBrowser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
async function device(session,width,motion,driver=browser){
  const c=await driver.newContext({viewport:{width,height:760},hasTouch:width<500,javaScriptEnabled:driver!==secondBrowser,reducedMotion:motion});
  await c.addCookies([{url:local,name:'dev',value:session}]);await c.route(u=>u.origin!==local,r=>r.abort());
  const p=await c.newPage();await p.goto(local+'/study');await p.getByRole('link',{name:'我的私密园景'}).click();return p;
}
try{
  const a=await device('first',1000,'no-preference');
  const chosen={left:'pine',middle:'pool',right:'stone',theme:'night',motion:'breeze'};
  for(const [key,value] of Object.entries(chosen))await a.locator('[name='+key+']').selectOption(value);
  await a.getByRole('button',{name:'保存园景'}).click();await a.locator('.night .pine').waitFor();
  assert.equal(await a.locator('.pine').evaluate(e=>getComputedStyle(e).animationName),'sway');
  await a.getByRole('link',{name:'进入三维园景'}).click();
  const view=a.locator('svg.south');
  await view.waitFor();
  const mesh=await view.locator('polygon').evaluateAll(nodes=>nodes.map(n=>[n.classList.value,n.getAttribute('points')]));
  assert.ok(mesh.length>50);
  assert.equal(await view.locator('.facet-water').evaluate(e=>getComputedStyle(e).animationName),'garden-ripple');
  await a.locator('#garden-south').press('ArrowRight');
  assert.ok(await a.locator('svg.west').isVisible());
  assert.notEqual(await a.locator('svg.west .facet-pine').first().getAttribute('points'),await view.locator('.facet-pine').first().getAttribute('points'));
  await a.locator('main').screenshot({path:join(output,'desktop-west.png')});
  await a.getByRole('link',{name:'我的场景路线'}).click();
  await a.getByRole('link',{name:'进入我的三维园景'}).click();
  await a.getByRole('link',{name:'返回园景布置'}).click();
  reopen();
  const b=await device('second',390,'reduce',secondBrowser),other=await device('other',390,'reduce');
  for(const [key,value] of Object.entries(chosen))assert.equal(await b.locator('[name='+key+']').inputValue(),value);
  assert.equal(await b.locator('.pine').evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.equal(await b.locator('figcaption').innerText(),'夜间 · 西侧：松树，中央：水池，东侧：山石');
  await b.locator('main').screenshot({path:join(output,'private-night.png')});
  assert.equal(await other.locator('select[name=theme]').inputValue(),'day');
  assert.equal(await other.locator('.bed .empty').count(),3);
  await b.getByRole('link',{name:'进入三维园景'}).tap();
  await b.locator('svg.south').waitFor();
  assert.deepEqual(await b.locator('svg.south polygon').evaluateAll(nodes=>nodes.map(n=>[n.classList.value,n.getAttribute('points')])),mesh);
  await b.getByText('东侧',{exact:true}).tap();assert.ok(await b.locator('svg.east').isVisible());
  assert.equal(await b.locator('svg.east .facet-water').evaluate(e=>getComputedStyle(e).animationName),'none');
  await b.locator('main').screenshot({path:join(output,'mobile-east.png')});
  await other.getByRole('link',{name:'进入三维园景'}).tap();await other.locator('svg.south').waitFor();assert.equal(await other.locator('svg.south polygon').count(),1);
  await b.getByRole('link',{name:'返回园景布置'}).tap();
  await b.getByText('清除布置',{exact:true}).click();await b.getByRole('button',{name:'确认清除园景'}).click();await b.locator('.day').waitFor();
  await a.reload();assert.equal(await a.locator('.bed .empty').count(),3);
  await a.getByRole('link',{name:'进入三维园景'}).click();
  await a.locator('svg.south').waitFor();
  assert.equal(await a.locator('svg.south polygon').count(),1);
  const guest=await browser.newContext();
  const response=await guest.request.get(local+'/study/garden?view=scene');
  assert.equal(response.status(),401);assert.doesNotMatch(await response.text(),/<polygon/);
  await guest.close();
  await writeFile(join(output,'garden.json'),JSON.stringify({scope:'two Chromium processes, local server, three local sessions, injected owner identities and anonymous request, SQLite reopened',facets:mesh.length,projectionMatchedAcrossProcesses:true,views:['south','west','east'],mobileScripts:false,layout:chosen,restored:true,otherOwnerSawDefault:true,reducedMotion:'none',clearedAcrossSessions:true},null,2)+'\n');
}finally{await secondBrowser.close();await browser.close();await new Promise(ok=>server.close(ok));db.close();await rm(temp,{recursive:true,force:true});}
