import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {credentialEventPreview} from './credential-event-preview.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const {WebSocketServer}=await import(pathToFileURL(resolve(process.argv[2])).href);
const dir=await mkdtemp(join(tmpdir(),'m9-credential-room-')),keys=join(dir,'accounts');
let service,browser;
try{
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  const hour=Math.floor(Date.now()/3600000)*3600000;
  service=await credentialEventPreview({WebSocketServer,credentialFile:join(keys,'bindings.json'),database:join(dir,'events.db'),
    hostSubject:'local-demo',clock:()=>hour+60000});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const host=await browser.newPage(),guest=await browser.newPage(),other=await browser.newPage();
  const origin=service.origin;
  const guestFrames=[];
  guest.on('websocket',socket=>socket.on('framereceived',frame=>guestFrames.push(String(frame.payload))));
  async function signIn(page,subject){
    await page.locator('input[name=credential]').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'Sign in'}).click();
  }
  await host.goto(origin+'/en/login');
  await signIn(host,'local-demo');
  await host.goto(origin+'/admin/events?lang=en');
  for(const [name,value] of Object.entries({zh:'本地凭据共读',en:'Credential room check',start:new Date(hour).toISOString().slice(0,16)})){
    await host.locator('[name='+name+']').fill(value);
  }
  await host.locator('[name=program]').selectOption('nalanda-m9-pilot-v1');
  await host.getByRole('button',{name:'Schedule event'}).click();
  await host.locator('[name=guestSubject]').fill('local-reviewer');
  await host.getByRole('button',{name:'Add invited account'}).click();
  const invite=await host.locator('[data-event-permalink]').getAttribute('href');
  await guest.goto(origin+invite);
  await guest.getByRole('link',{name:'Sign in to reserve'}).click();
  await signIn(guest,'local-reviewer');
  await guest.waitForURL(origin+invite);
  assert.equal((await guest.request.get(origin+'/admin/events')).status(),403);
  await guest.getByRole('button',{name:'Reserve a seat'}).click();
  await host.reload();
  await host.getByRole('button',{name:'Start event'}).click();
  await host.goto(origin+invite);
  await guest.reload();
  await other.goto(origin+'/en/login');
  await signIn(other,'local-second');
  for(const page of [host,guest])await page.getByRole('link',{name:'Join in lightweight view'}).click();
  assert.equal((await other.goto(guest.url())).status(),403);
  for(const [page,name] of [[host,'Host'],[guest,'Guest']]){
    await page.locator('[data-room-join] input').fill(name);
    await page.locator('[data-room-join] button').click();
    await page.getByText('Joined M9',{exact:true}).waitFor();
  }
  await host.locator('[data-room-roster] li').nth(1).waitFor();
  await guest.locator('[data-room-text] input:not([type=checkbox])').fill('local-credential-round-trip');
  await guest.getByRole('button',{name:'Send',exact:true}).click();
  await host.locator('[data-room-messages]').getByText('local-credential-round-trip',{exact:false}).waitFor();
  for(const mode of ['3D view','Lightweight view']){
    await guest.getByRole('button',{name:'Leave room'}).click();
    await guest.getByText('Room connection closed.',{exact:true}).waitFor();
    await host.locator('[data-room-roster] li').nth(1).waitFor({state:'detached'});
    await guest.getByRole('link',{name:mode,exact:true}).click();
    assert.equal(await guest.locator('#m9-event').getAttribute('data-mode'),mode==='3D view'?'3d':'light');
    assert.equal(await guest.locator('#campus-canvas').count(),mode==='3D view'?1:0);
    assert.equal((await other.request.get(guest.url())).status(),403);
    assert.equal(await guest.locator('[data-room-roster] li').count(),0);
    await guest.locator('[data-room-join] input').fill('Guest');
    await guest.locator('[data-room-join] button').click();
    await guest.getByText('Joined M9',{exact:true}).waitFor();
    await host.locator('[data-room-roster] li').nth(1).waitFor();
    assert.deepEqual((await host.locator('[data-room-roster] [data-room-name]').allTextContents()).sort(),['Guest','Host']);
    await guest.locator('[data-room-messages]').getByText('local-credential-round-trip',{exact:false}).waitFor();
  }
  const afterExpiry='only-authorized-members-after-expiry';
  await host.locator('[data-room-text] input:not([type=checkbox])').fill(afterExpiry);
  const cookie=(await guest.context().cookies()).find(c=>c.name==='dg_steward_dev');
  service.expireSession(cookie.value);
  await host.locator('[data-room-text] input:not([type=checkbox])').press('Enter');
  await host.locator('[data-room-messages]').getByText(afterExpiry,{exact:false}).waitFor();
  await guest.getByText('Room connection closed.',{exact:true}).waitFor();
  await host.locator('[data-room-roster] li').nth(1).waitFor({state:'detached'});
  assert.equal((await guest.reload()).status(),401);
  assert.equal(guestFrames.some(data=>data.includes(afterExpiry)),false,'expired recipient received a later room message');
  console.log(JSON.stringify({browser:browser.version(),loopback:true,provisionedAccounts:3,appointedNonReviewerHost:true,
    reviewerWithoutHostGrant:403,uninvitedRoom:403,sameTabLoginReturn:true,sharedRoster:2,messageDelivered:true,crossModeExplicitRejoins:2,restoredRoomHistory:true,expiredRecipientSawLaterMessage:false,expiryDisconnected:true,expiredRoom:401}));
}finally{await browser?.close();await service?.close();await rm(dir,{recursive:true,force:true});}
