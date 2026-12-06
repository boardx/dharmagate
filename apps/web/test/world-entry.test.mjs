import assert from 'node:assert/strict';
import test from 'node:test';
import {createRouter} from '../src/create-router.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

const origin='https://example.test';
const request=(path,options)=>new Request(origin+path,options);
const home='<!doctype html><main><h1>Home</h1></main>';
test('opted-in document displays live same-origin routes and can recover with only its main-site return',async()=>{
  const legacy={fetch:async()=>new Response(null,{status:404})},earth=createMonasteryEntry(legacy,{enabled:true});
  const router=createRouter(earth,home,{worldEntry:true});
  assert.match(await(await router.fetch(request('/?lang=en'))).text(),/data-world-entry href="\/world\?lang=en"/);
  const opened=await router.fetch(request('/world?lang=en'));assert.match(opened.headers.get('cache-control'),/no-store/);
  const html=await opened.text();assert.match(html,/data-world-chapters/);assert.doesNotMatch(html,/data-world-calendar/);
  assert.match(html,/data-main-return href="\/\?lang=en">Return to the main site/);
  assert.match(await(await router.fetch(request('/world?lang=en'),{EARTH_ENABLED:'0'})).text(),/currently unavailable/);
  assert.equal(await(await router.fetch(request('/'),{WORLD_ENABLED:'0'})).text(),home);
  assert.equal((await router.fetch(request('/world'),{WORLD_ENABLED:'0'})).status,404);
  assert.equal((await createRouter(earth,home).fetch(request('/world'))).status,404);
});
test('old owner, content boundaries and broken destinations preserve normal requests',async()=>{
  for(const [status,fields] of [[200,{}],[301,{location:'/old-world'}],[401,{}],[403,{}],[404,{'set-cookie':'signed-out=1'}],[404,{'www-authenticate':'Bearer'}],[503,{}]]){
    const held=new Response('prior',{status,headers:fields}),router=createRouter({fetch:()=>held},home,{worldEntry:true});
    assert.equal(await router.fetch(request('/world')),held);
  }
  const delegation=new Response(null,{status:404});
  const router=createRouter({fetch:()=>delegation},home,{worldEntry:true,operationsWorkbench:{fetch(){throw Error('unavailable');}}});
  for(const [path,opts] of [['/world/room',{}],['/world.js',{}],['/world',{method:'POST'}],['/world',{headers:{rsc:'1'}}],['/world',{headers:{'next-action':'1'}}],['/world',{headers:{purpose:'prefetch'}}]]){
    assert.equal(await router.fetch(request(path,opts)),delegation);
  }
  const broken=await router.fetch(request('/world?lang=en'));assert.equal(broken.status,200);assert.match(await broken.text(),/currently unavailable/);
  assert.equal(await(await router.fetch(request('/world/',{method:'HEAD'}))).text(),'');
});

test('text home offers independent available destinations and the chapter reading round trip retains only a valid calendar page',async()=>{
  const earth=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const router=createRouter(earth,home,{worldEntry:true});
  const read=async(path,env)=>await(await router.fetch(request(path),env)).text();
  assert.match(await read('/?lang=en'),/data-monastery-entry href="\/monastery\/earth\?lang=en"/);
  assert.doesNotMatch(await read('/?lang=en',{EARTH_ENABLED:'0'}),/data-monastery-entry/);
  const chapters='/monastery/earth/chapters',scene=chapters+'/pure-land';
  for(const query of ['calendarPage=12','calendarPage=12&calendarPage=13','calendarPage=-1']){
    const base='?lang=en&'+query;
    for(const [path,selector] of [[chapters+base,'id="pure-land"'],[scene+base,'id="walk-entry"'],
      [scene+'/walk'+base,'data-walk-return'],[scene+base+'&observation=trees&walk=abcdef012345abcdef012345','data-resume-walk']]){
      const html=await read(path);
      const link=html.slice(html.indexOf(selector)).match(/href="([^"]+)"/);
      assert.ok(link);
      assert.equal(link[1].includes('calendarPage=12'),query==='calendarPage=12');
    }
    const passage=await read(scene+base+'&observation=trees');
    assert.doesNotMatch(passage,/data-resume-walk/);
    assert.equal(passage.includes('calendarPage=12'),query==='calendarPage=12');
  }
});
