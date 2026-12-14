import assert from 'node:assert/strict';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {openLocalDb} from '../src/local-db.mjs';
import {createLocalApi} from '../src/local-api.mjs';
import {createDesktopHandler, origin} from '../src/server.mjs';

const desktop = dirname(dirname(fileURLToPath(import.meta.url)));
const executable = process.platform === 'win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const helper = join(desktop, 'native-bin', executable);

test('Round 7: localizes Global20 (909 records) into SQLite (1,202 total) and persists reading_progress', async () => {
  const db = openLocalDb(':memory:');
  const localApi = createLocalApi(db);
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi});

  const stats = await (await handle(new Request(origin + '/api/local/catalogue/stats'))).json();
  assert.equal(stats.counts.site, 81);
  assert.equal(stats.counts.film, 100);
  assert.equal(stats.counts.video, 100);
  assert.equal(stats.counts.canon, 12);
  assert.equal(stats.counts.master, 20);
  assert.equal(stats.counts.research, 889);
  assert.equal(stats.total, 1202);

  // Offline Global20 master index & detail
  const g20Res = await handle(new Request(origin + '/research/global20', {headers: {accept: 'text/html'}}));
  assert.equal(g20Res.status, 200);
  const g20Html = await g20Res.text();
  assert.match(g20Html, /近现代 20 人佛教研究总目录/);

  const masterSearch = await (await handle(new Request(origin + '/api/local/search?kind=master&limit=5'))).json();
  assert.equal(masterSearch.items.length, 5);
  const firstMasterUrl = masterSearch.items[0].url;
  const masterDetail = await handle(new Request(origin + firstMasterUrl, {headers: {accept: 'text/html'}}));
  assert.equal(masterDetail.status, 200);

  // Reading progress CRUD & backup roundtrip
  const putProg = await handle(new Request(origin + '/api/local/progress', {
    method: 'PUT',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({itemId: 'T01n0008', kind: 'canon', title: '大堅固婆羅門緣起經', progressPct: 45, lastLocator: '卷1'}),
  }));
  assert.equal(putProg.status, 200);
  const progList = await (await handle(new Request(origin + '/api/local/progress'))).json();
  assert.equal(progList.items.length, 1);
  assert.equal(progList.items[0].progress_pct, 45);

  const backup = await (await handle(new Request(origin + '/api/local/export'))).json();
  assert.equal(backup.reading_progress.length, 1);

  db.close();
});
