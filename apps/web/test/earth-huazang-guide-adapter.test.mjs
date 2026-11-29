import test from 'node:test';import assert from 'node:assert/strict';
import {attachHuazangGuide} from '../src/earth/huazang-guide-adapter.mjs';
const url='https://dharmagate.us/monastery/earth/sites/DG-01/guide/huazang';
test('exact missing route added; original binding, receiver and exports retained',async()=>{
 const env={},ctx={},base={marker:7,fetch(req,e,c){assert.equal(this,base);assert.equal(e,env);assert.equal(c,ctx);return new Response('missing',{status:404})}};
 const app=attachHuazangGuide(base);assert.equal(app.marker,7);
 const response=await app.fetch(new Request(url),env,ctx);assert.equal(response.status,200);assert.match(await response.text(),/DharmaGate/);
});
test('existing pages, authentication, errors and unrelated routes remain identical responses',async()=>{
 for(const status of [200,301,401,403,500]){const expected=new Response('original',{status});const app=attachHuazangGuide({fetch:()=>expected});assert.equal(await app.fetch(new Request(url)),expected)}
 const expected=new Response('missing',{status:404}),app=attachHuazangGuide({fetch:()=>expected});assert.equal(await app.fetch(new Request('https://dharmagate.us/monastery/earth/sites/DG-01')),expected);
});
test('internal framework and upgrade requests never replaced',async()=>{
 for(const name of ['rsc','next-router-state-tree','next-router-prefetch','next-router-segment-prefetch','next-url','purpose','sec-purpose','next-action','upgrade']){const response=new Response('framework',{status:404});assert.equal(await attachHuazangGuide({fetch:()=>response}).fetch(new Request(url,{headers:{[name]:'1'}})),response)}
});
test('unsupported method on missing route gets405; source failure not hidden',async()=>{
 assert.equal((await attachHuazangGuide({fetch:()=>new Response(null,{status:404})}).fetch(new Request(url,{method:'POST'}))).status,405);
 const failure=Error('unavailable');await assert.rejects(attachHuazangGuide({fetch:()=>{throw failure}}).fetch(new Request(url)),e=>e===failure);
});
