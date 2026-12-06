// Independent Chromium sessions over a durable local database; no real account or hosted data.
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';

const out=process.argv[2];if(!out)throw Error('Usage: node check-private-reading.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'study-dev-')),origin='https://dharmagate.us',key='mn2:1.1',version='mn2-test',
  source='竹影落在门前。',sourceHash=createHash('sha256').update(source).digest('hex'),note='合成的本人观察';
let allowed=true,db,app;const sessions=new Map([['deviceA','owner'],['deviceB','owner'],['other','other-owner']]);
function mount(){
  db?.close();db=new DatabaseSync(join(dir,'study.db'));
  const identity=createIdentityBoundary({readLegacySession:req=>{
    const id=sessions.get(req.headers.get('cookie')?.replace('dev_session=',''));
    return id&&{user:{id},expires:new Date(Date.now()+3600000).toISOString()};
  },lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
  const privateStudy=createPrivateStudyApplication({enabled:true,db,identity,tenantId:'test',
    resolveCitation:async({versionId,segmentKey})=>allowed&&versionId===version&&segmentKey===key?{segment_id:'dg:'+version+':'+key,source_sha256:sourceHash}:null,
    readStudySegment:async({versionId,segmentKey,savedPosition,sourceSha256})=>({display:allowed,versionId,segmentKey,savedPosition,sourceSha256,
      // Explicit coordinate contract of this synthetic source only.
      codePointOffset:savedPosition,text:source})});
  app=createPublicPortalApplication({privateStudy});
}
mount();
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const privateCalls=[], noteDestinations=new Set();
async function device(session,mobile=false){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1000,height:780},isMobile:mobile,hasTouch:mobile});
  await context.addCookies([{name:'dev_session',value:session,url:origin}]);
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),headers=await req.allHeaders();assert.equal(u.origin,origin);
    if(req.postData()?.includes(note))noteDestinations.add(u.pathname);
    if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const response=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
    if(u.pathname.startsWith('/api/study'))privateCalls.push({path:u.pathname,method:req.method(),status:response?.status});
    if(response)return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    return route.fulfill({status:404,body:''});
  });
  return {context,page:await context.newPage()};
}
try{
  const a=await device('deviceA'),b=await device('deviceB',true),other=await device('other');
  await a.page.goto(origin+'/zh/library');await a.page.getByText('我的私人书签、笔记与阅读位置').click();
  await a.page.locator('#version').fill(version);await a.page.locator('#segment').fill(key);await a.page.locator('#position').fill('3');
  await a.page.locator('#note').fill(note);await a.page.locator('#bookmarked').check();await a.page.locator('#save').click();
  await a.page.getByText(/服务器已返回保存回执/).waitFor();
  mount();
  await b.page.goto(origin+'/study');await b.page.getByRole('button',{name:'载入笔记与阅读位置'}).click();
  assert.equal(await b.page.locator('#position').inputValue(),'3');assert.equal(await b.page.locator('#note').inputValue(),note);
  assert.equal(await b.page.locator('#bookmarked').isChecked(),true);
  const resume=await b.page.getByText('继续上次的阅读位置').getAttribute('href');
  await b.page.getByText('继续上次的阅读位置').click();
  assert.equal(await b.page.locator('#saved-position').innerText(),'在');
  assert.equal(await b.page.locator('article').innerText(),source);
  assert.ok(!b.page.url().includes(note));
  await b.page.screenshot({path:join(out,'restored-position.png')});
  await other.page.goto(origin+'/study');await other.page.getByText('尚无私人书签、笔记或阅读位置。').waitFor();
  assert.equal((await other.page.goto(origin+resume)).status(),404);
  await a.context.addCookies([{name:'dev_session',value:'other',url:origin}]);
  await a.page.locator('#note').fill('旧页面草稿');await a.page.locator('#save').click();
  await a.page.getByText(/当前访问或引用权限不足/).waitFor();assert.equal(await a.page.locator('#note').inputValue(),'');
  assert.equal(db.prepare('SELECT count(*) AS n FROM study_items WHERE owner=?').get('other-owner').n,0);
  // In a running document, exercise return-to-tab checks without navigating or submitting a form.
  const open=await device('deviceA');
  await open.page.goto(origin+'/study');
  await open.page.getByRole('button',{name:'载入笔记与阅读位置'}).click();
  await open.page.locator('#note').fill('合成的未保存草稿');
  async function refocus(status){
    const receipt=open.page.waitForResponse(r=>r.request().method()==='HEAD'&&r.status()===status);
    await open.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await receipt;
  }
  await refocus(200);
  await open.page.locator('main').waitFor();
  assert.equal(await open.page.locator('#note').inputValue(),'合成的未保存草稿');
  await open.page.route('**/study',r=>r.request().method()==='HEAD'?r.abort():r.fallback());
  await open.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await open.page.getByRole('button',{name:'重新核对账号'}).waitFor();
  assert.equal(await open.page.locator('main').isVisible(),false);
  await open.page.unroute('**/study');
  await open.page.getByRole('button',{name:'重新核对账号'}).click();
  await open.page.locator('main').waitFor();
  assert.equal(await open.page.locator('#note').inputValue(),'合成的未保存草稿');
  await open.context.addCookies([{name:'dev_session',value:'other',url:origin}]);
  await refocus(403);
  await open.page.getByText('尚无私人书签、笔记或阅读位置。').waitFor();
  assert.equal(await open.page.locator('#note').inputValue(),'');
  assert.equal(await open.page.getByText(note,{exact:true}).count(),0);
  assert.deepEqual([...noteDestinations],['/api/study/items']);
  sessions.delete('deviceB');assert.equal((await b.page.goto(origin+'/study')).status(),401);
  await b.page.getByText('取消并返回资料库').click();assert.equal(new URL(b.page.url()).pathname,'/zh/library');
  sessions.set('deviceB','owner');await b.page.goto(origin+'/study');await b.page.getByText(note,{exact:true}).waitFor();
  allowed=false;assert.equal((await b.page.goto(origin+resume)).status(),404);
  assert.ok(!(await b.page.locator('main').innerText()).includes(source));
  assert.equal((await db.prepare('SELECT note FROM study_items WHERE owner=?').get('owner')).note,note);
  await writeFile(join(out,'study.json'),JSON.stringify({scope:'two isolated synthetic same-owner browser sessions plus different owner',
    reopenedDatabase:true,positionRestored:3,visibleMarker:'在',otherOwnerRead:404,stalePageWrite:403,cancelledLoginSavedItemPreserved:true,
    sourceWithdrawal:404,refocus:{sameOwnerDraftPreserved:true,networkFailureConcealed:true,retryRecoveredDraft:true,changedOwnerCleared:true},noteDestinations:[...noteDestinations],privateCalls},null,2)+'\n');
}finally{await browser.close();db.close();await rm(dir,{recursive:true,force:true});}
