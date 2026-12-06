import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {siteSources} from '../src/earth/site-evidence.mjs';
import {chaptersPath} from '../src/earth/world-chapters.mjs';
const origin='https://dharmagate.us';
const base={fetch:async()=>new Response(null,{status:404})};
test('chapters respect existing host ownership, flags, methods and exact paths',async()=>{
  const req=(suffix='',options={})=>new Request(origin+chaptersPath+suffix,options);
  const app=createMonasteryEntry(base,{enabled:true});
  assert.equal((await app.fetch(req())).status,200);
  assert.equal((await app.fetch(req('/emei',{method:'HEAD'}))).status,200);
  for(const request of [req('/unknown'),req('/emei/more'),req('',{method:'POST'}),req('',{headers:{rsc:'1'}})])assert.equal((await app.fetch(request)).status,404);
  assert.equal((await createMonasteryEntry(base).fetch(req())).status,404);
  const held=new Response(null,{status:401});
  assert.equal(await createMonasteryEntry({fetch:()=>held},{enabled:true}).fetch(req()),held);
});
test('chapter origin is validated and never supplied by a URL',async()=>{
  const app=createMonasteryEntry(base,{enabled:true});
  const guide='/monastery/earth/sites/DG-01/guide/huazang';
  for(const suffix of ['', '?chapter=nalanda','?chapter=emei&chapter=emei','?chapter=https://elsewhere.invalid']){
    assert.doesNotMatch(await(await app.fetch(new Request(origin+guide+suffix))).text(),/data-chapter-return/);
  }
  const html=await(await app.fetch(new Request(origin+guide+'?chapter=emei&lang=en'))).text();
  assert.match(html,/data-chapter-return href="\/monastery\/earth\/chapters\/emei\?lang=en"/);
});

test('a missing chapter source pauses its guide without breaking its deep link or the other chapter',async()=>{
  const app=createMonasteryEntry(base,{enabled:true});
  const get=async(path,lang)=>{
    const response=await app.fetch(new Request(origin+chaptersPath+path+'?lang='+lang));
    assert.equal(response.status,200);
    return response.text();
  };
  for(const [site,chapter,id,other] of [['DG-01','emei','emeishan-naming','nalanda'],['DG-28','nalanda','UNESCO-WHC-1502','emei']]){
    const original=siteSources[site];
    try{
      siteSources[site]=original.filter(source=>source.id!==id);
      for(const lang of ['zh','en']){
        const gate=await get('/'+chapter,lang);
        assert.doesNotMatch(gate,/data-chapter-guide|data-chapter-source/);
        assert.match(gate,/id="chapter-sources"/);
        assert.ok(gate.includes(lang==='zh'?'本页导览链接已停用':'The guide link on this page is unavailable'));
        assert.ok(gate.includes('data-switch-chapter href="'+chaptersPath+'/'+other+'?lang='+lang));
        assert.match(await get('/'+other,lang),/data-chapter-guide/);
        assert.match(await get('',lang),/data-gate/);
      }
    }finally{siteSources[site]=original}
    assert.match(await get('/'+chapter,'en'),/data-chapter-source/);
  }
});
