// Reduced-motion browser sessions over a local study application and the recovered campus routes.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const output=process.argv[2];if(!output)throw Error('Usage: node check-private-world-route.mjs OUTPUT_DIR');
await mkdir(output,{recursive:true});const dir=await mkdtemp(join(tmpdir(),'dev-route-')),origin='https://dharmagate.us';
const accounts=new Map([['browserA','same-dev-owner'],['browserB','same-dev-owner'],['other','other-dev-owner']]);
const identity=createIdentityBoundary({readLegacySession:req=>{
  const id=accounts.get(req.headers.get('cookie')?.replace('dev=',''));
  return id&&{user:{id},expires:new Date(Date.now()+600000).toISOString()};
},lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
let app,db;
function reopen(){
  db?.close();db=new DatabaseSync(join(dir,'study.db'));
  const privateStudy=createPrivateStudyApplication({enabled:true,db,identity,tenantId:'test',worldRoutes:true,resolveCitation:()=>null});
  const portal=createPublicPortalApplication({privateStudy});
  app=createMonasteryEntry({async fetch(request){return await portal.fetch(request)||new Response(null,{status:404});}},{enabled:true});
}
reopen();
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
async function device(session,width){
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width,height:820}});
  await context.addCookies([{name:'dev',value:session,url:origin}]);
  await context.route('**/*',async route=>{
    const r=route.request(),headers=await r.allHeaders();assert.equal(new URL(r.url()).origin,origin);
    if(r.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const result=await app.fetch(new Request(r.url(),{method:r.method(),headers,body:r.postData()??undefined}),{});
    await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  });
  const p=await context.newPage();await p.goto(origin+'/study');await p.getByText('我的场景路线',{exact:true}).click();return p;
}
try{
  const a=await device('browserA',1000);
  await a.locator('[name=stop1]').selectOption('gallery');await a.locator('[name=stop2]').selectOption('cell');
  await a.locator('[name=reflection]').fill('仅本账号的合成观察');
  await a.getByText('保存到私人书房',{exact:true}).click();await a.locator('ol li').nth(1).waitFor();
  reopen();const b=await device('browserB',390),other=await device('other',390);
  assert.deepEqual(await b.locator('select').evaluateAll(e=>e.map(s=>s.value)),['gallery','cell','']);
  assert.equal(await b.locator('textarea').inputValue(),'仅本账号的合成观察');
  assert.equal(await other.locator('textarea').inputValue(),'');assert.equal(await other.locator('ol li').count(),0);
  assert.ok(await b.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
  await b.locator('main').screenshot({path:join(output,'private-route.png')});
  await b.locator('ol li').nth(1).getByText('阅读停点资料').click();
  assert.equal(new URL(b.url()).searchParams.get('stop'),'4');
  await b.getByRole('heading',{name:/示例僧房/}).first().waitFor();
  const readingUrl=new URL(b.url());
  assert.equal(readingUrl.searchParams.get('from'),'saved-route');
  assert.doesNotMatch(b.url(),/same-dev-owner|browserB|%E4%BB%85/);
  await b.getByRole('link',{name:'English',exact:true}).click();
  await b.getByRole('link',{name:'Cell gallery',exact:true}).click();
  await b.getByRole('heading',{name:'Cell gallery',exact:true}).waitFor();
  await b.getByText('Return to my saved route').click();
  assert.equal(await b.locator('li:target').getAttribute('id'),'saved-cell');
  await b.locator('li:target').getByText('写下反思').click();
  assert.equal(await b.locator('textarea:target').inputValue(),'仅本账号的合成观察');
  await b.locator('ol li').first().getByText('阅读停点资料').click();
  await b.getByText('写下私人反思').click();
  assert.equal(await b.locator('textarea:target').inputValue(),'仅本账号的合成观察');
  await b.getByText('清除这条路线').click();
  await b.getByText('清除这条路线',{exact:true}).click();
  assert.equal(await b.locator('textarea').inputValue(),'仅本账号的合成观察');
  await b.getByText('清除这条路线',{exact:true}).click();await b.getByText('确认清除路线和反思').click();
  await b.getByText('尚未收藏路线。').waitFor();
  await a.getByText('保存到私人书房',{exact:true}).click();
  await a.getByText('重新读取我的路线').click();
  await a.getByText('尚未收藏路线。').waitFor();assert.equal(await a.locator('textarea').inputValue(),'');
  await a.getByText('退出到那烂陀校园').click();assert.match(new URL(a.url()).pathname,/DG-28\/campus$/);
  await writeFile(join(output,'world-route.json'),JSON.stringify({input:'three local synthetic sessions, file SQLite, no real accounts',scene:'DG-28/campus',stops:['gallery','cell'],
    restoredAfterReopen:true,isolatedAccount:true,selectedTextStop:4,reducedMotion:true,translatedReaderReturnedToSavedStop:true,reflectionReturn:true,clearCancelled:true,staleDeviceCouldNotRestoreClear:true,clearedAcrossSessions:true,exit:new URL(a.url()).pathname},null,2)+'\n');
}finally{await browser.close();db.close();await rm(dir,{recursive:true,force:true});}
