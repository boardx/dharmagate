import {governedRoomGrants} from './governed-room-grants.mjs';
import {localBrandAssets} from './local-brand-assets.mjs';
import {brandRoot} from '../../apps/web/src/brand-entry.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {huazangRoomHref,huazangRoomLinks,huazangRoomPath} from '../../apps/web/src/earth/huazang-room-entry.mjs';
import {chapterRoute} from '../../apps/web/src/earth/world-chapters.mjs';
// Loopback host for the recovered Golden Summit globe client. Start with an explicit
// ws module and local globe HTML fixture, never with production sessions or bindings.
import {createRoomLink,constrainedRoomLink} from './room-link-profile.mjs';
import {rehearsalPath,rehearsalPage} from './hall-rehearsal-page.mjs';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {extname,resolve,sep} from 'node:path';
import {findDirectorySite} from '../../apps/web/src/earth/site-directory.mjs';
import {stewardSiteId} from '../../apps/web/src/earth/steward-page.mjs';
import {visitMetricsSource} from '../../apps/web/src/earth/visit-metrics.mjs';
import {programPath,renderProgram,draftProgramDecision} from '../../apps/web/src/earth/quiet-hall-program.mjs';
import {particleGateSource} from '../../apps/web/src/earth/particle-gate.mjs';
import {roomPage} from './fixed-room-page.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createObservationClues} from '../../apps/web/src/earth/observation-clues.mjs';
import {campusPath} from '../../apps/web/src/earth/nalanda-campus-model.mjs';
import {openFixedRoomReports} from './fixed-room-reports.mjs';
import {startStewardPreview} from './steward-preview.mjs';
import {createHuazangGuide} from '../../apps/web/src/earth/huazang-guide.mjs';
import {globePrivatePracticeSource} from '../../apps/web/src/earth/globe-private-practice.mjs';
import {fixedPracticePanelSource} from '../../apps/web/src/earth/fixed-practice-panel.mjs';
import {createFixedPracticeRoom} from '../../apps/web/src/earth/fixed-practice-room.mjs';
const [wsModule,htmlFile,sdkBuild]=process.argv.slice(2);
const sdkRoot=sdkBuild ? await realpath(sdkBuild) : null;
if(!wsModule)throw Error('Usage: node fixed-room-preview.mjs <ws/wrapper.mjs> [local globe HTML or - for built-in page] [local Cesium build directory]');
const {WebSocketServer}=await import(pathToFileURL(resolve(wsModule)));
const linkMode=process.env.DG_FIXED_ROOM_LINK||'direct';
if(!['direct','constrained'].includes(linkMode))throw Error('Unknown DG_FIXED_ROOM_LINK');
const admission=process.env.DG_FIXED_ROOM_ADMISSION??'local-guest';
if(!['local-guest','sign-in','main-site','governed-development'].includes(admission))throw Error('Unknown DG_FIXED_ROOM_ADMISSION');
const governed=admission==='governed-development';
if(!governed&&process.env.DG_FIXED_ROOM_PARTICIPATION_FILE)throw Error('Participation file requires governed-development admission');
if(governed&&!process.env.DG_STEWARD_DEV_CREDENTIALS)throw Error('Governed development requires credential-bound accounts');
const participation=governed?governedRoomGrants(process.env.DG_FIXED_ROOM_PARTICIPATION_FILE):null;
const accounts=(admission==='main-site'||governed)?await startStewardPreview({fixedRoomSessions:true,credentialFile:process.env.DG_STEWARD_DEV_CREDENTIALS,fixtureAccounts:!process.env.DG_STEWARD_DEV_CREDENTIALS}):null;
const explicitLogin=Boolean(accounts)||admission==='sign-in';
// The preview may issue a short-lived, loopback-only relay grant to signed-in members.
const localRelay=process.env.DG_FIXED_ROOM_LOCAL_VOICE_RELAY?JSON.parse(process.env.DG_FIXED_ROOM_LOCAL_VOICE_RELAY):null;
if(localRelay&&(!accounts||!Array.isArray(localRelay.urls)||localRelay.urls.length!==1||
 !/^turn:127\.0\.0\.1:[0-9]{1,5}\?transport=tcp$/.test(localRelay.urls[0])||
 typeof localRelay.username!=='string'||typeof localRelay.credential!=='string'||
 !Number.isFinite(localRelay.expiresAt)||localRelay.expiresAt<=Date.now()||localRelay.expiresAt>Date.now()+3600000))throw Error('Invalid temporary local relay grant');
