import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouter} from '../src/create-router.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {brandFiles,brandRoot} from '../src/brand-entry.mjs';
const home='<!doctype html><html><head><meta charset="utf-8"></head><body><header><a href="/zh">已有导航</a></header><main><h1>旧首页内容</h1></main></body></html>';
const req=(path,opts)=>new Request('https://example.test'+path,opts);
const earth=createMonasteryEntry({fetch:async()=>new Response(null,{status:404})},{enabled:true});
const assets={fetch(r){assert.equal(r.headers.get('cookie'),null);const type=brandFiles.get(new URL(r.url).pathname.split('/').pop());return new Response(r.method==='HEAD'?null:'fixture',{headers:{'content-type':type}});}};
const build=(html=home,opts={})=>createRouter(earth,html,{worldEntry:true,brandEntry:true,...opts});
test('world and monastery are same-origin additions; original document survives disabled switches, missing inputs and restricted CSP',async()=>{
  for(const path of ['/','/bodi','/bodi/']){
    const html=await(await build().fetch(req(path,{headers:{cookie:'fixture=private'}}),{ASSETS:assets})).text();
    assert.match(html,/data-dg-brand-entry/);assert.match(html,/href="\/world\?lang=zh"/);assert.match(html,/href="\/monastery\/earth\?lang=zh"/);
    assert.match(html,/已有导航/);assert.match(html,/旧首页内容/);assert.doesNotMatch(html,/data-world-entry|<style/);
  }
  for(const env of [{},{ASSETS:assets,BRAND_ENTRY_ENABLED:'0'},{ASSETS:assets,WORLD_ENABLED:'0'},{ASSETS:assets,EARTH_ENABLED:'0'},
      {ASSETS:{fetch:()=>new Response(null,{headers:{'content-type':'text/html'}})}}]){
    assert.doesNotMatch(await(await build().fetch(req('/'),env)).text(),/data-dg-brand-entry/);
  }
  for(const tag of ['<base href="/other/">','<meta http-equiv="Content-Security-Policy" content="default-src none">']){
    const result=await(await build(home.replace('</head>',tag+'</head>')).fetch(req('/'),{ASSETS:assets})).text();
    assert.ok(result.includes(tag));assert.doesNotMatch(result,/data-dg-brand-entry/);
  }
  assert.equal(await(await build().fetch(req('/',{method:'HEAD'}),{ASSETS:assets})).text(),'');
  assert.equal((await build().fetch(req(brandRoot+'private.txt'),{ASSETS:assets})).status,404);
});

test('raw text, comments, quoted attributes and inert templates keep their original bytes on retained homes',async()=>{
  const script='<script>window.homeTemplate="<main></main></head>";</script>';
  const inert='<template><template><main></main></template></template>';
  const original=home.replace('</head>',script+'<!-- </head><main> --></head>')
    .replace('</header>','</header>'+inert+'<div title="a > <main> data-dg-brand-entry"></div>');
  for(const enabled of [true,false]){
    const result=await(await build(original,{brandEntry:enabled}).fetch(req('/'),{ASSETS:assets})).text();
    assert.ok(result.includes(original.slice(original.indexOf('<script>'),original.indexOf('</script>')+9)));
    assert.ok(result.includes(inert+'<div title="a > <main> data-dg-brand-entry"></div><main><nav'));
    if(enabled){
      assert.ok(result.includes('<!-- </head><main> --><link rel="stylesheet"'));
      assert.equal(await(await build(result).fetch(req('/'),{ASSETS:assets})).text(),result);
    }
  }
});

test('root entrance links and artwork accept equivalent MIME spellings from existing bindings',async()=>{
  const owner={fetch(){return new Response(null,{headers:{'content-type':'Text/HTML ; charset=UTF-8'}})}};
  const router=createRouter(owner,home,{worldEntry:true,brandEntry:true});
  const types=new Map(brandFiles);
  const env={ASSETS:{fetch(request){
    const type=types.get(new URL(request.url).pathname.slice(brandRoot.length));
    return new Response(request.method==='HEAD'?null:'fixture',{headers:{'content-type':type.toUpperCase()+' ; local=1'}});
  }}};
  const page=async()=>await (await router.fetch(req('/?lang=en'),env)).text();
  assert.match(await page(),/data-dg-brand-entry/);
  const image=await router.fetch(req(brandRoot+'world.webp'),env);
  assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/webp');
  types.set('world.webp','image/webp-extra');
  assert.equal((await router.fetch(req(brandRoot+'world.webp'),env)).status,404);
  const fallback=await page();
  assert.doesNotMatch(fallback,/data-dg-brand-entry/);
  assert.match(fallback,/data-monastery-entry/);
});
