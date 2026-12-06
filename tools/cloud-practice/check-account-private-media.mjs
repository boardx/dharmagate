// From the repository root: node tools/cloud-practice/check-account-private-media.mjs <node_modules containing miniflare>
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {storageKey} from '../../apps/web/src/catalog-model.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const {Miniflare}=await import(resolve(process.argv[2],'miniflare/dist/src/index.js'));
const {chromium}=createRequire(import.meta.url)('playwright');
const directory=await mkdtemp(join(tmpdir(),'dg-private-audio-'));
const keys=join(directory,'accounts');
const mf=new Miniflare({modules:true,host:'127.0.0.1',port:0,script:'export default {fetch(){return new Response(null,{status:404})}}',
  compatibilityDate:'2025-11-18',r2Buckets:['PRIVATE_MEDIA']});
let host,browser,peer;
try{
  await provisionDevelopmentAccounts(keys);
  const folder='apps/web/public/practice-audio';
  const manifest=JSON.parse(await readFile(join(folder,'licenses.json'),'utf8'));
  const recording=manifest.recordings.find(row=>row.id==='recorded-bowl-struck');
  assert.equal(recording.licenseVerified,true);
  const bytes=await readFile(join(folder,recording.file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),recording.sha256);
  const asset={id:'owner-bowl',title:'个人资料 · 击钵',assetId:'owner-recording',sourceId:recording.id,contentVersion:'v1',
    tenantId:'local-development',ownerId:'local-demo',author:recording.author,license:recording.license,
    mime:recording.mime,bytes:bytes.length,digest:recording.sha256};
  const bucket=await mf.getR2Bucket('PRIVATE_MEDIA');
  const key=storageKey({...asset,kind:'normalized',sha256:asset.digest});
  await bucket.put(key,new Uint8Array(bytes).buffer,{sha256:asset.digest});
  let allowed=true,storageOffline=false,slowRead=null;
  const binding={head:key=>bucket.head(key),async get(key,options){
    if(storageOffline)throw Error('simulated storage interruption');
    const object=await bucket.get(key,options);
    if(!slowRead||!object.body)return object;
    const control=slowRead,bytes=new Uint8Array(await new Response(object.body).arrayBuffer());
    let first=true;
    return {...object,body:new ReadableStream({
      async pull(controller){
        if(first){first=false;controller.enqueue(bytes.slice(0,8));return;}
        await control.resume.promise;
        if(!control.closed){controller.enqueue(bytes.slice(8));controller.close();}
      },
      cancel(){control.closed=true;control.resume.resolve();control.cancelled.resolve();}
    })};
  }};
  const captionId='development-bowl-caption',captionText='[击钵声]';
  const track={assetId:captionId,mediaAssetId:asset.assetId,mediaId:asset.id,mediaDigest:asset.digest,label:'本地开发字幕',lang:'zh-CN'};
  const privateMedia={bucket:binding,assets:[asset],tracks:[track],loadCues:async(id,digest)=>id===captionId&&digest===asset.digest?[{startMs:100,endMs:900,text:captionText}]:null,ledger:{getCurrent(id){
    return [captionId,asset.assetId].includes(id)&&allowed?{assetId:id,status:'approved',rightsVersion:1,expiresAt:null,
      evidence:{snapshotSha256:createHash('sha256').update(id===captionId?captionText:JSON.stringify(recording)).digest('hex'),reviewedBy:'development-fixture'},permissions:{public_display:'allowed'}}:null;
  }}};
  await assert.rejects(startStewardPreview({fixtureAccounts:true,privateMedia}),/CREDENTIAL_BOUND_PRIVATE_MEDIA_REQUIRED/);
  host=await startStewardPreview({credentialFile:join(keys,'bindings.json'),privateMedia});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const stream=host.origin+'/practice/media/'+asset.id+'/stream';
  const read=()=>page.request.get(stream,{headers:{Range:'bytes=0-15'}});
  async function login(subject){
    await page.goto(host.origin+'/zh/login');
    await page.getByLabel('账户凭据').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();
    await page.getByRole('link',{name:'返回主站'}).click();
    await page.getByRole('link',{name:'影音播放'}).click();
  }
  assert.equal((await read()).status(),404);
  await login('local-demo');
  storageOffline=true;
  const interrupted=await read();
  assert.equal(interrupted.status(),503);
  assert.equal(interrupted.headers()['retry-after'],'60');
  assert.equal(interrupted.headers()['cache-control'],'private, no-store');
  assert.equal(await interrupted.text(),'');
  const head=await page.request.head(stream);
  assert.equal(head.status(),200); // Metadata is readable while the body backend is unavailable.
  await page.getByRole('link',{name:asset.title}).click();
  await page.locator('#retry-media').waitFor({state:'visible'});
  allowed=false;assert.equal((await read()).status(),404);allowed=true;
  storageOffline=false;
  await page.locator('#retry-media').tap();
  await page.waitForFunction(()=>player.currentTime>0.2&&player.webkitAudioDecodedByteCount>0);
  const decoded=await page.locator('#player').evaluate(el=>{el.pause();return el.webkitAudioDecodedByteCount});
  const captionPath=stream.replace(/stream$/,'captions.vtt');
  const captions=page.locator('#current-caption'),toggle=page.getByLabel('显示同步字幕');
  await page.locator('#player').evaluate(el=>{el.currentTime=0.5});
  await page.waitForFunction(text=>document.querySelector('#current-caption').textContent===text,captionText);
  assert.equal(await captions.isVisible(),true);
  await toggle.uncheck();assert.equal(await captions.isVisible(),false);
  await toggle.check();
  await page.waitForFunction(text=>document.querySelector('#current-caption').textContent===text,captionText);
  await page.locator('#player').evaluate(el=>{el.currentTime=1.1});
  await page.waitForFunction(()=>document.querySelector('#current-caption').textContent==='');
  assert.equal(await page.locator('form input[name="q"]').count(),0);
  assert.equal((await page.request.get(captionPath)).status(),200);
  const authorized=await read();
  assert.equal(authorized.status(),206);
  assert.deepEqual(await authorized.body(),bytes.subarray(0,16));
  assert.equal(authorized.headers()['cache-control'],'private, no-store');
  assert.ok(!(await page.content()).includes(key));
  const cookie=(await page.context().cookies()).find(c=>c.name==='dg_steward_dev');
  slowRead={resume:Promise.withResolvers(),cancelled:Promise.withResolvers(),closed:false};
  const abort=new AbortController();
  let first;
  try{
    const r=await fetch(stream,{headers:{cookie:cookie.name+'='+cookie.value,range:'bytes=0-63'},
      signal:AbortSignal.any([abort.signal,AbortSignal.timeout(3000)])});
    assert.equal(r.status,206);first=(await r.body.getReader().read()).value;
    assert.deepEqual(Buffer.from(first),bytes.subarray(0,8));
    abort.abort();
    await Promise.race([slowRead.cancelled.promise,new Promise((_,reject)=>{
      const timer=setTimeout(()=>reject(Error('storage stream not cancelled')),3000);timer.unref();
    })]);
  }finally{slowRead.resume.resolve();slowRead=null;}
  const foreign=await context.newPage();
  // A second loopback port is cross-origin but same-site, so Strict cookies can still travel.
  peer=createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.end('<button>Play public audio</button><audio></audio>');});
  await new Promise(resolve=>peer.listen(0,'127.0.0.1',resolve));
  await foreign.goto('http://127.0.0.1:'+peer.address().port+'/');
  const cdp=await context.newCDPSession(foreign);
  await cdp.send('Network.enable');
  const metadata=new Map(),statuses=new Map();
  let streamRequest;
  cdp.on('Network.requestWillBeSent',event=>{if(event.request.url===stream)streamRequest=event.requestId;});
  cdp.on('Network.requestWillBeSentExtraInfo',event=>metadata.set(event.requestId,event.headers));
  cdp.on('Network.responseReceivedExtraInfo',event=>statuses.set(event.requestId,event.statusCode));
  const denied=await foreign.evaluate(async target=>{
    try{await fetch(target,{credentials:'include'});return false;}catch(e){return e.name==='TypeError';}
  },stream);
  assert.ok(denied);assert.equal(statuses.get(streamRequest),404);
  const sent=Object.fromEntries(Object.entries(metadata.get(streamRequest)).map(([k,v])=>[k.toLowerCase(),v]));
  assert.equal(sent['sec-fetch-site'],'same-site');assert.ok(sent.cookie?.includes(cookie.name+'='));
  await foreign.evaluate(target=>{
    const audio=document.querySelector('audio');audio.src=target;
    document.querySelector('button').onclick=()=>audio.play();
  },host.origin+recording.mediaUrl);
  await foreign.getByRole('button').tap();
  await foreign.waitForFunction(()=>document.querySelector('audio').currentTime>0.1);
  await foreign.close();
  allowed=false;
  assert.equal((await read()).status(),404);
  assert.equal((await page.request.get(captionPath)).status(),404);
  allowed=true;
  await login('local-reviewer');
  assert.equal(await page.getByRole('link',{name:asset.title}).count(),0);
  assert.equal((await read()).status(),404);
  assert.equal((await fetch(stream,{headers:{cookie:cookie.name+'='+cookie.value,range:'bytes=0-15'}})).status,404);
  await login('local-demo');
  const expired=(await page.context().cookies()).find(c=>c.name==='dg_steward_dev');
  host.expireSession(expired.value);
  assert.equal((await read()).status(),404);
  console.log(JSON.stringify({entry:'/',asset:recording.id,sha256:recording.sha256,localR2:true,credentialBound:true,interrupted:503,retryAfterSeconds:60,manualRecovery:true,firstRangeBytesBeforeEnd:first.length,storageCancelled:true,sameSiteCrossOriginWithCookie:404,publicCrossOriginNativePlayback:true,
    visibleCaption:captionText,hiddenOnToggle:true,clearedAfterCue:true,displayWithoutIndexing:true,withdrawnCaption:404,ownerRange:206,decodedBytes:decoded,anonymous:404,withdrawn:404,otherReviewer:404,previousSession:404,expired:404,browser:browser.version()}));
}finally{peer?.closeAllConnections();peer?.close();await browser?.close();await host?.close();await mf.dispose();await rm(directory,{recursive:true,force:true});}
