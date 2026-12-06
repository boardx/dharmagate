import assert from 'node:assert/strict';
import test from 'node:test';
import {recoverHistoricalNavigation} from '../cloud-practice/historical-navigation.mjs';

test('established response and non-document callers keep their original result',()=>{
  for(const [path,status,options] of [
    ['/canon',200,{}],['/canon',403,{}],['/canon',503,{}],['/explore',404,{method:'POST'}],
    ['/whitepaper',404,{headers:{rsc:'1'}}],['/canon',404,{headers:{accept:'application/json'}}],
    ['/articles/unobserved',404,{}],['/explore/research/private',404,{}]
  ]){
    const original=new Response(null,{status});
    assert.equal(recoverHistoricalNavigation(new Request('https://local.invalid'+path,options),original),original);
  }
});
test('article alias preserves query and an English return path is available when the target is missing',async()=>{
  const request=path=>new Request('https://local.invalid'+path);
  const original=new Response(null,{status:404});
  assert.equal(recoverHistoricalNavigation(request('/articles?q=a%2Fb'),original).headers.get('location'),'/en/articles?q=a%2Fb');
  const unavailable=recoverHistoricalNavigation(request('/explore?kind=school&lang=en'),original);
  assert.equal(unavailable.status,404);
  assert.match(await unavailable.text(),/Buddhist schools.*href="\/\?lang=en"/s);
  const head=recoverHistoricalNavigation(new Request('https://local.invalid/whitepaper',{method:'HEAD'}),original);
  assert.equal(head.status,404);
  assert.equal(await head.text(),'');
});
