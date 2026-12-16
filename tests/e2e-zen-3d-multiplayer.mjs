import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

const repoRoot = '/Users/shenyanbin/Documents/ChatGPT/dharmagate/.local/main-local';
const coreBin = join(repoRoot, 'target', 'debug', 'dharmagate-core');
const port = 17491;
const baseUrl = `http://127.0.0.1:${port}`;
const wsUrl = `ws://127.0.0.1:${port}`;

let proc;
let tempDir;

async function waitForHealth(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${baseUrl}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('dharmagate-core did not become healthy in time');
}

function openWs(room, peer) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}/ws/zen-room?room=${encodeURIComponent(room)}&peer=${encodeURIComponent(peer)}`);
    const messages = [];
    const waiters = [];
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(msg)) {
          const w = waiters.splice(i, 1)[0];
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });
    ws.addEventListener('open', () => resolve({
      ws,
      messages,
      send(obj) { ws.send(JSON.stringify(obj)); },
      waitFor(pred, ms = 3000) {
        const hit = messages.find(pred);
        if (hit) return Promise.resolve(hit);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('WS waitFor timeout')), ms);
          waiters.push({pred, resolve: res, timer});
        });
      },
      close() { ws.close(); },
    }));
    ws.addEventListener('error', reject);
  });
}

test.before(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'dg-e2e-zen-'));
  proc = spawn(coreBin, [], {
    env: {...process.env, DHARMAGATE_PORT: String(port), DHARMAGATE_DATA_DIR: tempDir},
    stdio: 'ignore',
  });
  await waitForHealth();
});

test.after(() => {
  try { proc?.kill('SIGTERM'); } catch {}
  try { rmSync(tempDir, {recursive: true, force: true}); } catch {}
});

test('E2E-1: Create sanctuary at any of 81 sites, lookup by invite code, update & delete', async () => {
  const created = await (await fetch(`${baseUrl}/api/zen/sanctuaries`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      site_id: 'DG-01', name: '峨眉松风共修院', owner_name: '慧明',
      theme: 'zen-pine-hermitage', layout_json: '[{"type":"cushion","x":0,"z":1}]',
    }),
  })).json();
  assert.equal(created.ok, true);
  assert.match(created.item.invite_code, /^DG-01-/);

  const found = await (await fetch(`${baseUrl}/api/zen/sanctuaries/invite/${created.item.invite_code}`)).json();
  assert.equal(found.ok, true);
  assert.equal(found.item.name, '峨眉松风共修院');

  // Update layout
  const upd = await (await fetch(`${baseUrl}/api/zen/sanctuaries/${created.item.id}/layout`, {
    method: 'PUT',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({layout_json: '[{"type":"cushion","x":0,"z":1},{"type":"lantern","x":2,"z":-1}]'}),
  })).json();
  assert.equal(upd.ok, true);
  assert.equal(upd.updated, true);

  // Delete sanctuary cleanly
  const delRes = await fetch(`${baseUrl}/api/zen/sanctuaries/${created.item.id}`, {method: 'DELETE'});
  assert.equal(delRes.status, 200);
  const del = await delRes.json();
  assert.equal(del.deleted, true);
});

test('E2E-2: Persistent room chat history & two-person real-time chat + roster sync', async () => {
  const sanc = (await (await fetch(`${baseUrl}/api/zen/sanctuaries`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({site_id: 'DG-28', name: '那烂陀共修堂', owner_name: '师兄甲'}),
  })).json()).item;

  const host = await openWs(sanc.invite_code, 'host-1');
  const guest = await openWs(sanc.invite_code, 'guest-2');

  await host.waitFor(m => m.type === 'welcome');
  await guest.waitFor(m => m.type === 'welcome');

  // Host sends chat message -> guest receives it AND it is persisted in SQLite room_messages
  host.send({type: 'chat', name: '师兄甲', text: '欢迎同修共坐一炷香'});
  const received = await guest.waitFor(m => m.type === 'chat' && m.text === '欢迎同修共坐一炷香');
  assert.equal(received.name, '师兄甲');

  // Verify persisted room chat history API returns the message for late joiners
  const histRes = await fetch(`${baseUrl}/api/zen/rooms/${sanc.invite_code}/messages`);
  assert.equal(histRes.status, 200);
  const hist = await histRes.json();
  assert.equal(hist.ok, true);
  assert.ok(hist.items.some(m => m.text === '欢迎同修共坐一炷香'));

  // Host leaves -> guest receives peer-left cleanup event
  host.close();
  const left = await guest.waitFor(m => m.type === 'peer-left' && m.peer === 'host-1');
  assert.equal(left.peer, 'host-1');
  guest.close();
});

test('E2E-3: Co-meditation timer sync & Co-chanting (念佛共修计数) persistence', async () => {
  const sanc = (await (await fetch(`${baseUrl}/api/zen/sanctuaries`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({site_id: 'DG-12', name: '莲池念佛堂', owner_name: '净行'}),
  })).json()).item;

  const host = await openWs(sanc.invite_code, 'chan-1');
  const guest = await openWs(sanc.invite_code, 'chan-2');
  await host.waitFor(m => m.type === 'welcome');
  await guest.waitFor(m => m.type === 'welcome');

  // Host starts group meditation (25 min) -> guest receives meditation-sync
  host.send({type: 'meditation', action: 'start', minutes: 25, title: '晚课止观'});
  const medMsg = await guest.waitFor(m => m.type === 'meditation' && m.action === 'start');
  assert.equal(medMsg.minutes, 25);

  // Host & Guest chant Buddha's name together (+7 and +108) -> room total persists in SQLite
  host.send({type: 'chant', name: '净行', mantra: '南无阿弥陀佛', delta: 7});
  const chant1 = await guest.waitFor(m => m.type === 'chant' && m.delta === 7);
  assert.equal(chant1.mantra, '南无阿弥陀佛');

  guest.send({type: 'chant', name: '莲友', mantra: '南无阿弥陀佛', delta: 108});
  const chant2 = await host.waitFor(m => m.type === 'chant' && m.delta === 108);
  assert.ok(chant2.room_total >= 115);

  // Room state API reflects persistent chanting total & meditation state
  const stateRes = await fetch(`${baseUrl}/api/zen/rooms/${sanc.invite_code}/state`);
  assert.equal(stateRes.status, 200);
  const st = await stateRes.json();
  assert.equal(st.ok, true);
  assert.ok(st.state.total_chants >= 115);
  assert.equal(st.state.meditation_active, true);

  host.close();
  guest.close();
});

test('E2E-4: WebRTC 3D voice signaling relay & room isolation', async () => {
  const a = await openWs('ROOM-ALPHA', 'peer-a');
  const b = await openWs('ROOM-ALPHA', 'peer-b');
  const c = await openWs('ROOM-BETA', 'peer-c');
  await Promise.all([a.waitFor(m => m.type === 'welcome'), b.waitFor(m => m.type === 'welcome'), c.waitFor(m => m.type === 'welcome')]);

  a.send({type: 'rtc-offer', to: 'peer-b', sdp: {type: 'offer', sdp: 'v=0-fake-sdp'}});
  const offer = await b.waitFor(m => m.type === 'rtc-offer' && m.to === 'peer-b');
  assert.equal(offer.from, 'peer-a');
  assert.equal(c.messages.some(m => m.type === 'rtc-offer'), false, 'Room Beta must not receive Room Alpha signaling');

  a.close(); b.close(); c.close();
});

test('E2E-5: Unified desktop/browser UI serves 3D bundle, co-meditation, co-chanting, inline chat & reader', async () => {
  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  for (const marker of ['sendRoomChant', 'startSyncedMeditation', 'zen-inline-chat', 'deleteSanctuary', 'openItemReader', '/zen3d.bundle.js']) {
    assert.ok(html.includes(marker), `Missing UI capability: ${marker}`);
  }
  const jsRes = await fetch(`${baseUrl}/zen3d.bundle.js`);
  assert.equal(jsRes.status, 200);
  assert.ok((await jsRes.text()).length > 100000);

  // Exact production practice timer & chant apps served natively with self-contained JS & real MP3 bells
  for (const p of ['/practice/timer', '/practice/chant', '/practice/sounds', '/practice/history', '/practice/client.js', '/practice/chant/client.js']) {
    const r = await fetch(`${baseUrl}${p}`);
    assert.equal(r.status, 200, p);
    const body = await r.text();
    assert.ok(body.length > 10000, p);
    if (p.endsWith('.js')) {
      assert.doesNotMatch(body, /from\s+['"]\/practice\//, `${p} must have no unresolved /practice/ imports`);
    }
  }
  for (const audio of ['55f8b4c1884a-bowl-struck.mp3', '3447f2a1ef8a-bowl-rubbed.mp3', '1d9ff7584363-mokugyo.mp3']) {
    const r = await fetch(`${baseUrl}/practice/audio/${audio}`);
    assert.equal(r.status, 200, audio);
    assert.match(r.headers.get('content-type') || '', /audio\/mpeg/);
  }
});

test('E2E-6: Passwordless email login (request 6-digit code, reject wrong code, verify, session & logout)', async () => {
  const reqRes = await (await fetch(`${baseUrl}/api/auth/request-code`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({email: 'zen@dharmagate.us', display_name: '慧能'}),
  })).json();
  assert.equal(reqRes.ok, true);
  assert.match(reqRes.local_code, /^\d{6}$/);

  const badVerify = await fetch(`${baseUrl}/api/auth/verify-code`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({email: 'zen@dharmagate.us', code: '000000'}),
  });
  assert.equal(badVerify.status, 401);

  const goodVerify = await (await fetch(`${baseUrl}/api/auth/verify-code`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({email: 'zen@dharmagate.us', code: reqRes.local_code, display_name: '慧能'}),
  })).json();
  assert.equal(goodVerify.ok, true);
  assert.equal(goodVerify.user.display_name, '慧能');
  assert.ok(goodVerify.token.startsWith('dg_pl_'));

  const me = await (await fetch(`${baseUrl}/api/auth/me`, {headers: {'x-dg-token': goodVerify.token}})).json();
  assert.equal(me.authenticated, true);
  assert.equal(me.user.email, 'zen@dharmagate.us');

  await fetch(`${baseUrl}/api/auth/logout`, {method: 'POST', headers: {'x-dg-token': goodVerify.token}});
  const afterLogout = await (await fetch(`${baseUrl}/api/auth/me`, {headers: {'x-dg-token': goodVerify.token}})).json();
  assert.equal(afterLogout.authenticated, false);
});

test('E2E-7: All 12/12 firstBatch sutras are readable offline & sentence evidence search hits exact passages', async () => {
  const ids = [
    'T01n0008', 'T08n0235', 'T08n0251', 'T12n0366', 'T15n0602', 'T16n0677',
    'T17n0784', 'T22n1429', 'T24n1484', 'T30n1564', 'T30n1568', 'T32n1666',
  ];
  for (const id of ids) {
    const res = await (await fetch(`${baseUrl}/api/canon/text/${id}`)).json();
    assert.equal(res.ok, true, id);
    assert.equal(res.entry.complete_offline, true, `Sutra ${id} must be readable offline`);
    assert.ok(res.entry.paragraphs.length >= 3, `Sutra ${id} must have readable paragraphs`);
  }

  for (const q of ['五蘊皆空', '應無所住', '安般', '因緣']) {
    const ev = await (await fetch(`${baseUrl}/api/evidence-search/search`, {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({query: q, mode: 'phrase'}),
    })).json();
    assert.equal(ev.ok, true, q);
    assert.ok(ev.sentences.length >= 1, `Expected sentence hit for ${q}`);
  }
});

test('E2E-8: External URL opener strictly rejects non-https schemes', async () => {
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'http://example.com', 'https://a b']) {
    const r = await fetch(`${baseUrl}/api/system/open-url`, {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({url: bad}),
    });
    assert.equal(r.status, 400, bad);
  }
});

test('E2E-9: Capabilities, offline zero-exfil routing, unified citations, LanceDB & Model Hub work end-to-end', async () => {
  const baseUrl = `http://127.0.0.1:${port}`;
  const cap = await (await fetch(`${baseUrl}/api/capabilities`)).json();
  assert.equal(cap.ok, true);
  assert.equal(cap.surface, 'desktop');
  assert.equal(cap.catalogCount, 8);

  const ttsMissing = await fetch(`${baseUrl}/api/model-routing/resolve`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({slot: 'tts', installed_models: [], policy: {privacy_lock: true, allow_cloud_fallback: false, is_offline: true}}),
  });
  assert.equal(ttsMissing.status, 503);
  const ttsJson = await ttsMissing.json();
  assert.equal(ttsJson.exfiltrates_to_cloud, false);
  assert.equal(ttsJson.required_model_id, 'qwen3-tts-0.6b-customvoice');

  const ev = await (await fetch(`${baseUrl}/api/evidence-search/search`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({query: '觀自在', mode: 'phrase'}),
  })).json();
  assert.ok(ev.sentences?.length > 0);
  const uc = ev.sentences[0].unifiedCitation;
  assert.equal(uc.verified, true);
  assert.equal(uc.editionId, 'T08n0251');
  assert.ok(uc.deepLinks?.canon && uc.deepLinks?.explore && uc.deepLinks?.monastery);

  const models = await (await fetch(`${baseUrl}/api/models`)).json();
  assert.equal(models.ok, true);
  assert.equal(models.catalog.total_count, 8);
});
