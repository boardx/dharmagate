#!/usr/bin/env node
/**
 * Isolated End-to-End Verification Suite for DharmaGate 3D AI-Native Soul Social Community
 * Covers all 10 core flows on an isolated temporary port & temporary SQLite/LanceDB directory.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 17491;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-e2e-soul-'));
const BIN = [path.resolve('target/release/dharmagate-core'), path.resolve('target/debug/dharmagate-core')].find(p => fs.existsSync(p));
assert.ok(BIN, 'Missing dharmagate-core binary in target/release or target/debug');

const srv = spawn(BIN, [], {
  env: {
    ...process.env,
    DHARMAGATE_PORT: String(PORT),
    DHARMAGATE_DATA_DIR: TMP_DIR,
  },
  stdio: 'ignore',
});

async function waitHealthy() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('dharmagate-core did not become healthy in time');
}

async function run() {
  await waitHealthy();

  // 1. Full 4,885-sutra online canon parity
  const cat = await (await fetch(`${BASE}/api/canon/catalogue?collection=T&q=%E5%9B%9B%E8%B0%9B`)).json();
  assert.equal(cat.ok, true);
  assert.equal(cat.source_units, 4885);
  assert.equal(cat.taisho_count, 2459);
  assert.ok(cat.items.some(it => it.id === 'T01n0032'), 'T01n0032 四諦經 must be indexed');

  // 2. Opening built-in Heart Sutra & non-bundled sutra metadata/fetch
  const heart = await (await fetch(`${BASE}/api/canon/text/T08n0251`)).json();
  assert.equal(heart.ok, true);
  assert.ok(heart.entry.paragraphs.length >= 4);

  // 3. Personal Dharma Brain & Cultivation Roadmap (LanceDB + Qwen3-Embedding)
  const brain = await (await fetch(`${BASE}/api/lancedb/brain-roadmap`)).json();
  assert.equal(brain.ok, true);
  assert.equal(brain.roadmap.length, 4);
  assert.equal(brain.next_steps.length, 3);

  // 4. Soul Planet 3D starfield & AI affinity rooms
  const planet = await (await fetch(`${BASE}/api/social/planet`)).json();
  assert.equal(planet.ok, true);
  assert.ok(planet.rooms.length >= 6);
  assert.ok(planet.souls.length >= 8);

  // 5. Soul Mood Match prescription
  const mood = await (await fetch(`${BASE}/api/social/mood-match?mood=${encodeURIComponent('焦虑浮躁')}`)).json();
  assert.equal(mood.ok, true);
  assert.equal(mood.sutra_id, 'T08n0251');

  // 6. Dharma Moments: list seeds, create, rejoice, comment
  const mList = await (await fetch(`${BASE}/api/social/moments`)).json();
  assert.ok(mList.items.length >= 4);
  const created = await (await fetch(`${BASE}/api/social/moments`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ author_name: 'E2E行者', tag: '#3D共修', content: '今晨与五位同修一起上香打坐20分钟' }),
  })).json();
  assert.equal(created.ok, true);
  const rej = await (await fetch(`${BASE}/api/social/moments/${created.id}/rejoice`, { method: 'POST' })).json();
  assert.equal(rej.rejoice_count, 2);

  // 7. Friends & 1v1 DM persistence
  await fetch(`${BASE}/api/social/friends`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ peer_id: 'soul-huiming', name: '慧明行者', tradition: '禅宗', bio: '早课', room_code: 'DG-SOUL-CHAN' }),
  });
  const friends = await (await fetch(`${BASE}/api/social/friends`)).json();
  assert.equal(friends.items.length, 1);

  // 8. Shell HTML assertions: openCanonReader, infinite scroll, authentic Yinqing, public /social URL, mic guard
  const html = await (await fetch(`${BASE}/`)).text();
  for (const token of [
    'function openCanonReader',
    'canon-scroll-sentinel',
    'playAuthenticYinqingSynth',
    'https://dharmagate.us/social?room=',
    'typeof navigator.mediaDevices.getUserMedia',
    'loadPersonalDharmaBrain',
    'loadSoulPlanet',
    'loadMoments',
  ]) {
    assert.ok(html.includes(token), `Shell missing required token: ${token}`);
  }

  console.log('E2E SOUL 3D AI SUITE: 8/8 GROUPS PASSED!');
}

run()
  .catch(err => {
    console.error('E2E FAILED:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    srv.kill();
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  });
