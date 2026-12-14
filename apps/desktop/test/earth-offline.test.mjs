import assert from 'node:assert/strict';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {openLocalDb} from '../src/local-db.mjs';
import {createLocalApi} from '../src/local-api.mjs';
import {createDesktopHandler, origin} from '../src/server.mjs';
import {sites} from '../runtime/web.mjs';

const desktop = dirname(dirname(fileURLToPath(import.meta.url)));
const executable = process.platform === 'win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const helper = join(desktop, 'native-bin', executable);

test('Round 4: all 81 Earth monastery sites, guides, 3D assets, /preview/globe, and /monastery/visits work offline', async () => {
  const db = openLocalDb(':memory:');
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi: createLocalApi(db)});

  for (const site of sites) {
    const res = await handle(new Request(`${origin}/monastery/earth/sites/${site.id}`, {headers: {accept: 'text/html'}}));
    assert.equal(res.status, 200, `site ${site.id}`);
  }

  for (const guide of ['baoguo', 'huazang', 'wannian']) {
    const res = await handle(new Request(`${origin}/monastery/earth/sites/DG-01/guide/${guide}`, {headers: {accept: 'text/html'}}));
    assert.equal(res.status, 200, `guide ${guide}`);
  }

  // /preview/globe redirects cleanly instead of 404
  const globeRes = await handle(new Request(`${origin}/preview/globe?site=DG-01&point=huazang`));
  assert.equal(globeRes.status, 302);
  assert.equal(globeRes.headers.get('location'), `${origin}/monastery/earth/sites/DG-01/guide/huazang`);

  // Lowercase site ID canonicalizes cleanly
  const lowerRes = await handle(new Request(`${origin}/monastery/earth/sites/dg-28`));
  assert.equal(lowerRes.status, 302);
  assert.equal(lowerRes.headers.get('location'), `${origin}/monastery/earth/sites/DG-28`);

  // Shorthand redirects
  for (const p of ['/monastery', '/monastery/', '/monastery/earth/sites/']) {
    const r = await handle(new Request(`${origin}${p}`));
    assert.equal(r.status, 302, p);
    assert.equal(r.headers.get('location'), `${origin}/monastery/earth`);
  }

  // 3D walk assets
  for (const asset of [
    '/monastery/earth/walk-loader.js',
    '/monastery/earth/directory-interaction.js?surface=directory',
    '/monastery/earth/map-interaction.css',
    '/monastery/earth/sites/DG-28/campus/walk.js?destination=m9',
  ]) {
    const r = await handle(new Request(`${origin}${asset}`));
    assert.equal(r.status, 200, asset);
  }

  // Visits page reflects SQLite records
  const visitsRes = await handle(new Request(`${origin}/monastery/visits`, {headers: {accept: 'text/html'}}));
  assert.equal(visitsRes.status, 200);
  const visitsHtml = await visitsRes.text();
  assert.match(visitsHtml, /共记录 81 处参访道场/);

  db.close();
});
