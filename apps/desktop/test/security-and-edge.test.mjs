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

test('Round 8: security boundaries, degraded-mode API 503, invalid JSON, and XSS escaping', async () => {
  // Degraded mode without localDb/localApi returns structured 503 JSON
  const degraded = createDesktopHandler(helper);
  const res503 = await degraded(new Request(origin + '/api/local/summary'));
  assert.equal(res503.status, 503);
  assert.equal((await res503.json()).ok, false);

  const db = openLocalDb(':memory:');
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi: createLocalApi(db)});

  // Malformed JSON rejected with 400
  const badJson = await handle(new Request(origin + '/api/local/sessions', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: '{invalid-json',
  }));
  assert.equal(badJson.status, 400);

  // Invalid mode rejected cleanly
  const badMode = await handle(new Request(origin + '/api/local/sessions', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({mode: 'invalid_mode'}),
  }));
  assert.equal(badMode.status, 400);

  // XSS payloads escaped across search, canon, research, 404
  const xss = '<img src=x onerror=alert(1)>';
  for (const p of [
    '/search?q=' + encodeURIComponent(xss),
    '/canon/zh?unit=' + encodeURIComponent(xss),
    '/research/global20?person=' + encodeURIComponent(xss),
    '/nonexistent-' + encodeURIComponent(xss),
  ]) {
    const r = await handle(new Request(origin + p, {headers: {accept: 'text/html'}}));
    const html = await r.text();
    assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/, p);
  }

  db.close();
});
