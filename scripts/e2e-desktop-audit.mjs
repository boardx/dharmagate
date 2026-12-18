#!/usr/bin/env node
/**
 * DharmaGate Isolated End-to-End (E2E) Automated Audit Runner (v2.0)
 *
 * Strictly adheres to isolation boundaries:
 * - Launches a temporary `dharmagate-core` binary on a random free port
 * - Uses a fresh temporary `DHARMAGATE_DATA_DIR` & fake `HOME` (zero real user data touched)
 * - Points `OLLAMA_HOST` to an unreachable local port (tests graceful offline degradation)
 * - Exits 0 ONLY when 100% of assertions pass with 0 pageerror/console.error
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
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium executable found; set PLAYWRIGHT_CHROMIUM_PATH');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${baseUrl}/`);
      if (r.ok) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for isolated server at ${baseUrl}`);
}

const args = process.argv.slice(2);
const reportArgIdx = args.indexOf('--report');
const reportPath = reportArgIdx >= 0 ? path.resolve(args[reportArgIdx + 1]) : path.join(ROOT, 'artifacts/e2e/latest/report.json');
const shotsDir = path.dirname(reportPath);
fs.mkdirSync(shotsDir, { recursive: true });

const coreBinCandidates = [
  path.join(ROOT, 'target/release/dharmagate-core'),
  path.join(ROOT, 'target/debug/dharmagate-core'),
];
const coreBin = coreBinCandidates.find(p => fs.existsSync(p));
if (!coreBin) {
  console.error('ERROR: dharmagate-core binary not found. Run `cargo build --manifest-path crates/dharmagate-core/Cargo.toml` first.');
  process.exit(2);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-e2e-iso-'));
const fakeHome = path.join(tmpDir, 'home');
const dataDir = path.join(tmpDir, 'data');
fs.mkdirSync(fakeHome, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });

const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const serverProc = spawn(coreBin, [], {
  env: {
    ...process.env,
    HOME: fakeHome,
    DHARMAGATE_DATA_DIR: dataDir,
    DHARMAGATE_PORT: String(port),
    OLLAMA_HOST: 'http://127.0.0.1:19999', // Dead port: proves zero host Ollama probing & graceful degradation
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const cases = [];
const pageErrors = [];
const consoleErrors = [];

async function runCase(id, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    cases.push({ id, name, status: 'PASS', ms: Date.now() - t0, detail: detail || 'ok' });
    console.log(`  [PASS] ${id} ${name} (${Date.now() - t0}ms)`);
  } catch (err) {
    cases.push({ id, name, status: 'FAIL', ms: Date.now() - t0, error: String(err?.message || err) });
    console.error(`  [FAIL] ${id} ${name}: ${err?.message || err}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

let browser;
try {
  await waitForHealth(baseUrl);
  console.log(`Isolated dharmagate-core running at ${baseUrl} (pid=${serverProc.pid}, dataDir=${dataDir})`);

  browser = await chromium.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') {
      const txt = m.text();
      // Ignore expected 400/502/503 from intentional negative security/degradation API tests
      if (!txt.includes('status of 400') && !txt.includes('status of 503')) {
        consoleErrors.push(txt);
      }
    }
  });

  // TC-01 & TC-02.01: Cold start on empty DB (Fixture A) — ZERO fake bars!
  await runCase('TC-02.01', 'Empty DB Home shows 100% honest zero real practice data (no fake bars)', async () => {
    await page.goto(`${baseUrl}/`, { waitUntil: 'commit', timeout: 25000 });
    await page.waitForSelector('#home-7day-bars .home-day-col', { timeout: 25000 });
    await page.waitForTimeout(500);
    const info = await page.evaluate(() => ({
      overall: document.getElementById('home-overall-progress')?.textContent?.trim(),
      streak: document.getElementById('home-streak-pill')?.textContent?.trim(),
      bars: [...document.querySelectorAll('#home-7day-bars .home-day-col')].map(c => c.getAttribute('title')),
    }));
    assert(info.bars.length === 7, `Expected 7 daily bars, got ${info.bars.length}`);
    assert(info.bars.every(b => b && b.includes('执行率 0%')), `Found non-zero fake bar on empty DB: ${JSON.stringify(info.bars)}`);
    assert(info.streak === '今日开启精进', `Expected empty streak text, got ${info.streak}`);
    return info;
  });

  // TC-02.02 & TC-02.03: Seed real timer (900s) + chant (108), verify daily/weekly real sync & separation
  await runCase('TC-02.03', 'Seeded timer (15m) & chant (108) update Home daily & weekly charts accurately', async () => {
    await fetch(`${baseUrl}/api/local/sessions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'timer', title: 'E2E 合成静坐', duration_sec: 900, count: 0 }),
    });
    await fetch(`${baseUrl}/api/local/sessions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'chant', title: 'E2E 合成木鱼', duration_sec: 0, count: 108 }),
    });
    await page.evaluate(() => renderHomeDashboardViz(true));
    await page.waitForTimeout(500);
    const sitLabel = await page.locator('#viz-sit-label').textContent();
    assert(sitLabel && sitLabel.includes('15 分'), `Expected 15 分 in sit label, got: ${sitLabel}`);
    await page.click('#viz-mode-weekly');
    await page.waitForTimeout(300);
    const weekTitles = await page.evaluate(() => [...document.querySelectorAll('#home-7day-bars .home-day-col')].map(c => c.getAttribute('title')));
    assert(weekTitles.length === 4 && weekTitles[3].includes('活跃 1/7 日'), `Unexpected weekly bars: ${JSON.stringify(weekTitles)}`);
    await page.screenshot({ path: path.join(shotsDir, 'e2e_01_home_real_viz.png') });
    return { sitLabel, currentWeek: weekTitles[3] };
  });

  // TC-02.05 & TC-05.01 & TC-05.02: 去静坐 -> Timer App -> Fullscreen huge dial -> Pause high contrast
  await runCase('TC-05.01', 'Home 去静坐 routes to Timer App, fullscreen dial huge & paused Continue button crisp', async () => {
    try {
      await page.evaluate(() => startQuick15MinZen());
      await page.waitForTimeout(1400);
      const inPractice = await page.evaluate(() => !document.getElementById('tab-practice')?.hidden && document.getElementById('zen-stage')?.hidden);
      assert(inPractice, '去静坐 must open #tab-practice (Timer App), not 3D Zen');
      const frame = page.frameLocator('#practice-iframe');
      await frame.locator('#start').waitFor({ state: 'visible', timeout: 15000 });
      await frame.locator('.timer-disc').waitFor({ state: 'visible', timeout: 10000 });
      await frame.locator('#start').click({ noWaitAfter: true });
      await page.waitForTimeout(700);
      const dialBox = await frame.locator('.timer-disc').boundingBox();
      assert(dialBox && dialBox.width >= 700 && dialBox.height >= 700, `Fullscreen dial too small: ${JSON.stringify(dialBox)}`);
      await frame.locator('#pause').click({ noWaitAfter: true });
      await page.waitForTimeout(400);
      const resumeStyle = await frame.locator('#resume').evaluate(el => {
        const cs = getComputedStyle(el);
        return { text: el.textContent, bg: cs.backgroundColor, color: cs.color };
      });
      assert(resumeStyle.bg === 'rgb(45, 98, 76)', `Resume bg contrast wrong: ${resumeStyle.bg}`);
      await page.screenshot({ path: path.join(shotsDir, 'e2e_02_timer_fullscreen_paused.png') });
      return { dialW: Math.round(dialBox.width), resumeStyle };
    } finally {
      await page.evaluate(() => setTimerFullscreen(false));
      await page.waitForTimeout(250);
    }
  });

  // TC-03.01 & TC-03.03 & TC-03.05: Full-canon T2S+punctuation-free search + paragraph jump & highlight + large Tang books
  await runCase('TC-03.01', 'Simplified punctuated 应无所住，而生其心 hits Diamond Sutra & jumps to highlighted paragraph', async () => {
    await page.evaluate(() => switchTab('canon'));
    await page.waitForSelector('#canon-list .tang-book-card', { timeout: 10000 });
    const bookW = await page.evaluate(() => document.querySelector('#canon-list .tang-book-card')?.getBoundingClientRect().width || 0);
    assert(bookW >= 250, `Expected enlarged Tang book >=250px, got ${bookW}`);
    await page.fill('#canon-filter', '应无所住，而生其心');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('#evidence-hits .item button.primary').length >= 1, { timeout: 10000 });
    await page.locator('#evidence-hits .item button.primary').first().click();
    await page.waitForFunction(() => !!document.querySelector('#reader-body .find-hit .sutra-phrase-mark'), { timeout: 8000 });
    await page.waitForTimeout(250);
    const jump = await page.evaluate(() => {
      const hit = document.querySelector('#reader-body .find-hit');
      const r = hit?.getBoundingClientRect();
      const bodyR = document.getElementById('reader-body')?.getBoundingClientRect();
      return {
        title: document.getElementById('reader-title')?.textContent,
        inViewport: Boolean(r && bodyR && r.top < bodyR.bottom && r.bottom > bodyR.top),
        hasPlayBtn: Boolean(hit?.querySelector('.para-play-btn')),
        mark: document.querySelector('#reader-body .sutra-phrase-mark')?.textContent,
      };
    });
    assert(jump.inViewport && jump.hasPlayBtn && jump.mark, `Paragraph jump failed: ${JSON.stringify(jump)}`);
    await page.screenshot({ path: path.join(shotsDir, 'e2e_03_sutra_jump_highlight.png') });
    await page.evaluate(() => closeReader());
    return { bookW: Math.round(bookW), jump };
  });

  // TC-04.01 & TC-04.02 & TC-04.03 & TC-04.04: Separate Schools Flow (18) + Patriarchs Deep Reader + Clean Research
  await runCase('TC-04.02', 'Schools Lineage Flow (18 nodes) separated from Patriarchs Deep Reader & clean Research list', async () => {
    await page.fill('#canon-filter', '');
    await page.evaluate(() => document.getElementById('canon-sub-schools')?.click());
    await page.waitForTimeout(600);
    const flow = await page.evaluate(() => ({
      nodes: document.querySelectorAll('.rf-node').length,
      edges: document.querySelectorAll('.rf-edges path').length,
      cards: document.querySelectorAll('#schools-cards-grid .master-bio-card').length,
    }));
    assert(flow.nodes === 18 && flow.edges >= 20 && flow.cards === 18, `Schools flow mismatch: ${JSON.stringify(flow)}`);
    await page.screenshot({ path: path.join(shotsDir, 'e2e_04_schools_flow.png') });

    await page.evaluate(() => document.getElementById('canon-sub-explore')?.click());
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('#canon-list .master-bio-card button.primary')?.click());
    await page.waitForTimeout(400);
    const readerOpen = await page.evaluate(() => !document.getElementById('reader-overlay')?.hidden && document.querySelectorAll('#reader-body p').length >= 4);
    assert(readerOpen, 'Patriarch deep detail reader did not open');
    await page.evaluate(() => closeReader());

    await page.evaluate(() => document.getElementById('canon-sub-research')?.click());
    await page.waitForTimeout(600);
    const ugly = await page.evaluate(() => (document.getElementById('canon-list')?.textContent || '').includes('catalogue_record_authorship'));
    assert(!ugly, 'Found raw catalogue_record_authorship token in research list');
    return { flow, readerOpen, researchClean: !ugly };
  });

  // TC-06.01 & TC-06.02 & TC-06.06: 3D Zero Fake NPCs + Horizontal HUD + Sit & Chant Modes + Brush Font
  await runCase('TC-06.01', '3D Co-Practice has ZERO fake NPCs, single-row HUD, Sit/Chant modes & brush font 200', async () => {
    const fontResp = await fetch(`${baseUrl}/_dharmagate/vendor/ZhiMangXing-Regular.ttf`);
    assert(fontResp.status === 200, `Brush font HTTP ${fontResp.status}`);
    await page.evaluate(() => switchTab('zen'));
    await page.waitForTimeout(1400);
    const zen = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('#zen-top-bar button')].filter(b => !b.hidden);
      return {
        realAvatarChips: document.querySelectorAll('#zen-real-avatars .apple-avatar-chip').length,
        maxHudBtnH: Math.max(...btns.map(b => Math.round(b.getBoundingClientRect().height))),
        voiceTitle: document.getElementById('zen-voice-title')?.textContent,
        voiceSub: document.getElementById('zen-voice-sub')?.textContent,
      };
    });
    assert(zen.realAvatarChips === 1, `Expected 1 real avatar chip, got ${zen.realAvatarChips}`);
    assert(zen.maxHudBtnH <= 36, `Top HUD button wrapped vertically: ${zen.maxHudBtnH}px`);
    assert(zen.voiceTitle === '纯语音连麦' && zen.voiceSub === '无需视频', `Voice tile corrupted: ${JSON.stringify(zen)}`);
    await page.click('#zmode-btn-chant');
    await page.waitForTimeout(300);
    const chantShown = await page.evaluate(() => !document.getElementById('zen-mode-chant')?.hidden);
    assert(chantShown, 'Chant co-practice pane did not show');
    await page.screenshot({ path: path.join(shotsDir, 'e2e_05_3d_real_only.png') });
    return zen;
  });

  // TC-08.01: Panoramic 3D Planet Cosmos
  await runCase('TC-08.01', 'Panoramic 3D Indra Net canvas fills viewport & pure panorama toggle works', async () => {
    await page.evaluate(() => switchTab('planet'));
    await page.waitForTimeout(800);
    const dim = await page.evaluate(() => {
      const r = document.getElementById('soul-planet-canvas')?.getBoundingClientRect();
      return { w: Math.round(r?.width || 0), h: Math.round(r?.height || 0) };
    });
    assert(dim.w >= 900 && dim.h >= 600, `Planet canvas too small: ${JSON.stringify(dim)}`);
    return dim;
  });

  // TC-09.01: LanceDB Scroll-to-Load-More (seed 20 events -> initial 12 -> scroll loads more)
  await runCase('TC-09.01', 'LanceDB trajectory defaults to 12 items and scroll-to-load-more appends next batch', async () => {
    for (let i = 0; i < 20; i++) {
      await fetch(`${baseUrl}/api/lancedb/events`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event_type: i % 2 === 0 ? 'sutra_open' : 'ai_question', item_id: `T08n0235`, title: `合成轨迹 #${i + 1}`, detail: 'E2E 隔离测试事件', progress_pct: 50 }),
      });
    }
    await page.evaluate(() => switchTab('notes'));
    await page.waitForTimeout(900);
    const initial = await page.evaluate(() => document.querySelectorAll('#lancedb-events-list .canon-row').length);
    assert(initial === 12, `Expected initial 12 trajectory rows, got ${initial}`);
    await page.evaluate(() => document.getElementById('lancedb-scroll-sentinel')?.scrollIntoView());
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => document.querySelectorAll('#lancedb-events-list .canon-row').length);
    assert(after > 12, `Expected scroll-to-load >12 rows, got ${after}`);
    return { initial, after };
  });

  // NEG-06, NEG-07, NEG-02: Security & Offline Degradation Negative Suite
  await runCase('NEG-SEC', 'Path traversal tile proxy (400), non-HTTPS open-url (400) & dead Ollama graceful degrade', async () => {
    const r1 = await fetch(`${baseUrl}/api/globe/tile/evil_layer/1/1/1`);
    assert(r1.status === 400, `Unknown tile layer must return 400, got ${r1.status}`);
    const r2 = await fetch(`${baseUrl}/api/system/open-url`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'file:///etc/passwd' }),
    });
    assert(r2.status === 400, `Non-HTTPS open-url must return 400, got ${r2.status}`);
    const r3 = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '什么是缘起性空' }),
    });
    assert(r3.ok, `Offline AI chat should degrade gracefully (HTTP 200), got ${r3.status}`);
    const j3 = await r3.json();
    const replyText = j3.reply || j3.answer || j3.response || '';
    assert(j3.ok === true && typeof replyText === 'string' && replyText.length > 10, `Invalid offline fallback payload: ${JSON.stringify(j3).slice(0, 200)}`);
    return { tileReject: r1.status, openUrlReject: r2.status, offlineFallbackOk: true };
  });

  const failed = cases.filter(c => c.status === 'FAIL');
  const report = {
    timestamp: new Date().toISOString(),
    isolated: { port, dataDir, ollamaHost: 'http://127.0.0.1:19999 (dead)' },
    summary: { total: cases.length, passed: cases.length - failed.length, failed: failed.length, pageErrors: pageErrors.length, consoleErrors: consoleErrors.length },
    cases,
    pageErrors,
    consoleErrors,
  };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nReport written to ${reportPath}`);
  console.log(JSON.stringify(report.summary, null, 2));

  if (failed.length > 0 || pageErrors.length > 0 || consoleErrors.length > 0) {
    console.error('E2E AUDIT FAILED:', { failedCount: failed.length, pageErrors, consoleErrors });
    process.exitCode = 1;
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  serverProc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
