import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('the Buddha Museum reading returns to the requested site or named observation only',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const request=(suffix,method='GET')=>app.fetch(new Request('https://local.invalid/monastery/earth/sites/DG-24?'+suffix,{method}));
  for(const lang of ['en','zh']){
    const query='lang='+lang+'&region=asia&view=text';
    const record=await(await request(query)).text();
    assert.match(record,/www.fgs.org.tw\/en\/templetour\/Index\/6/);
    assert.match(record,/www.fgsbmc.org.tw\/en\/about-origin.aspx/);
    for(const stop of [0,1,2]){
      const read=query+'&reading=heart-sutra'+(stop?'&area=intro-walk&stop='+stop:'');
      const html=await(await request(read)).text();
      assert.match(html,/<blockquote lang="lzh">/);
      assert.match(html,/T08n0251\.xml#L149-L150/);
      assert.match(html,new RegExp('data-fgs-return href="[^"]*region=asia'+(stop?'&amp;area=intro-walk&amp;stop='+stop+'#observation-title':'#fgs-guide')+'"'));
      assert.equal(await(await request(read,'HEAD')).text(),'');
    }
    const duplicate=await(await request(query+'&reading=heart-sutra&reading=heart-sutra')).text();
    assert.doesNotMatch(duplicate,/data-fgs-return/);
    const badStop=await(await request(query+'&reading=heart-sutra&area=intro-walk&stop=1&stop=2')).text();
    assert.match(badStop,/data-fgs-return href="[^"]*#fgs-guide"/);
  }
});
