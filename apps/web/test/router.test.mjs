import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../src/create-router.mjs';

test('new document entry paths support GET/HEAD without invoking legacy', async () => {
  const router = createRouter({ fetch() { throw Error('legacy must not run'); } }, '<main>new landing</main>');
  for (const path of ['/', '/bodi', '/bodi/']) {
    for (const method of ['GET', 'HEAD']) {
      const res = await router.fetch(new Request(`https://example.invalid${path}`, { method }), {}, {});
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal(await res.text(), method === 'HEAD' ? '' : '<main>new landing</main>');
    }
  }
});

test('legacy requests preserve object identity, body, callbacks and execution bindings', async () => {
  const env = Object.freeze({ testOnly: true });
  const ctx = Object.freeze({ testOnly: true });
  const res = new Response('legacy');
  let expected;
  const router = createRouter({ fetch(req, e, c) {
    assert.equal(req, expected); assert.equal(e, env); assert.equal(c, ctx); return res;
  } }, 'new');
  for (const path of ['/zh', '/en/agents/Zen', '/zh/library', '/zh/articles', '/api/auth/callback/provider', '/ws/realtime', '/_next/static/file.js', '/unknown']) {
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
      expected = new Request(`https://example.invalid${path}?preserve=1`, {
        method, headers: { 'x-test': 'preserve' }, ...(method === 'GET' ? {} : { body: 'preserve body' })
      });
      assert.equal(await router.fetch(expected, env, ctx), res);
    }
  }
});

test('root mutations and RSC navigation remain on legacy', async () => {
  const res = new Response('legacy'); let count = 0;
  const router = createRouter({ fetch() { count++; return res; } }, 'new');
  for (const options of [{method:'POST',body:'action'}, {headers:{RSC:'1'}}, {headers:{'Next-Router-State-Tree':'tree'}}])
    assert.equal(await router.fetch(new Request('https://example.invalid/', options), {}, {}), res);
  assert.equal(count, 3);
});

test('the original owner handles internal navigation on home aliases and opted-in world and admin entries', async () => {
  const markers={
    rsc:'1','next-router-state-tree':'tree','next-router-prefetch':'1',
    'next-router-segment-prefetch':'/segment','next-action':'action','next-url':'/zh/library',
    purpose:'prefetch','sec-purpose':'prefetch',upgrade:'websocket'
  };
  const env={},ctx={};
  for(const path of ['/','/bodi','/bodi/','/world','/world/','/admin']){
    for(const method of ['GET','HEAD']){
      for(const [name,value] of Object.entries(markers)){
        const req=new Request('https://example.invalid'+path+'?lang=en',{method,headers:{[name]:value}});
        const original=new Response(null,{status:404,headers:{'cache-control':'private'}});
        let calls=0;
        const router=createRouter({fetch(received,bindings,execution){
          calls++;assert.equal(received,req);assert.equal(bindings,env);assert.equal(execution,ctx);
          return original;
        }},'<main>Home</main>',{worldEntry:true,brandEntry:true,operationsWorkbench:{adminHome:true,fetch(){return new Response('admin home');}}});
        assert.equal(await router.fetch(req,env,ctx),original,method+' '+path+' '+name);
        assert.equal(calls,1);
      }
    }
  }
});

test('legacy owners receive requests that explicitly exclude an HTML document',async()=>{
  for(const path of ['/','/bodi','/bodi/','/world','/world/','/admin']){
    for(const method of ['GET','HEAD']){
      for(const accept of ['application/json','text/html;q=0, */*;q=1']){
        const req=new Request('https://example.invalid'+path,{method,headers:{accept}});
        const response=new Response(null,{status:404,headers:{vary:'Accept'}});
        let calls=0;
        const router=createRouter({fetch(received){
          assert.equal(received,req);calls++;return response;
        }},'new home',{worldEntry:true,operationsWorkbench:{adminHome:true,fetch(){return new Response('admin');}}});
        assert.equal((await router.fetch(req,{},{}))===response,true,method+' '+path+' '+accept);
        assert.equal(calls,1);
      }
    }
  }
});
