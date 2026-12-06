import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {huazangRoomHref} from '../../apps/web/src/earth/huazang-room-entry.mjs';

const wsFile=process.argv[2];assert.ok(wsFile,'Pass the local ws/wrapper.mjs');
const {WebSocket}=await import(pathToFileURL(resolve(wsFile)));
const {chromium}=createRequire(import.meta.url)('playwright');
const folder=await mkdtemp(join(tmpdir(),'governed-room-')),keys=join(folder,'keys'),grants=join(folder,'permits.json');
let child,browser,socket;
try{
 await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
 const grant={subject:'local-demo',expiresAt:Date.now()+240000,mayHost:false};
 const replace=rows=>writeFile(grants,JSON.stringify({room:'huazang-preview',purpose:'development-reviewed-participation',grants:rows}));
 await replace([grant,{...grant,subject:'local-reviewer',mayHost:true}]);
 child=spawn(process.execPath,['tools/cloud-practice/fixed-room-preview.mjs',wsFile,'-'],{env:{...process.env,
  DG_FIXED_ROOM_ADMISSION:'governed-development',DG_STEWARD_DEV_CREDENTIALS:join(keys,'bindings.json'),DG_FIXED_ROOM_PARTICIPATION_FILE:grants},
  stdio:['ignore','pipe','inherit']});
 const lines=createInterface({input:child.stdout}),[line]=await once(lines,'line');lines.close();
 const {origin,hostTicket}=JSON.parse(line);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 const context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(20000);
 const check=()=>context.request.get(origin+'/development/room-session');
 const host=()=>context.request.post(origin+'/development/host',{headers:{origin,authorization:'Bearer '+hostTicket}});
 async function login(subject,screen=page){
  await screen.goto(origin+'/en/login');
  await screen.getByLabel('Account credential').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
  await screen.getByRole('button',{name:'Sign in',exact:true}).click();
 }
 async function openSocket(profile=context){
  const cookie=(await profile.cookies(origin)).map(c=>c.name+'='+c.value).join('; ');
  return new WebSocket(origin.replace('http:','ws:')+'/preview/globe/room',{origin,headers:{cookie}});
 }
 assert.equal((await check()).status(),401);
 await login('local-second');
 assert.equal((await check()).status(),403);
 assert.equal((await host()).status(),403);
 const denied=await openSocket();
 await new Promise((ok,fail)=>{denied.on('error',e=>{try{assert.match(e.message,/403/);ok()}catch(error){fail(error)}});denied.on('open',()=>fail(Error('Unexpected room admission')))});
 await page.goto(origin+huazangRoomHref('en'));
 await page.locator('#room-join').click();
 await page.getByText('Your account has no current permission for this discussion. You can walk alone.').last().waitFor();
 assert.ok(await page.locator('[data-room-guide]').first().getAttribute('href'));
 await login('local-demo');assert.equal((await check()).status(),204);assert.equal((await host()).status(),403);
 socket=await openSocket();await once(socket,'open');
 const welcome=once(socket,'message');socket.send(JSON.stringify({type:'join',room:'huazang-preview',name:'Local visitor'}));
 assert.equal(JSON.parse((await welcome)[0]).mayClaimHost,false);
 const reviewer=await browser.newContext();await login('local-reviewer',await reviewer.newPage());
 const approvedHost=await reviewer.request.post(origin+'/development/host',{headers:{origin,authorization:'Bearer '+hostTicket}});
 assert.equal(approvedHost.status(),204);
 const hostSocket=await openSocket(reviewer);await once(hostSocket,'open');
 try{
  const welcomed=once(hostSocket,'message');
  hostSocket.send(JSON.stringify({type:'join',room:'huazang-preview',name:'Local moderator'}));
  assert.equal(JSON.parse((await welcomed)[0]).mayClaimHost,true);
 }finally{hostSocket.terminate();}
 const revoked=once(socket,'close');
 await replace([]);
 const [code]=await Promise.race([revoked,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Revocation timeout')),5000);t.unref()})]);
 assert.equal(code,4403);assert.equal((await check()).status(),403);
 console.log(JSON.stringify({anonymous:401,unapprovedSignedIn:403,directWebSocketDenied:true,soloGuideAvailable:true,
  admittedTestSubject:204,hostNotImplied:true,explicitHostEligible:true,withdrawnConnectionClose:code,realAgeStatus:'not collected'}));
}finally{
 socket?.terminate();await browser?.close();
 if(child&&child.exitCode===null){const closed=once(child,'exit');child.kill();await closed}
 await rm(folder,{recursive:true,force:true});
}
