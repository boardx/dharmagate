// Local boundary regression for the recovered landing router and its injected legacy handler.
// node tools/cloud-navigation/check-legacy-route-register.mjs [relative-routes.json]
// Optional owner input: [{"path":"/original/path","methods":["GET","HEAD"]}]. No network calls are made.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {SITE_NAV_ITEMS} from '../../apps/web/src/site-navigation.mjs';

const origin='https://localhost.invalid';
const env=Object.freeze({local:true}),ctx=Object.freeze({local:true});
const landing='<main id="local-new-landing">local owner-provided landing fixture</main>';
const homepage=new Set(['/','/bodi','/bodi/']);
const catalog=new Map();
function register(path,methods,source){
  const url=new URL(path,origin);
  assert(path.startsWith('/')&&!path.startsWith('//')&&url.origin===origin&&!url.hash,'Expected a local route and optional query');
  assert(Array.isArray(methods)&&methods.length,'Expected at least one method');
  const entry=catalog.get(path)||{methods:new Set(),sources:new Set()};
  for(const method of methods){
    assert(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(method),'Unsupported method');
    entry.methods.add(method);
  }
  entry.sources.add(source);catalog.set(path,entry);
}
for(const path of homepage)register(path,['GET','HEAD','POST'],'apps/web/src/create-router.mjs');
for(const {href} of SITE_NAV_ITEMS)register(href,['GET','HEAD'],'apps/web/src/site-navigation.mjs');
const soundRoot=new URL('../../apps/web/public/practice-audio/',import.meta.url);
const recordings=JSON.parse(await readFile(new URL('licenses.json',soundRoot)));
const bodies=new Map();
for(const {mediaUrl,file} of recordings.recordings){
  assert.match(file,/^[a-z0-9.-]+$/i);
  bodies.set(mediaUrl,await readFile(new URL(file,soundRoot)));
  register(mediaUrl,['GET','HEAD'],'apps/web/public/practice-audio/licenses.json');
}
// The restored Mac caller requests an invitation. Its server and any provider
// callback are separate dependencies; this register exercises transport only.
const invite='/auth-v2/invite/request';
register(invite,['POST'],'Mac apps/web/src/chant/community-client.mjs (observed caller; server unavailable)');
for(const path of ['/zh/login','/en/login'])register(path,['GET'],'Mac apps/web/src/account-auth/access-recovery.mjs (observed login link; server unavailable)');
const callback='/api/auth/callback/provider?state=dev%2Bstate&code=local%2Fcode';
register(callback,['GET','POST'],'apps/web/test/router.test.mjs (synthetic callback provider)');
register('/_next/static/file.js',['GET','HEAD'],'apps/web/test/router.test.mjs (synthetic chunk)');
register('/ws/realtime',['GET'],'apps/web/test/router.test.mjs (synthetic upgrade)');
if(process.argv[2]){
  const entries=JSON.parse(await readFile(process.argv[2]));
  assert(Array.isArray(entries),'Expected a JSON array');
  for(const entry of entries)register(entry.path,entry.methods,'supplied local register');
}

