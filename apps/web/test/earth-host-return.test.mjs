import assert from 'node:assert/strict';
import test from 'node:test';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('host routes retain the exact Request, env, ctx, response and single-use body through Earth',async()=>{
  const origin='https://main.invalid';
  const env={EARTH_ENABLED:'1'},ctx={context:Symbol('host')};
  for(const [path,method,status] of [
    ['/zh/login','GET',200],['/en/login','HEAD',302],['/api/auth/action','POST',403],
    ['/canon/zh?unit=sample&page=4','GET',200],['/fixture/independent-world/room','GET',404],
    ['/monastery/earthlike/entry','GET',503],['/preview/globes/entry','GET',401],
    ['/preview/globe?site=DG-23','GET',200],['/preview/globe/host-owned-resource','GET',404],
  ]){
    const request=new Request(origin+path,{method,headers:{cookie:'test=local-only'},body:method==='POST'?'opaque-form':null});
    const headers={'cache-control':'private, no-store','set-cookie':'local-test=1; HttpOnly','vary':'Cookie'};
    if(status===302)headers.location='/fixture/auth-return';
    const response=new Response(method==='HEAD'?null:'host body',{status,headers});
    let calls=0;
    const upstream={async fetch(req,e,c){
      calls++;assert.equal(this,upstream);assert.equal(req,request);assert.equal(e,env);assert.equal(c,ctx);
      if(method==='POST')assert.equal(await req.text(),'opaque-form');
      return response;
    }};
    const actual=await createMonasteryEntry(upstream,{enabled:true}).fetch(request,env,ctx);
    assert.equal(calls,1);assert.equal(actual,response);assert.equal(actual.bodyUsed,false);
    assert.equal(await actual.text(),method==='HEAD'?'':'host body');
  }
});
