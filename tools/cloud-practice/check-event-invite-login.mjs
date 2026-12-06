// Run from the repository root. A scheduled fixture is inserted only into a fresh local database.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {m9PilotProgram} from '../../apps/web/src/operations-workbench/event-programs.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const folder=await mkdtemp(join(tmpdir(),'event-invite-')), keys=join(folder,'keys'), database=join(folder,'events.sqlite');
let host,browser,db;
try{
  await provisionDevelopmentAccounts(keys);
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database);
  const start=(Math.floor(Date.now()/3600000)+1)*3600000;
  const id='event-'+start/1000;
  const event={id,start,owner:'fixture-host',status:'scheduled',category:'hosted-event',program:'emei-heart-sutra-v1',
    guests:[],revision:1,createdAt:Date.now(),updatedAt:Date.now(),en:'Rehearsal',zh:'彩排'};
  db.prepare('INSERT INTO dg_ops_tasks VALUES (?,?,?,?,?,?)').run(id,event.owner,event.status,1,event.updatedAt,JSON.stringify(event));
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  for(const [lang,subject] of [['en','local-demo'],['zh','local-reviewer']]){
    const context=await browser.newContext(), page=await context.newPage();
    const invite=host.origin+'/world/events/'+id+'?lang='+lang;
    await page.goto(invite);
    const loginPath=host.origin+'/'+lang+'/login?returnTo=';
    for(const rejected of ['https://example.invalid/','//example.invalid/','/admin/events',
      '/world/events/'+id+'?lang='+(lang==='en'?'zh':'en'),
      '/world/events/'+id+'?lang='+lang+'&view=archive']){
      assert.equal((await page.request.get(loginPath+encodeURIComponent(rejected))).status(),400);
    }
    assert.equal((await page.request.get(loginPath+encodeURIComponent('/world/events/'+id+'?lang='+lang)+'&returnTo=other')).status(),400);
    await page.getByRole('link',{name:lang==='en'?'Sign in to reserve':'登录以预约'}).click();
    await page.locator('[name=credential]').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.locator('form button').click();
    await page.waitForURL(invite);
    assert.equal(context.pages().length,1);
    await page.getByRole('button',{name:lang==='en'?'Reserve a seat':'预约一席'}).click();
    await page.getByRole('button',{name:lang==='en'?'Cancel my reservation':'取消我的预约'}).waitFor();
    assert.equal(page.url(),invite);
    assert.equal((await page.request.get(host.origin+'/admin/events?id='+id)).status(),403);
    await context.close();
  }
  const saved=JSON.parse(db.prepare('SELECT payload FROM dg_ops_tasks WHERE id=?').get(id).payload);
  assert.deepEqual(saved.guests,['local-demo','local-reviewer']);
  // Deliberately schedule the M9 invitation in this private database. Every subsequent
  // login, account change and reservation goes through the ordinary main-site HTTP route.
  const m9Start=start+3600000,m9Id='event-'+m9Start/1000;
  const m9={...event,id:m9Id,start:m9Start,program:m9PilotProgram,guestLimit:4,invitedSubjects:['local-demo']};
  db.prepare('INSERT INTO dg_ops_tasks VALUES (?,?,?,?,?,?)').run(m9Id,m9.owner,m9.status,1,m9.updatedAt,JSON.stringify(m9));
  const state=()=>JSON.parse(db.prepare('SELECT payload FROM dg_ops_tasks WHERE id=?').get(m9Id).payload);
  const context=await browser.newContext(),page=await context.newPage();
  const invite=host.origin+'/world/events/'+m9Id+'?lang=en';
  const login=host.origin+'/en/login?returnTo='+encodeURIComponent(new URL(invite).pathname+'?lang=en');
  const credentials=async subject=>{
    await page.locator('[name=credential]').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'Sign in'}).click();
    await page.waitForURL(invite);
  };
  await page.goto(invite);
  await page.getByRole('link',{name:'Sign in to reserve'}).click();
  await page.locator('[name=credential]').fill('incorrect');
  const failed=page.waitForResponse(r=>r.url()===login&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Sign in'}).click();
  assert.equal((await failed).status(),401);
  await page.getByRole('alert').waitFor();
  assert.equal(await page.locator('[name=credential]').inputValue(),'');
  await credentials('local-reviewer');
  assert.equal(await page.getByRole('button',{name:'Reserve a seat'}).count(),0);
  await page.getByRole('link',{name:'Switch account'}).click();
  assert.equal(page.url(),login);
  await credentials('local-demo');
  assert.deepEqual(state().guests,[]);
  const session=(await context.cookies()).find(c=>c.name==='dg_steward_dev');
  host.expireSession(session.value);
  const expired=page.waitForResponse(r=>r.url()===invite&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Reserve a seat'}).click();
  assert.equal((await expired).status(),401);
  await page.getByRole('link',{name:'Sign in',exact:true}).click();
  assert.equal(page.url(),login);
  await credentials('local-demo');
  assert.deepEqual(state().guests,[]);
  await page.getByRole('button',{name:'Reserve a seat'}).click();
  await page.getByRole('button',{name:'Cancel my reservation'}).waitFor();
  assert.deepEqual(state().guests,['local-demo']);
  // Signing out through the credential page must revoke only the current login.
  const other=await browser.newContext(), otherPage=await other.newPage();
  await otherPage.goto(login);
  await otherPage.locator('[name=credential]').fill((await readFile(join(keys,'local-demo.key'),'utf8')).trim());
  await otherPage.getByRole('button',{name:'Sign in'}).click();
  await otherPage.waitForURL(invite);
  await page.goto(login);
  await page.getByRole('button',{name:'Sign out',exact:true}).waitFor({timeout:2000});
  const previous=(await context.cookies()).find(c=>c.name==='dg_steward_dev');
  const logout=login.replace('/en/login','/en/logout');
  assert.equal((await page.request.get(logout)).status(),405);
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('link',{name:'Return to invitation'}).click();
  await page.waitForURL(invite);
  await page.getByRole('link',{name:'Sign in to reserve'}).waitFor();
  assert.equal((await context.cookies()).some(c=>c.name==='dg_steward_dev'),false);
  await context.addCookies([previous]);
  await page.reload();
  await page.getByRole('link',{name:'Sign in to reserve'}).waitFor();
  await otherPage.reload();
  await otherPage.getByRole('button',{name:'Cancel my reservation'}).waitFor();
  // A logout form opened before a shared-browser account change belongs to the old session.
  await otherPage.goto(login);
  await otherPage.locator('[name=credential]').fill((await readFile(join(keys,'local-demo.key'),'utf8')).trim());
  await otherPage.evaluate(()=>{
    const channel=new BroadcastChannel('dg-steward-auth');
    window.switchNotice=new Promise(resolve=>{
      channel.onmessage=event=>{channel.close();resolve(event.data);};
      setTimeout(()=>resolve(null),5000);
    });
  });
  const switching=await other.newPage();
  await switching.goto(login);
  await switching.locator('[name=credential]').fill((await readFile(join(keys,'local-reviewer.key'),'utf8')).trim());
  await switching.getByRole('button',{name:'Sign in',exact:true}).click();
  await switching.waitForURL(invite);
  assert.equal(await otherPage.evaluate(()=>window.switchNotice),'changed','invitation login must notify existing same-origin tabs');
  assert.equal((await otherPage.locator('[name=credential]').inputValue()).length,0,'a credential typed before the account switch must be cleared');
  assert.equal(await otherPage.locator('[name=credential]').isDisabled(),true);
  await otherPage.getByRole('link',{name:'Reload sign-in form'}).waitFor();
  const staleResponse=otherPage.waitForResponse(r=>r.request().method()==='POST'&&r.url()===logout);
  await otherPage.getByRole('button',{name:'Sign out',exact:true}).click();
  assert.equal((await staleResponse).status(),409,'a logout form from the previous account must not sign out the new one');
  await otherPage.getByRole('link',{name:'Review current sign-in'}).click();
  assert.equal(otherPage.url(),login);
  await otherPage.getByRole('button',{name:'Sign out',exact:true}).waitFor();
  await switching.reload();
  await switching.getByRole('link',{name:'Switch account'}).waitFor();
  await other.close();
  const plain=await browser.newContext({javaScriptEnabled:false}),plainPage=await plain.newPage();
  await plainPage.goto(login);
  await plainPage.locator('[name=credential]').fill((await readFile(join(keys,'local-demo.key'),'utf8')).trim());
  await plainPage.getByRole('button',{name:'Sign in',exact:true}).click();
  await plainPage.waitForURL(invite);
  await plainPage.getByRole('button',{name:'Cancel my reservation'}).waitFor();
  const oldForm=await plain.newPage();
  await oldForm.goto(login);
  await oldForm.locator('[name=credential]').fill((await readFile(join(keys,'local-demo.key'),'utf8')).trim());
  await plainPage.goto(login);
  await plainPage.locator('[name=credential]').fill((await readFile(join(keys,'local-reviewer.key'),'utf8')).trim());
  await plainPage.getByRole('button',{name:'Sign in',exact:true}).click();
  await plainPage.waitForURL(invite);
  const oldSubmit=oldForm.waitForResponse(r=>r.request().method()==='POST'&&r.url()===login);
  await oldForm.getByRole('button',{name:'Sign in',exact:true}).click();
  assert.equal((await oldSubmit).status(),409,'a no-script form must not replace the newer login');
  await oldForm.getByRole('link',{name:'Review current sign-in'}).click();
  assert.equal(oldForm.url(),login);
  await plainPage.reload();
  await plainPage.getByRole('link',{name:'Switch account'}).waitFor();
  await plain.close();
  assert.deepEqual(state().guests,['local-demo']);
  assert.equal(context.pages().length,1);
  await context.close();
  console.log(JSON.stringify({browser:browser.version(),loopback:true,credentials:'two provisioned development identities',
    event:id,languages:['en','zh'],rejectedReturnTargets:12,sameTabEventReturns:2,savedReservations:saved.guests.length,hostAccess:403,explicitLogoutRevoked:true,otherSessionRetained:true,staleLogout:409,switchedAccountRetained:true,invitationLoginNotified:true,oldCredentialCleared:true,staleLoginDisabled:true,noScriptReturn:true,noScriptStaleLogin:409,m9:{sameTab:true,failedLogin:401,expiredSubmit:401,uninvitedReserve:false,autoReserved:false,explicitReservations:state().guests.length}}));
}finally{await browser?.close();db?.close();await host?.close();await rm(folder,{recursive:true,force:true});}
