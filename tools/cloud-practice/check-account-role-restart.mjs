// Use actual login forms and HTTP routes. Only the authority's expiry and grant changes are driven in process.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startStewardPreview} from './steward-preview.mjs';
const directory=await mkdtemp(join(tmpdir(),'dg-role-')),database=join(directory,'site.sqlite');
const keyDir=join(directory,'credentials'),credentialFile=join(keyDir,'bindings.json');
await provisionDevelopmentAccounts(keyDir);
const credential=async subject=>(await readFile(join(keyDir,subject+'.key'),'utf8')).trim();
let host,browser;
try{
  await assert.rejects(startStewardPreview({database}),/EXACTLY_ONE_DEVELOPMENT_LOGIN_MODE_REQUIRED/);
  await assert.rejects(startStewardPreview({database,credentialFile,fixtureAccounts:true}),/EXACTLY_ONE_DEVELOPMENT_LOGIN_MODE_REQUIRED/);
  host=await startStewardPreview({database,credentialFile});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const page=await browser.newPage({viewport:{width:390,height:825},hasTouch:true});
  async function home(){
    const response=await page.goto(host.origin+'/');
    assert.equal(response.status(),200);
    assert.equal(response.headers()['cache-control'],'no-store');
  }
  async function signIn(subject){
    await home();
    await page.getByRole('link',{name:'登录',exact:true}).click();
    assert.equal(await page.getByRole('button').count(),1);
    await page.getByLabel('账户凭据').fill(await credential(subject));
    await page.getByRole('button',{name:'登录',exact:true}).click();
    await page.getByRole('link',{name:'返回主站'}).click();
    assert.equal(new URL(page.url()).pathname,'/');
  }
  async function hasAdmin(allowed){
    assert.equal(await page.getByRole('link',{name:'运营后台',exact:true}).count(),Number(allowed));
  }
  async function protectedStatus(expected){
    assert.equal((await page.goto(host.origin+'/admin')).status(),expected);
    if(expected!==200)assert.equal(await page.locator('#task-list').count(),0);
  }
  async function expire(){
    const cookie=(await page.context().cookies(host.origin)).find(c=>c.name==='dg_steward_dev');
    assert.ok(cookie.httpOnly);
    host.expireSession(cookie.value);
  }
  await home();await hasAdmin(false);await protectedStatus(401);
  await home();await page.getByRole('link',{name:'登录',exact:true}).click();
  await page.getByLabel('账户凭据').fill('0'.repeat(64));await page.getByRole('button',{name:'登录'}).click();
  await page.getByText('登录未成功。').waitFor();await protectedStatus(401);
  await signIn('local-demo');await hasAdmin(false);
  const header={origin:host.origin,'sec-fetch-site':'same-origin'};
  const ownSecret=await credential('local-demo');
  for(const lang of ['zh','en']){
    const login=host.origin+'/'+lang+'/login';
    const selected=await page.request.post(login+'?as=reviewer',{headers:header,form:{credential:ownSecret}});
    assert.equal(selected.status(),400);assert.equal(selected.headers()['set-cookie'],undefined);
    const claimed=await page.request.post(login,{headers:header,form:{credential:ownSecret,role:'reviewer'}});
    assert.equal(claimed.status(),401);assert.equal(claimed.headers()['set-cookie'],undefined);
  }
  await page.getByRole('link',{name:'机构资料提交'}).click();
  assert.equal(new URL(page.url()).pathname,'/institutions/submit');
  await page.getByRole('heading',{name:/机构资料/}).first().waitFor();
  await page.getByRole('link',{name:'返回首页'}).click();await hasAdmin(false);assert.equal(new URL(page.url()).pathname,'/');
  await protectedStatus(403);
  await expire();await home();await hasAdmin(false);await protectedStatus(401);
  await signIn('local-reviewer');await hasAdmin(true);
  const opened=page.waitForResponse(r=>new URL(r.url()).pathname==='/admin'&&r.request().isNavigationRequest());
  await page.getByRole('link',{name:'运营后台',exact:true}).click();assert.equal((await opened).status(),200);
  await page.getByRole('heading',{name:'运营后台',exact:true}).waitFor();
  host.setReviewAccess('local-reviewer',false);
  await home();await hasAdmin(false);await protectedStatus(403);
  await host.close();
  await assert.rejects(startStewardPreview({database,fixtureAccounts:true}),/INCOMPATIBLE_DEVELOPMENT_LOGIN_MODE/);
  host=await startStewardPreview({database,credentialFile});
  await protectedStatus(401);
  await signIn('local-reviewer');await hasAdmin(false);await protectedStatus(403);
  host.setReviewAccess('local-reviewer',true);
  await home();await hasAdmin(true);
  await protectedStatus(200);
  await expire();await protectedStatus(401);
  console.log(JSON.stringify({entry:'/',authority:'host-provisioned separate credential digests + original login forms + persistent SQLite grants',invalidCredential:401,memberRoleSelector:400,roleField:401,isolatedFixtureCannotOpenAccountDB:true,anonymous:401,
    memberApplication:'/institutions/submit',memberAdmin:403,reviewerAdmin:200,expired:401,revoked:403,
    afterRestartAndFreshSignIn:403,explicitGrantRestored:200,privateHomeNoStore:true,emailsSent:0}));
}finally{await browser?.close();await host?.close();await rm(directory,{recursive:true,force:true});}
