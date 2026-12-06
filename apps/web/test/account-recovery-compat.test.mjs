import test from 'node:test';
import assert from 'node:assert/strict';
import {accountAccessRecovery} from '../src/account-auth/access-recovery.mjs';

const url='https://dharmagate.us/zh/account';
test('retain existing HTML and XHTML account errors with their forms and headers',async()=>{
  for(const type of ['Text/HTML; Charset=UTF-8','application/xhtml+xml','TEXT/HTML']){
    const request=new Request(url);
    const form='<form action="/zh/login"><button>登录</button></form>';
    const old=new Response(form,{status:401,headers:{'content-type':type,vary:'Accept-Language'}});
    const result=accountAccessRecovery(request,old);
    assert.equal(result,old);
    assert.equal(await result.text(),form);
  }
});
test('an explicit non-document account lookup keeps its upstream format',async()=>{
  const old=Response.json({status:'sign-in-required'},{status:401});
  for(const accept of ['application/json','text/html;q=0, */*;q=1','text/plain, application/xhtml+xml']){
    const request=new Request(url,{headers:{accept}});
    assert.equal(accountAccessRecovery(request,old),old);
  }
});
test('document recovery honors prior cache variants and wildcard responses',async()=>{
  for(const [prior,expected] of [['Accept-Language, cookie','Accept-Language, cookie, Origin, Accept'],['*','*'],[null,'Cookie, Origin, Accept']]){
    const request=new Request(url,{headers:{accept:'text/html, application/xhtml+xml'}});
    const old=new Response(null,{status:401,headers:prior?{vary:prior}:{}});
    const result=accountAccessRecovery(request,old);
    assert.equal(result.status,401);assert.equal(result.headers.get('vary'),expected);
    assert.match(await result.text(),/href="\/zh\/login"/);
  }
});

test('retrying an unavailable account deep link retains its query on the same origin',async()=>{
 for(const [lang,path] of [['en','/study/'],['zh','/account']]){
  const address='https://dharmagate.us'+path+'?lang='+lang+'&page=2&section=synthetic-bookmarks';
  const response=accountAccessRecovery(new Request(address),new Response(null,{status:503}));
  const html=await response.text(),label=lang==='en'?'Read this page again':'重新读取此页面';
  const href=html.match(new RegExp('<a href="([^"]*)">'+label+'</a>'))?.[1];
  assert.equal(new URL(href,address).href,address);
  assert.ok(!html.includes('synthetic-bookmarks'),'no private query copied into recovery content');
 }
});
