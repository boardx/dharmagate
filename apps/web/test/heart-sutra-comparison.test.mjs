import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createOriginalsApplication} from '../src/originals-application.mjs';
const books=JSON.parse(await readFile(new URL('../data/originals-catalogue.json',import.meta.url)));
const app=createOriginalsApplication({books});
const path='/canon/originals/compare';
const fetch=(suffix,method='GET')=>app.fetch(new Request('https://dharmagate.us'+path+suffix,{method}));

test('paired readings keep their source edition and distinguish the unpaired passage in both orders',async()=>{
  assert.match(await(await fetch('')).text(),/href="\/canon\/originals\/compare\?witnesses=heart-sutra"/);
  for(const reverse of [false,true]){
    const suffix='?witnesses=heart-sutra'+(reverse?'&order=reverse':'');
    const html=await(await fetch(suffix)).text();
    const sections=Array.from(html.matchAll(/<section id="([^"]+)">([\s\S]*?)<\/section>/g));
    assert.deepEqual(sections.map(s=>s[1]),['opening','form','three-times','mantra']);
    for(const [,key,body] of sections){
      const ids=Array.from(body.matchAll(/\/T08\/(T08n025[01])\.xml#L/g),m=>m[1]);
      assert.deepEqual(ids,reverse?['T08n0251','T08n0250']:['T08n0250','T08n0251']);
      if(key==='three-times')assert.match(body,/未定位.*0848c09–0848c11/);
    }
    assert.equal(await(await fetch(suffix,'HEAD')).text(),'');
  }
  assert.equal((await fetch('?witnesses=heart-sutra&order=reverse&order=reverse')).status,400);
  assert.equal((await fetch('?witnesses=heart-sutra&left=fake')).status,400);
  assert.equal((await fetch('?witnesses=heart-sutra','POST')).status,405);
});
