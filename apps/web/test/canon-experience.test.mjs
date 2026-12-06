import test from 'node:test';import assert from 'node:assert/strict';import {createFullCanonLibrary}from'../src/full-canon-library.mjs';import {canonTreeClient}from'../src/canon-tree.mjs';import{transformCanonControls,createCanonExperienceWorker}from'../src/canon-experience/worker.mjs';
import {readFile} from 'node:fs/promises';
const assets = {
 css: await readFile(new URL('../src/canon-experience/reading.css', import.meta.url), 'utf8'),
 client: await readFile(new URL('../src/canon-experience/client.js', import.meta.url), 'utf8'),
 oldTreeClient: canonTreeClient,
 newTreeClient: canonTreeClient + '\n/* synthetic tree enhancement */',
};
test('transforms actual owned catalogue client while preserving byte/model integrity checks',async()=>{
 const app=createFullCanonLibrary({bootstrap:{commit:'a'.repeat(40)},readObject:async()=>null}),source=await(await app.fetch(new Request('https://x/canon/zh/client.js'))).text();const script=transformCanonControls(source,assets);assert.doesNotThrow(()=>new Function(script));for(const value of ['bytes.byteLength!==manifest.sourceBytes','manifest.rawSha256','manifest.readingSha256','manifest.expectedPages','publicationEligible!==true'])assert.ok(script.includes(value),value);assert.match(script,/dharmagate:go-page/);assert.match(script,/Number\.isSafeInteger\(next\)/);assert.match(script,/cataloguePage.*params.get\('cataloguePage'\)/);assert.match(script,/live.get\('expanded'\)/);assert.match(script,/重試載入原文/);assert.match(script,/requestAnimationFrame/);
 assert.throws(()=>transformCanonControls('unknown frontend',assets),/BASE_MISMATCH/);assert.throws(()=>transformCanonControls(source+source,assets),/BASE_MISMATCH/);
});
test('presentation overlay never replaces raw XML, private routes or non-HTML responses',async()=>{
 const bytes=new Uint8Array([0,1,254,255]);const base={fetch:async()=>new Response(bytes,{headers:{'content-type':'application/xml','etag':'original'}})};const app=createCanonExperienceWorker(base,assets);const r=await app.fetch(new Request('https://x/canon/zh/api/source/T01n0001'));assert.equal(r.headers.get('etag'),'original');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);
 const privateApp=createCanonExperienceWorker({fetch:async()=>new Response('private',{status:401})},assets);assert.equal((await privateApp.fetch(new Request('https://x/api/user/profile'))).status,401);assert.equal((await app.fetch(new Request('https://x/reading-experience/client.js',{method:'POST'}))).status,405);
 const client = await app.fetch(new Request('https://x/reading-experience/client.js'));
 assert.equal(client.status, 200);
 assert.equal(await client.text(), assets.client);
});
test('style enhancement appends to existing nonce style and retains flow styles/CSP',async()=>{
 const Original=globalThis.HTMLRewriter;let appended='';globalThis.HTMLRewriter=class{on(selector,handler){assert.equal(selector,'style[data-reading-style]');handler.element({append(value,options){assert.equal(options.html,true);appended=value},setInnerContent(){throw Error('MUST_NOT_REPLACE_FLOW_STYLE')}});return this}transform(response){return response}};
 try{const old='<style nonce="synthetic" data-reading-style>.canon-flow-block{white-space:pre-wrap}</style><body>Original</body>';const app=createCanonExperienceWorker({fetch:async()=>new Response(old,{headers:{'content-type':'text/html','content-security-policy':"style-src 'nonce-synthetic'",etag:'old'}})},assets);const r=await app.fetch(new Request('https://x/canon/zh'));assert.equal(appended,assets.css);assert.equal(r.headers.get('etag'),null);assert.equal(r.headers.get('content-security-policy'),"style-src 'nonce-synthetic'");assert.match(await r.text(),/canon-flow-block/)}finally{globalThis.HTMLRewriter=Original}
});
