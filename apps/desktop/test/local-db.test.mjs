import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {openLocalDb} from '../src/local-db.mjs';
import {createLocalApi} from '../src/local-api.mjs';
import {createDesktopHandler, origin} from '../src/server.mjs';

const desktop = dirname(dirname(fileURLToPath(import.meta.url)));
const executable = process.platform === 'win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const helper = join(desktop, 'native-bin', executable);

test('SQLite local DB persists sessions, bookmarks, notes, visits, and prefs across reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dg-local-db-'));
  const dbPath = join(dir, 'dharmagate-local.db');
  try {
    const db1 = openLocalDb(dbPath);
    const s = db1.addSession({mode: 'timer', title: '早课静坐', durationSec: 1200, note: '呼吸平稳'});
    assert.equal(s.mode, 'timer');
    assert.equal(s.duration_sec, 1200);

    const b = db1.upsertBookmark({kind: 'site', targetId: 'DG-28', title: '那烂陀', url: '/monastery/earth/sites/DG-28', tags: '印度 考古'});
    assert.equal(b.target_id, 'DG-28');
    db1.upsertBookmark({kind: 'site', targetId: 'DG-28', title: '那烂陀 M9', url: '/monastery/earth/sites/DG-28', tags: '印度 考古 M9'});

    const n = db1.addNote({refType: 'site', refId: 'DG-28', refTitle: '那烂陀', content: 'M9 庭院复原笔记'});
    const updated = db1.updateNote(n.id, {content: 'M9 庭院复原笔记（已校对）'});
    assert.equal(updated.content, 'M9 庭院复原笔记（已校对）');

    db1.recordVisit('DG-01', '峨眉山报国寺', '/monastery/earth/sites/DG-01');
    db1.recordVisit('DG-01', '峨眉山报国寺', '/monastery/earth/sites/DG-01/guide/baoguo');
    db1.setPref('theme', 'paper');
    db1.close();

    const db2 = openLocalDb(dbPath);
    const summary = db2.getSummary();
    assert.equal(summary.sessions, 1);
    assert.equal(summary.totalMinutes, 20);
    assert.equal(summary.bookmarks, 1);
    assert.equal(summary.notes, 1);
    assert.equal(summary.visitedSites, 1);
    assert.equal(summary.totalSiteVisits, 2);
    assert.ok(summary.dbBytes > 0);
    assert.equal(db2.getPrefs().theme, 'paper');
    db2.close();
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

test('Local API supports full CRUD, backup export/import, and automatic site visit recording', async () => {
  const db = openLocalDb(':memory:');
  const localApi = createLocalApi(db);
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi});

  // POST session
  const postRes = await handle(new Request(origin + '/api/local/sessions', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({mode: 'chant', title: '心经', durationSec: 300, count: 7}),
  }));
  assert.equal(postRes.status, 201);
  const created = await postRes.json();
  assert.equal(created.ok, true);
  assert.equal(created.item.count, 7);

  // Visit a monastery page -> automatically logged into SQLite
  const siteRes = await handle(new Request(origin + '/monastery/earth/sites/DG-28', {headers: {accept: 'text/html'}}));
  assert.equal(siteRes.status, 200);

  const summaryRes = await handle(new Request(origin + '/api/local/summary'));
  const {summary} = await summaryRes.json();
  assert.equal(summary.sessions, 1);
  assert.equal(summary.totalChants, 7);
  assert.equal(summary.visitedSites, 1);

  // Export & import into a fresh DB
  const exportRes = await handle(new Request(origin + '/api/local/export'));
  assert.equal(exportRes.status, 200);
  const backup = await exportRes.json();
  assert.equal(backup.format, 'dharmagate-local-backup');

  const db2 = openLocalDb(':memory:');
  const api2 = createLocalApi(db2);
  const importRes = await api2.fetch(new Request(origin + '/api/local/import', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(backup),
  }));
  assert.equal(importRes.status, 200);
  const imported = await importRes.json();
  assert.equal(imported.imported.sessions, 1);
  assert.equal(imported.imported.visits, 1);

  // Invalid backup rejected cleanly
  const badRes = await api2.fetch(new Request(origin + '/api/local/import', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({format: 'wrong'}),
  }));
  assert.equal(badRes.status, 400);

  db.close();
  db2.close();
});

test('Round 3: auto-seeds all 293 catalogue entries into SQLite and powers /search, /canon/zh, /explore', async () => {
  const db = openLocalDb(':memory:');
  const localApi = createLocalApi(db);
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi});

  const statsRes = await handle(new Request(origin + '/api/local/catalogue/stats'));
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(stats.counts.site, 81);
  assert.equal(stats.counts.film, 100);
  assert.equal(stats.counts.video, 100);
  assert.equal(stats.counts.canon, 12);
  assert.ok(stats.total >= 293);

  const filmSearch = await (await handle(new Request(origin + '/api/local/search?q=' + encodeURIComponent('明月') + '&kind=film'))).json();
  assert.ok(filmSearch.items.length >= 1);

  const canonSearch = await (await handle(new Request(origin + '/api/local/search?q=T01n0008&kind=canon'))).json();
  assert.equal(canonSearch.items.length, 1);

  for (const p of ['/search?q=' + encodeURIComponent('那烂陀'), '/canon', '/canon/zh', '/canon/zh?unit=T01n0008', '/explore']) {
    const res = await handle(new Request(origin + p, {headers: {accept: 'text/html'}}));
    assert.equal(res.status, 200, p);
  }
  db.close();
});
