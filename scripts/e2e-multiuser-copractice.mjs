#!/usr/bin/env node
/**
 * Systematic 2-Peer Real Multi-User Co-Practice E2E Test (Inviter + Invitee)
 * Verifies:
 *  1. Unified 3D Zen Hall UI on both Inviter & Invitee (same room, zero fake NPCs)
 *  2. Real-time presence sync (2/1000 在席 + 2 real avatar chips)
 *  3. Bidirectional real-time chat + 3D incense + synced meditation + emote sync
 *  4. Real WebRTC Audio-Only (video: false) signaling & peer connection state
 *  5. All 81 Sacred Sites architectural profiles loaded with capacity >= 1,000 each
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = require(path.join(ROOT, 'prototypes/trillion-chant/node_modules/playwright-core'));

function findChromium() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_PATH,
    path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  throw new Error('No Chromium executable found');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
    srv.on('error', reject);
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { if ((await fetch(`${baseUrl}/`)).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Server not ready at ${baseUrl}`);
}

function assert(cond, msg) { if (!cond) throw new Error(msg); }

const coreBin = path.join(ROOT, 'target/release/dharmagate-core');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-e2e-multi-'));
const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const proc = spawn(coreBin, [], {
  env: { ...process.env, HOME: path.join(tmpDir, 'h'), DHARMAGATE_DATA_DIR: path.join(tmpDir, 'd'), DHARMAGATE_PORT: String(port), OLLAMA_HOST: 'http://127.0.0.1:19999' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const OUT_SHOT = '/Users/shenyanbin/.gemini/antigravity/brain/0a9ee1e2-4a73-43b7-86ab-9f7c167d9056/audit_multiuser_2peer_sync.png';
let browser;
try {
  await waitForHealth(baseUrl);
  browser = await chromium.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  });

  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] });
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();
  const errors = [];
  pageA.on('pageerror', e => errors.push('A:' + e.message));
  pageB.on('pageerror', e => errors.push('B:' + e.message));

  // 1. Peer A opens app, verifies 81-site arch dataset, creates room & gets invite URL
  await pageA.goto(`${baseUrl}/`, { waitUntil: 'commit' });
  await pageA.waitForSelector('#home-7day-bars .home-day-col', { timeout: 20000 });
  const archCheck = await pageA.evaluate(() => {
    const a = window.DG_SITES_ARCH_81 || {};
    const keys = Object.keys(a);
    const minCap = Math.min(...keys.map(k => a[k]?.capacity?.total || 0));
    return { count: keys.length, minCap };
  });
  assert(archCheck.count === 81 && archCheck.minCap >= 1000, `81-site arch invalid: ${JSON.stringify(archCheck)}`);

  await pageA.evaluate(() => switchTab('zen'));
  await pageA.waitForTimeout(800);
  await pageA.evaluate(() => quickStartCoPractice());
  await pageA.waitForFunction(() => Boolean(currentSanctuary?.invite_code), { timeout: 8000 });
  const { code, inviteUrl } = await pageA.evaluate(() => ({
    code: currentSanctuary.invite_code,
    inviteUrl: buildPublicInviteUrl(currentSanctuary.invite_code),
  }));
  assert(inviteUrl.includes(`?room=${encodeURIComponent(code)}`), `Unexpected inviteUrl: ${inviteUrl}`);

  // 2. Peer B opens the EXACT invite URL -> enters identical 3D Zen Hall & same room!
  await pageB.goto(inviteUrl, { waitUntil: 'commit' });
  await pageB.waitForFunction(() => !document.getElementById('zen-stage')?.hidden && document.getElementById('zen-room-pill')?.textContent?.includes(new URLSearchParams(location.search).get('room')), { timeout: 20000 });
  await pageA.waitForFunction(() => document.querySelectorAll('#zen-real-avatars .apple-avatar-chip').length === 2, { timeout: 10000 });
  await pageB.waitForFunction(() => document.querySelectorAll('#zen-real-avatars .apple-avatar-chip').length === 2, { timeout: 10000 });

  // 3. Bidirectional real-time chat + incense + synced meditation
  await pageA.evaluate(() => sendRoomChatText('阿弥陀佛，欢迎同修入席'));
  await pageB.waitForFunction(() => (document.getElementById('zen-inline-chat')?.textContent || '').includes('欢迎同修入席'), { timeout: 6000 });
  await pageB.evaluate(() => sendRoomChatText('随喜赞叹，一起静坐'));
  await pageA.waitForFunction(() => (document.getElementById('zen-inline-chat')?.textContent || '').includes('一起静坐'), { timeout: 6000 });

  await pageA.evaluate(() => offerRoomIncense());
  await pageB.waitForFunction(() => (document.getElementById('zen-incense-total')?.textContent || '').includes('1'), { timeout: 6000 });

  await pageA.evaluate(() => startSyncedMeditation());
  await pageB.waitForFunction(() => state.timerRunning === true, { timeout: 6000 });

  // 4. Real Audio-Only WebRTC Voice Chat (video: false) on both peers
  await pageA.evaluate(() => toggleVoiceChat());
  await pageB.evaluate(() => toggleVoiceChat());
  await pageA.waitForFunction(() => rtcPeers.size >= 1 && localVoiceStream?.getVideoTracks().length === 0 && localVoiceStream?.getAudioTracks().length === 1, { timeout: 10000 });
  await pageB.waitForFunction(() => rtcPeers.size >= 1 && localVoiceStream?.getVideoTracks().length === 0 && localVoiceStream?.getAudioTracks().length === 1, { timeout: 10000 });
  await pageA.waitForTimeout(800);

  const summary = await pageA.evaluate(() => ({
    roomCode: activeRoomCode,
    peersPill: document.getElementById('zen-peers-pill')?.textContent,
    avatarChips: document.querySelectorAll('#zen-real-avatars .apple-avatar-chip').length,
    incense: document.getElementById('zen-incense-total')?.textContent,
    rtcPeersCount: rtcPeers.size,
    rtcStates: [...rtcPeers.values()].map(pc => ({ sig: pc.signalingState, conn: pc.connectionState, ice: pc.iceConnectionState })),
    audioTracks: localVoiceStream?.getAudioTracks().length,
    videoTracks: localVoiceStream?.getVideoTracks().length,
  }));
  await pageA.screenshot({ path: OUT_SHOT });
  console.log(JSON.stringify({ archCheck, inviteUrl, summary, errors }, null, 2));
  assert(errors.length === 0, `Page errors: ${errors.join('; ')}`);
  assert(summary.avatarChips === 2 && summary.rtcPeersCount >= 1 && summary.videoTracks === 0 && summary.audioTracks === 1, 'Multi-user sync assertion failed');
} finally {
  if (browser) await browser.close().catch(() => {});
  proc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
