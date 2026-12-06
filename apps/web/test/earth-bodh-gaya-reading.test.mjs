import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('the Bodh Gaya reading returns to the requested site or named observation only',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const request=(suffix,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth/sites/DG-25?'+suffix,{method}));
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&view=text';
    const record=await(await request(query)).text();
    assert.match(record,/whc.unesco.org\/en\/list\/1056/);
    assert.match(record,/tourism.bihar.gov.in/);
    for(const stop of [0,1,2]){
      const read=query+'&reading=first-awakening'+(stop?'&area=intro-walk&stop='+stop:'');
      const html=await(await request(read)).text();
      assert.match(html,/<blockquote lang="pi">/);
      assert.match(html,/ud1\.1\/pli\/ms#1\.2/);
      assert.match(html,new RegExp('data-gaya-return href="[^"]*region=asia'+(stop?'&amp;area=intro-walk&amp;stop='+stop+'#observation-title':'#gaya-guide')+'"'));
      assert.equal(await(await request(read,'HEAD')).text(),'');
    }
    const duplicate=await(await request(query+'&reading=first-awakening&reading=first-awakening')).text();
    assert.doesNotMatch(duplicate,/data-gaya-return/);
    const badStop=await(await request(query+'&reading=first-awakening&area=intro-walk&stop=1&stop=2')).text();
    assert.match(badStop,/data-gaya-return href="[^"]*#gaya-guide"/);
  }
});