const report=[];
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const [path,{methods,sources}] of catalog){
  const url=new URL(path,origin);
  for(const method of methods){
    const variants=['normal'];
    if(homepage.has(url.pathname)&&['GET','HEAD'].includes(method))variants.push('rsc','state-tree');
    if(bodies.has(url.pathname)&&method==='GET')variants.push('range','conditional');
    for(const variant of variants){
      const headers={'x-local-marker':'unchanged'};
      if(variant==='rsc')headers.rsc='1';
      if(variant==='state-tree')headers['next-router-state-tree']='development-tree';
      if(variant==='range')headers.range='bytes=0-7';
      if(variant==='conditional')headers['if-none-match']='"local-audio"';
      if(path==='/ws/realtime')headers.upgrade='websocket';
      if(path===invite){headers['content-type']='application/json';headers['x-dg-auth']='1';}
      const body=path===invite?JSON.stringify({email:'reader@example.invalid',inviteToken:'development-fixture'}):['GET','HEAD','OPTIONS'].includes(method)?undefined:'opaque=one%2Btwo&name=first&name=second';
      const req=new Request(url,{method,headers,body});
      let priorResponse,calls=0;
      const router=createRouter({async fetch(received,bindings,execution){
        calls++;
        assert.equal(received,req);assert.equal(bindings,env);assert.equal(execution,ctx);
        assert.equal(received.url,url.href);assert.equal(await received.text(),body??'');
        if(path===invite){assert.equal(received.headers.get('x-dg-auth'),'1');assert.equal(received.headers.get('content-type'),'application/json');}
        // The legacy fixture deliberately serves stale root HTML and keeps its own asset/cache/redirect behavior.
        const bytes=bodies.get(url.pathname);
        if(bytes){
          priorResponse=new Response(variant==='conditional'||method==='HEAD'?null:variant==='range'?bytes.subarray(0,8):bytes,
            {status:variant==='conditional'?304:variant==='range'?206:200,headers:{etag:'"local-audio"'}});
        }else if(path===callback){
          priorResponse=new Response(null,{status:303,headers:{location:'/local-return','set-cookie':'local-fixture=ok; HttpOnly'}});
        }else{
          priorResponse=new Response(method==='HEAD'?null:'legacy-static-fixture',{status:200,headers:{'x-legacy-fixture':'1'}});
        }
        return priorResponse;
      }},landing);
      const res=await router.fetch(req,env,ctx);
      const owns=homepage.has(url.pathname)&&['GET','HEAD'].includes(method)&&variant==='normal';
      assert.equal(calls,owns?0:1);
      if(owns){
        assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');
        assert.equal(await res.text(),method==='HEAD'?'':landing);
      }else{
        assert.equal(res,priorResponse);
        if(path===callback){assert.equal(res.headers.get('location'),'/local-return');assert.match(res.headers.get('set-cookie'),/HttpOnly/);}
        if(bodies.has(url.pathname)){
          const expected=method==='HEAD'||variant==='conditional'?Buffer.alloc(0):bodies.get(url.pathname);
          const actual=Buffer.from(await res.arrayBuffer());
          assert.deepEqual(actual,variant==='range'?expected.subarray(0,8):expected);
        }
      }
      report.push({path,method,variant,source:[...sources],owner:owns?'landing':'injected-legacy',status:res.status});
    }
  }
}
// Exercise the available portal implementation in addition to the request-identity fixture.
const portal=createPublicPortalApplication(),wrapped=createRouter(portal,landing),served=[];
const portalPaths=new Set(['/zh/library','/zh/practice']);
for(const path of portalPaths){
  for(const method of ['GET','HEAD']){
    const request=()=>new Request(origin+path,{method});
    const before=await portal.fetch(request()),after=await wrapped.fetch(request(),env,ctx);
    assert.equal(before.status,200);assert.equal(after.status,before.status);
    assert.deepEqual([...after.headers],[...before.headers]);
    const bytes=Buffer.from(await after.arrayBuffer());
    assert.deepEqual(bytes,Buffer.from(await before.arrayBuffer()));
    served.push({path,method,sha256:checksum(bytes),bytes:bytes.length});
    if(method==='GET'&&before.headers.get('content-type')?.includes('text/html')){
      for(const match of bytes.toString().matchAll(/(?:href|src)="(\/_dharmagate\/portal\/[^"#?]+)"/g))portalPaths.add(match[1]);
    }
  }
}
assert.ok(portalPaths.has('/_dharmagate/portal/style.css'));
console.log(JSON.stringify({scope:'Router boundary with injected local legacy handler; callback provider and chunk are synthetic examples',
  registeredPaths:catalog.size,cases:report.length,publicAudio:Object.fromEntries([...bodies].map(([path,bytes])=>[path,checksum(bytes)])),
  recoveredPortalComparisons:served,rows:report},null,2));
