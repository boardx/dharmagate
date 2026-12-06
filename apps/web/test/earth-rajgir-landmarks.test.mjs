import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {regionalReviews} from '../src/earth/regional-position-review.mjs';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});

test('Rajgir landmark index, trail and distinct Nalanda campus share the Bihar archive',async()=>{
  for (const lang of ['zh','en']) {
    const res=await app.fetch(new Request('https://example.test/monastery/earth/sites/DG-28?lang='+lang+'&view=text'));
    const html=await res.text();
    for(const [id,dms] of [
      ['venu','25°0′55.29″ N, 85°25′6.51″ E'],['ajatashatru','25°1′3.72″ N, 85°25′15.04″ E'],
      ['ashokan','25°1′13.10″ N, 85°24′51.95″ E'],['baithka','25°0′43.75″ N, 85°25′4.16″ E'],
      ['caves','25°0′25.34″ N, 85°24′38.59″ E']]){
      assert.ok(html.includes('id="rajgir-'+id+'"'));assert.ok(html.includes(dms));
      assert.ok(html.includes('<a href="#rajgir-'+id+'" aria-label='));
    }
    assert.match(html,/<a href="#rajgir-baithka">[^<]*116/);
    assert.match(html,/<a href="#rajgir-caves">[^<]*560/);
    assert.ok(html.includes('id="source-nma-rajgir-monuments"'));
    assert.ok(html.includes('/sites/DG-28/campus'));
    assert.ok(!html.includes('/sites/DG-28/rajgir/campus'));
  }
  assert.equal(regionalReviews['DG-28'].chosen,'1502');
});
