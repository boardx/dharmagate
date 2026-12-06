import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {campusPath} from '../src/earth/nalanda-campus-model.mjs';

test('registered courtyard walks keep the selected building, language and directory filters on return', async () => {
  const app = createMonasteryEntry({fetch: () => new Response(null, {status: 404})}, {enabled: true});
  const origin = 'https://local.invalid';
  for (const lang of ['en', 'zh']) {
    const query = new URLSearchParams({lang, q: 'DG-28', region: 'asia'});
    const directory = await (await app.fetch(new Request(origin + campusPath + '?' + query))).text();
    const links = [...directory.matchAll(/data-(m\d+[ab]?)-walk href="([^"]+)"/g)];
    const ids = links.map(link => link[1].toUpperCase());
    assert.deepEqual(ids.sort(), ['M1', 'M1A', 'M1B', 'M4', 'M5', 'M6', 'M7', 'M8', 'M10', 'M11'].sort());
    // M9 is visited within the main campus walk.
    assert.ok(directory.includes('data-building-entry="M9"'));
    assert.ok(directory.includes('id="stop-m9-court"'));
    for (const [, id, href] of links) {
      const walk = new URL(href.replaceAll('&amp;', '&'), origin);
      const response = await app.fetch(new Request(walk));
      assert.equal(response.status, 200, walk.pathname);
      const html = await response.text();
      const target = html.match(/<a [^>]*href="([^"]*#nalanda-building-[^"]+)"/);
      assert.ok(target, walk.pathname);
      const back = new URL(target[1].replaceAll('&amp;', '&'), origin);
      assert.equal(back.pathname, campusPath);
      assert.equal(back.hash, '#nalanda-building-' + id.toUpperCase());
      for (const [key, value] of query) assert.equal(back.searchParams.get(key), value, walk.pathname);
      assert.ok(directory.includes('id="' + back.hash.slice(1) + '"'));
    }
  }
});
