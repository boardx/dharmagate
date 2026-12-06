import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startStewardPreview} from './steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
const dir=await mkdtemp(join(tmpdir(),'admin-recovery-')),database=join(dir,'site.sqlite'),keys=join(dir,'keys');
let host,browser,db;
try{
  await provisionDevelopmentAccounts(keys);
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database);
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const reviewer=await browser.newPage(),member=await browser.newPage({viewport:{width:390,height:825}});
  const origin=host.origin;
  async function login(page,subject){
    await page.getByLabel('账户凭据').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByText('已登录。',{exact:false}).waitFor();
  }
  for(const [page,subject] of [[reviewer,'local-reviewer'],[member,'local-demo']]){
    await page.goto(origin);await page.getByRole('link',{name:'登录',exact:true}).click();await login(page,subject);
    await page.getByRole('link',{name:'返回主站'}).click();
  }
  assert.equal(await member.getByRole('link',{name:'运营后台'}).count(),0);
  await reviewer.getByRole('link',{name:'运营后台'}).click();
  const modules=await reviewer.getByRole('navigation',{name:'运营模块'}).getByRole('link').evaluateAll(nodes=>nodes.map(n=>({title:n.textContent,path:n.pathname})));
  for(const {title,path} of modules){
    const response=reviewer.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().isNavigationRequest());
    await reviewer.getByRole('link',{name:title,exact:true}).click();assert.equal((await response).status(),200);
    await reviewer.locator('main h1').waitFor();await reviewer.goto(origin+'/admin');
  }
  const site='DG-28',sitePath='/monastery/earth/sites/'+site,queue='/admin/stewards';
  await reviewer.getByRole('link',{name:'道场主理人审核队列'}).click();
  async function pickSite(){
    await reviewer.locator('select[name=site]').selectOption(site);
    await reviewer.getByRole('button',{name:'打开队列'}).click();
    await reviewer.locator('#queue-private:not([hidden])').waitFor();
  }
  await pickSite();
  const editor=reviewer.getByRole('link',{name:'审阅此地点的资料校正'});
  assert.equal(await editor.count(),0);
  assert.equal((await member.goto(origin+sitePath+'/record-edits')).status(),403);
  await member.goto(origin+sitePath+'/steward?lang=en');
  await member.getByLabel('Application statement').fill('I can check the reference for this isolated local development record.');
  await member.getByRole('button',{name:'Submit application'}).click();
  await member.getByRole('link',{name:/Return to|Back to/}).first().waitFor();
  await reviewer.goto(origin+queue+'?site='+site+'&lang=en');
  await reviewer.getByRole('button',{name:'Approve',exact:true}).click();
  await reviewer.getByRole('link',{name:'View the final decision'}).waitFor();
  await member.goto(origin+sitePath);await member.locator('a[href$="/record-edits"]').click();
  await member.getByLabel('中文介绍').fill('本地开发待审资料。');
  await member.getByLabel('English introduction').fill('Local development draft.');
  await member.getByRole('button',{name:'提交校正'}).click();await member.getByText('待另一名运营审核员审阅。').waitFor();
  await reviewer.goto(origin+'/admin');await reviewer.getByRole('link',{name:'道场主理人审核队列'}).click();await pickSite();
  await editor.click();await reviewer.getByLabel('审阅理由').waitFor();
  assert.equal(await reviewer.getByRole('button',{name:'审核采用'}).count(),1);
  assert.equal(await reviewer.getByText('本地开发待审资料。',{exact:true}).count(),1);
  const editorPath=sitePath+'/record-edits';
  const editorCookie=(await reviewer.context().cookies()).find(c=>c.name==='dg_steward_dev');
  host.expireSession(editorCookie.value);
  assert.equal((await reviewer.reload()).status(),401);
  const editorLogin=reviewer.waitForEvent('popup');
  await reviewer.getByRole('link',{name:'登录',exact:true}).click();
  const loginTab=await editorLogin;await login(loginTab,'local-reviewer');await loginTab.close();
  await reviewer.getByLabel('审阅理由').waitFor();assert.equal(reviewer.url(),origin+editorPath);
  await reviewer.context().setOffline(true);
  await reviewer.getByRole('button',{name:'重新连接'}).waitFor({timeout:30000});
  assert.equal(await reviewer.getByText('本地开发待审资料。',{exact:true}).isVisible(),false);
  await reviewer.context().setOffline(false);
  await reviewer.getByRole('button',{name:'重新连接'}).click();
  await reviewer.getByLabel('审阅理由').waitFor();
  db.exec('ALTER TABLE dg_site_proposal_sources RENAME TO unavailable_editor_sources');
  try{
    assert.equal((await reviewer.request.head(origin+editorPath)).status(),503);
    assert.equal((await reviewer.reload()).status(),503);
    assert.equal(await reviewer.locator('[name=reason]').count(),0);
  }finally{db.exec('ALTER TABLE unavailable_editor_sources RENAME TO dg_site_proposal_sources');}
  await reviewer.getByRole('link',{name:'重新读取'}).click();
  await reviewer.getByLabel('审阅理由').waitFor();
  await reviewer.getByRole('link',{name:'返回此地点的审核队列'}).click();
  assert.equal(reviewer.url(),origin+queue+'?site='+site);
  const deep='/admin/waymarks?site='+site;
  await reviewer.goto(origin+deep);
  const cookie=(await reviewer.context().cookies()).find(c=>c.name==='dg_steward_dev');
  host.expireSession(cookie.value);
  assert.equal((await reviewer.reload()).status(),401);
  const popup=reviewer.waitForEvent('popup');await reviewer.getByRole('link',{name:'前往登录'}).click();
  const auth=await popup;await login(auth,'local-reviewer');await auth.close();
  await reviewer.getByRole('link',{name:'重新读取此页'}).click();assert.equal(reviewer.url(),origin+deep);
  await reviewer.getByRole('button',{name:'批准当前路线'}).waitFor();
  await reviewer.goto(origin+'/admin');
  db.exec('ALTER TABLE dg_ops_tasks RENAME TO unavailable_during_rehearsal');
  assert.equal((await reviewer.reload()).status(),503);
  assert.equal(await reviewer.locator('#submit-task').count(),0);
  db.exec('ALTER TABLE unavailable_during_rehearsal RENAME TO dg_ops_tasks');
  await reviewer.getByRole('link',{name:'重试'}).click();await reviewer.getByRole('navigation',{name:'运营模块'}).waitFor();
  assert.equal((await member.goto(origin+deep)).status(),403);
  assert.equal(await member.getByRole('link',{name:'切换登录账户'}).count(),1);
  console.log(JSON.stringify({modules,site,emptyEditorHidden:true,editorReachedFromAdmin:true,realDraftRead:true,
    memberDenied:403,expiredModule:401,renewedSpecificModule:deep,offlineDashboard:503,databaseRecovered:true,editorRenewedAtOriginalPath:true,editorOfflineRecovery:true,unavailableEditorHead:503,unavailableEditorPage:503,recordsPublished:0}));
}finally{await browser?.close();db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