const reportStore=openFixedRoomReports(process.env.DG_FIXED_ROOM_PRIVATE_DIR);
const roomLink=linkMode==='constrained'?constrainedRoomLink:null;
const seating=process.env.DG_FIXED_ROOM_SEATING??'practice-four';
if(!['practice-four','event-sixteen'].includes(seating))throw Error('Unknown DG_FIXED_ROOM_SEATING');
const room=createFixedPracticeRoom({eventSeating:seating==='event-sixteen',reportStore}),ws=new WebSocketServer({noServer:true,maxPayload:24576});
const sessions=new Map(),ticket=randomUUID();
const timerModule=await readFile(new URL('../../apps/web/src/practice/timer.mjs',import.meta.url));
const voiceSource=await readFile(new URL('../../apps/web/src/earth/globe-voice-client.mjs',import.meta.url));
const html=htmlFile && htmlFile!=='-' ? await readFile(htmlFile,'utf8') : null;
const mapClient=await readFile(new URL('../../apps/web/src/earth/globe-preview-client.mjs',import.meta.url));
let origin,clueApp;
const liveMembers=new WeakMap();
const sessionKey=req=>(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('dg_fixed='))?.slice(9);
function session(req){
 if(!accounts)return sessions.get(sessionKey(req));
 const grant=accounts.roomSession(req.headers.cookie);
 if(!grant)return null;
 let identity=sessions.get(grant.revision);
 if(!identity){
  identity={subject:grant.subject,id:reportStore.memberId(grant.subject),mayHost:false,preferences:{},sockets:new Set()};
  sessions.set(grant.revision,identity);
 }
 return identity;
}
const logoutControl=`<button type="button" id="development-sign-out">Sign out of this local preview</button>
<script>document.getElementById('development-sign-out').onclick=async function(){
 const result=await fetch('/development/logout',{method:'POST'});
 if(result.ok){this.disabled=true;window.dispatchEvent(new Event('dg:session-changed'))}
};</script>`;
const guide=createHuazangGuide();
const brandedHome=process.env.DG_HOME_BRAND_ENTRY==='1';
async function serveMonastery(req,res){
 if(req.headers.host!==new URL(origin).host){res.writeHead(400).end();return}
 try{
  const init={method:req.method,headers:req.headers};
  if(!['GET','HEAD'].includes(req.method)){init.body=req;init.duplex='half'}
  const response=await clueApp.fetch(new Request(new URL(req.url,origin),init));
  res.writeHead(response.status,Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500).end()}
}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,origin).pathname;
 if((['/', '/world','/world/'].includes(path)||brandedHome&&path.startsWith(brandRoot))&&['GET','HEAD'].includes(req.method)){
  const en=new URL(req.url,origin).searchParams.get('lang')==='en',lang=en?'en':'zh';
  const account=session(req);
  const login='<a data-main-login target="_blank" rel="noopener" href="/'+lang+'/login">'+(en?'Sign in':'登录')+'</a>';
  const home='<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><title>DharmaGate</title></head><body><main><h1>DharmaGate</h1>'+(account?logoutControl:login)+'</main></body></html>';
  const router=createRouter(clueApp,home,{worldEntry:true,brandEntry:brandedHome});
  const result=await router.fetch(new Request(new URL(req.url,origin),{method:req.method,headers:req.headers}),brandedHome?{ASSETS:localBrandAssets}:{},{});
  res.writeHead(result.status,{...Object.fromEntries(result.headers),'cache-control':'private, no-store'}).end(Buffer.from(await result.arrayBuffer()));
  return;
 }
 if(path===huazangRoomPath||chapterRoute(path)||path===campusPath||path.startsWith(campusPath+'/')||path==='/monastery/earth/sites/DG-28'||path==='/monastery/earth/sites/DG-28/route-notes'){
  return serveMonastery(req,res);
 }
 if(req.method==='GET'&&sdkRoot&&path.startsWith('/sdk/')){
  let file;
  try{file=await realpath(resolve(sdkRoot,decodeURIComponent(path.slice(5))))}catch{res.writeHead(404).end();return;}
  if(!file.startsWith(sdkRoot+sep)){res.writeHead(404).end();return;}
  const types={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.wasm':'application/wasm','.svg':'image/svg+xml','.jpg':'image/jpeg'};
  try{const bytes=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}
  return;
 }
 const modules={'/preview/globe/local-map.js':mapClient,'/preview/globe/globe-voice-client.js':voiceSource,'/preview/globe/visit-metrics.js':visitMetricsSource};
 if(req.method==='GET'&&Object.hasOwn(modules,path)){
  res.writeHead(200,{'content-type':'text/javascript;charset=utf-8'}).end(modules[path]);return;
 }
 if(['GET','HEAD'].includes(req.method)&&path===rehearsalPath){
  const result=rehearsalPage(new Request(new URL(req.url,origin),{method:req.method}));
  res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());return;
 }
 if(req.method==='POST'&&path==='/development/host'&&req.headers.origin===origin&&req.headers.authorization==='Bearer '+ticket&&session(req)){
  const identity=session(req);
  if(governed&&!participation(identity.subject)?.mayHost){res.writeHead(403).end();return}
  identity.mayHost=true;res.writeHead(204).end();return;
 }
 if(req.method==='GET'&&['/en/login','/zh/login'].includes(path)){
  if(accounts){res.writeHead(302,{location:accounts.origin+path,'cache-control':'no-store','referrer-policy':'no-referrer'}).end();return}
  const label=path==='/en/login'?'Start a new local development session':'开启新的本地开发会话';
  res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}).end(
   '<!doctype html><meta charset="utf-8"><form method="post" action="/development/login"><button>'+label+'</button></form>');return;
 }
 if(!accounts&&req.method==='POST'&&path==='/development/login'){
  if(req.headers.origin!==origin){res.writeHead(403).end();return}
  if(!session(req)){
   const key=randomUUID();sessions.set(key,{id:randomUUID(),mayHost:false,preferences:{},sockets:new Set()});
   res.setHeader('set-cookie','dg_fixed='+key+'; Path=/; HttpOnly; SameSite=Strict');
  }
  res.writeHead(200,{'content-type':'text/plain;charset=utf-8','cache-control':'no-store'}).end('本地开发会话已就绪，请返回原标签页手动加入。 Local session ready. Return and join.');return;
 }
 if(req.method==='POST'&&path==='/development/disconnect'){
  const identity=session(req);
  if(req.headers.origin!==origin||!identity){res.writeHead(403).end();return}
  for(const peer of identity.sockets)peer.terminate();
  res.writeHead(204,{'cache-control':'no-store'}).end();return;
 }
 if(req.method==='POST'&&path==='/development/logout'){
  const identity=session(req);
  if(req.headers.origin!==origin||!identity){res.writeHead(403).end();return}
  if(accounts){
   const grant=accounts.roomSession(req.headers.cookie);
   accounts.expireSession(grant.revision);sessions.delete(grant.revision);
  }else sessions.delete(sessionKey(req));
  for(const peer of identity.sockets)peer.close(4401,'session-ended');
  res.writeHead(204,{'cache-control':'no-store','set-cookie':(accounts?'dg_steward_dev':'dg_fixed')+'=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict'}).end();return;
 }
 if(explicitLogin&&req.method==='GET'&&path==='/development/room-session'){
  const identity=session(req);
  res.writeHead(!identity?401:governed&&!participation(identity.subject)?403:204,{'cache-control':'no-store'}).end();return;
 }
 if(req.method==='GET'&&path==='/preview/globe'){
  if(!explicitLogin&&!session(req)){const key=randomUUID();sessions.set(key,{id:randomUUID(),mayHost:false,preferences:{},sockets:new Set()});res.setHeader('set-cookie','dg_fixed='+key+'; Path=/; HttpOnly; SameSite=Strict')}
  const sessionMeta='<meta name="dg-room-session" content="/development/room-session" data-signed-in="'+Boolean(session(req))+'">';
  const en=new URL(req.url,origin).searchParams.get('lang')==='en',lang=en?'en':'zh';
  const canonicalLink='<p><a data-room-canonical href="'+huazangRoomHref(lang).replaceAll('&','&amp;')+'">'+(en?'Open the main-site Huazang room':'进入主站华藏寺共修房')+'</a></p>';
  const document=html??roomPage(en).replace('<section id="social" hidden>','<section id="social" hidden>'+(accounts?canonicalLink:''));
  const page=Buffer.from(explicitLogin?document.replace(/<!doctype html>/i,match=>match+sessionMeta):document);
  res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}).end(Buffer.concat([page,Buffer.from(logoutControl)]));return;
 }
 if(['GET','HEAD'].includes(req.method)&&(path===programPath||path.startsWith(programPath+'/'))){
  const withdrawnFile=process.env.DG_FIXED_ROOM_WITHDRAWN_CARD_FILE;
  let withdrawn='';
  if(withdrawnFile){
   try{withdrawn=(await readFile(withdrawnFile,'utf8')).trim();}
   catch{res.writeHead(503,{'cache-control':'no-store'}).end();return;}
  }
  const result=await renderProgram(new Request(new URL(req.url,origin),{method:req.method}),
   version=>version.id===withdrawn?{...version,state:'withdrawn'}:draftProgramDecision(version));
  res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());return;
 }
 if(req.method==='GET'&&path==='/preview/globe/particle-gate.js'){
  res.writeHead(200,{'content-type':'text/javascript;charset=utf-8'}).end(particleGateSource);return;
 }
 if(req.method==='GET'&&path==='/monastery/earth/sites/DG-01/guide/huazang'){
  const result=await guide.fetch(new Request(new URL(req.url,origin)));
  res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());return;
 }
 if(req.method==='GET'&&path==='/practice/timer-model.js'){
  res.writeHead(200,{'content-type':'text/javascript;charset=utf-8'}).end(timerModule);return;
 }
 if(req.method==='GET'&&path==='/preview/globe/globe-practice-client.js'){
  res.writeHead(200,{'content-type':'text/javascript;charset=utf-8'}).end(globePrivatePracticeSource);return;
 }
 if(req.method==='GET'&&path==='/preview/globe/fixed-practice-panel.js'){
  res.writeHead(200,{'content-type':'text/javascript;charset=utf-8'}).end(fixedPracticePanelSource);return;
 }
 if(['GET','HEAD'].includes(req.method)&&(path==='/monastery/earth'||path.startsWith('/monastery/earth/'))){
  if(req.headers.host!==new URL(origin).host){res.writeHead(400).end();return}
  const steward=stewardSiteId(path);
  if(accounts&&steward&&findDirectorySite('/monastery/earth/sites/'+steward)){
   const target=new URL(path,accounts.origin);
   target.search=new URL(req.url,origin).search;
   res.writeHead(302,{location:target.href,'cache-control':'private, no-store','referrer-policy':'no-referrer'}).end();return;
  }
  return serveMonastery(req,res);
 }
 res.writeHead(404).end();
});
server.on('upgrade',(req,socket,head)=>{
 const identity=session(req);
 if(req.url!=='/preview/globe/room'||req.headers.origin!==origin||!identity){socket.destroy();return}
 if(governed&&!participation(identity.subject)){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return}
 ws.handleUpgrade(req,socket,head,peer=>{
  identity.sockets.add(peer);
  const link=createRoomLink(roomLink);
  const mayHost=identity.mayHost&&(!governed||participation(identity.subject)?.mayHost===true);
  const checkSession=()=>{
   if(accounts&&!accounts.roomSession(req.headers.cookie)){peer.close(4401,'session-ended');return false}
   if(governed){
    const grant=participation(identity.subject);
    if(!grant||(mayHost&&!grant.mayHost)){peer.close(4403,'participation-ended');return false}
   }
   return true;
  };
  const renewal=accounts?setInterval(checkSession,1000):null;
  renewal?.unref();
  const member=room.connect({...identity,mayHost,send:msg=>{
   const body=JSON.stringify(msg.type==='welcome'&&localRelay?{...msg,voiceRelay:localRelay}:msg);
   link.forward('down',Buffer.byteLength(body),()=>{if(peer.readyState===1&&checkSession())peer.send(body)});
  }});
  liveMembers.set(peer,member);
  peer.on('message',(payload,binary)=>{
   if(binary)return peer.close(1003);
   link.forward('up',payload.length,()=>{
    if(checkSession()&&session(req)===identity&&peer.readyState===1)try{member.command(JSON.parse(payload.toString()))}catch{peer.close(1007)}
   });
  });
  const leave=()=>{clearInterval(renewal);identity.sockets.delete(peer);link.close();member.leave()};
  peer.on('error',leave);peer.on('close',leave);
 });
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
origin='http://127.0.0.1:'+server.address().port;
const campusClues=createObservationClues({roomBoard:{
 origin,pins:reportStore.cluePins,roomEntry:lang=>rehearsalPath+'?lang='+lang,
 resolveMember(request){
  const identity=session({headers:{cookie:request.headers.get('cookie')||''}});
  if(governed&&!participation(identity?.subject))return null;
  for(const peer of identity?.sockets??[]){
   const member=peer.readyState===1&&liveMembers.get(peer)?.boardMembership();
   if(member)return member;
  }
  return null;
 }
}});
function renderHuazangRoom(request,en){
 const identity=session({headers:{cookie:request.headers.get('cookie')||''}}),signedIn=Boolean(identity);
 const meta='<meta name="dg-room-session" content="/development/room-session" data-signed-in="'+signedIn+'">';
 const title=en?'Golden Summit · Huazang room':'金顶华藏寺共修房';
 const accountNote=signedIn&&governed&&!participation(identity.subject)?
   (en?'Your account has no current permission for this discussion. You can walk alone.':'当前账户没有本场讨论的有效许可，可继续单人游览。'):signedIn?(en?'Signed in through the main site. Choose whether to join the room.':'已通过主站登录，可自行选择是否加入房间。'):
   (en?'Sign in through the main site to join the room.':'通过主站登录后可加入房间。');
 const body=roomPage(en).replace(/<title>[^<]*<\/title>/,'<title>'+title+'</title>')
  .replace(/<h1>[^<]*<\/h1>/,'<h1>'+title+'</h1>')
  .replace('<section id="social" hidden>','<section id="social" hidden><p data-main-session>'+accountNote+'</p>').replace(/<!doctype html>/i,tag=>tag+(explicitLogin?meta:''))
  .replace('</main>','<noscript><p data-room-noscript>'+(en?'This page has not joined the room. Live participation requires JavaScript. You can read the guide and return here.':'本页尚未加入房间。实时同游需要启用 JavaScript。你可以先读文字导览，再返回此处。')+'</p>'+huazangRoomLinks(en)+'</noscript></main>');
 return new Response(request.method==='HEAD'?null:body+logoutControl,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'same-origin','vary':'Cookie'}});
}
clueApp=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true,campusClues,huazangRoom:accounts?renderHuazangRoom:undefined});
console.log(JSON.stringify({origin,roomLink,rehearsal:origin+rehearsalPath,hostTicket:ticket}));
