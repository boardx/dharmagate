import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {startPreview} from '../../../tools/cloud-practice/preview.mjs';

test('local entry follows the retained redirect through the bilingual three-temple text directory', async t => {
  const preview = await startPreview({port: 0});
  t.after(() => preview.close());
  const get = (path, init) => fetch(preview.url + path, init);
  const entry = await get('/monastery?lang=en&view=text&extra=ignored', {redirect: 'manual'});
  assert.equal(entry.status, 302);
  const directory = entry.headers.get('location');
  assert.equal(directory, '/monastery/earth?lang=en&view=text');
  const html = await (await get(directory)).text();
  const href = (html, path) => {
    const value = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'))
      .find(value => value.split('?')[0] === path);
    assert.ok(value, 'Expected link to ' + path);
    return value;
  };
  const site = '/monastery/earth/sites/DG-01';
  const detail = await (await get(href(html, site))).text();
  for (const name of ['baoguo', 'wannian', 'huazang']) {
    const link = href(detail, site + '/guide/' + name);
    const response = await get(link);
    assert.equal(response.status, 200);
    const guide = await response.text();
    assert.match(guide, /<html lang="en">/);
    assert.equal(href(guide, site), site + '?lang=en&view=text');
    assert.equal((await get(link, {method: 'HEAD'})).body, null);
  }
  assert.equal((await get('/monastery/earth/sites/DG-99')).status, 404);
});

test('retained map, authorization, feature flags and internal requests keep the base response', async () => {
  for (const [path, status, headers, env, requestHeaders] of [
    ['/monastery/earth', 200, {'content-type':'text/html'}, {}, {}],
    ['/monastery/earth/sites/DG-01', 401, {}, {}, {}],
    ['/monastery/earth/sites/DG-01/guide/huazang', 404, {'set-cookie':'session=; Max-Age=0'}, {}, {}],
    ['/monastery', 404, {}, {MONASTERY_ENABLED:'0'}, {}],
    ['/monastery/earth', 404, {}, {EARTH_ENABLED:'0'}, {}],
    ['/monastery/earth', 404, {}, {}, {rsc:'1'}],
  ]) {
    const prior = new Response('retained', {status, headers});
    const base = {fetch: () => prior};
    const req = new Request('https://local.invalid' + path, {headers: requestHeaders});
    assert.equal(await createMonasteryEntry(base, {enabled:true}).fetch(req, env), prior);
  }
});

test('missing directory IDs recover to the same language without replacing upstream or API responses',async()=>{
  for(const lang of ['en','zh']){
    for(const suffix of ['','/steward']){
      const path='/monastery/earth/sites/DG-99'+suffix+'?lang='+lang+'&return=https://unsafe.invalid';
      const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
      const response=await app.fetch(new Request('https://local.invalid'+path,{headers:{accept:'text/html'}}));
      const body=await response.text();
      assert.equal(response.status,404);
      assert.ok(body.includes('/monastery/earth?lang='+lang+'&amp;view=text'));
      assert.doesNotMatch(body,/unsafe.invalid/);
      const head=await app.fetch(new Request('https://local.invalid'+path,{method:'HEAD'}));
      assert.equal(head.status,404);assert.equal(head.body,null);
    }
  }
  for(const [path,status,headers,requestHeaders] of [
    ['/monastery/earth/sites/DG-99',404,{'content-type':'text/html'},{}],
    ['/monastery/earth/sites/DG-99',404,{'www-authenticate':'Bearer'},{}],
    ['/monastery/earth/sites/DG-99',404,{'set-cookie':'session=x'},{}],
    ['/monastery/earth/sites/DG-99',403,{},{}],
    ['/monastery/earth/sites/DG-99',404,{}, {accept:'application/json'}],
    ['/monastery/earth/sites/DG-99',404,{}, {accept:'text/html;q=0,*/*'}],
    ['/monastery/earth/sites/DG-99',404,{}, {rsc:'1'}],
    ['/monastery/earth/sites/DG-99/other',404,{},{}],
  ]){
    const prior=new Response('original',{status,headers});
    const app=createMonasteryEntry({fetch:()=>prior},{enabled:true});
    assert.equal(await app.fetch(new Request('https://local.invalid'+path,{headers:requestHeaders})),prior);
  }
});
