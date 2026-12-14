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

test('Round 5: local records/notes UI, client.js, and offline article/whitepaper/chatroom routes work cleanly', async () => {
  const db = openLocalDb(':memory:');
  const handle = createDesktopHandler(helper, undefined, {localDb: db, localApi: createLocalApi(db)});

  for (const p of ['/local/records', '/local/notes', '/zh/articles', '/explore/research', '/whitepaper', '/chatrooms']) {
    const res = await handle(new Request(origin + p, {headers: {accept: 'text/html'}}));
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type'), /^text\/html/);
  }

  const origRedirect = await handle(new Request(origin + '/canon/originals'));
  assert.equal(origRedirect.status, 302);
  assert.equal(origRedirect.headers.get('location'), origin + '/canon/zh');

  const jsRes = await handle(new Request(origin + '/desktop/client.js'));
  assert.equal(jsRes.status, 200);
  assert.match(jsRes.headers.get('content-type'), /javascript/);
  assert.match(await jsRes.text(), /\/api\/local\/sessions/);

  db.close();
});
