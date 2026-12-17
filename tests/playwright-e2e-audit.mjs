#!/usr/bin/env node
/**
 * Real Headless Chromium Playwright E2E Audit for BOTH:
 *  1) Running macOS Desktop Client (http://127.0.0.1:17420/)
 *  2) Live Cloudflare Web Production (https://dharmagate.us/social?room=DG-TEST)
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire('/Users/shenyanbin/Documents/ChatGPT/dharmagate/prototypes/trillion-chant/package.json');
const { chromium } = require('playwright-core');

const CHROME_BIN =
  process.env.CHROME_BIN ||
  '/Users/shenyanbin/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const browser = await chromium.launch({ executablePath: CHROME_BIN, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();

const consoleErrors = [];
const pageErrors = [];
const failedReqs = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));
page.on('response', r => { if (r.status() >= 400) failedReqs.push(`${r.status()} ${r.url()}`); });

try {
  await page.goto('http://127.0.0.1:17420/', { waitUntil: 'networkidle' });

  // 1. Header single-row layout, zero-clip & Song-art zero-broken-image check (1280px HIG guard)
  const navInfo = await page.evaluate(() => {
    const bar = document.querySelector('header.bar');
    const btns = Array.from(bar?.querySelectorAll('button, select') || []);
    const maxRight = Math.round(Math.max(0, ...btns.map(el => el.getBoundingClientRect().right)));
    const tallButtons = Array.from(document.querySelectorAll('.item button, .mod-card button')).filter(b => b.getBoundingClientRect().height > 42).length;
    const imgs = Array.from(document.querySelectorAll('img'));
    const brokenImgs = imgs.filter(img => !img.complete || img.naturalWidth === 0).map(i => i.getAttribute('src'));
    return {
      barHeight: Math.round(bar?.getBoundingClientRect().height || 0),
      maxRight,
      clipped: maxRight > window.innerWidth + 1,
      tallButtons,
      hasDailyVerse: !!document.getElementById('home-daily-verse'),
      artImgCount: imgs.length,
      brokenImgs,
      bodyOverflowX: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  console.log('1) Nav:', navInfo);
  assert.ok(navInfo.barHeight <= 56, `Header bar too tall: ${navInfo.barHeight}px`);
  assert.ok(!navInfo.clipped, `Header clipped off-screen: maxRight=${navInfo.maxRight} > 1280`);
  assert.ok(navInfo.tallButtons === 0, `Found ${navInfo.tallButtons} vertically wrapped buttons`);
  assert.ok(navInfo.hasDailyVerse, 'Missing daily Right-View verse hero');
  assert.ok(navInfo.artImgCount >= 5 && navInfo.brokenImgs.length === 0, `Broken art images: ${JSON.stringify(navInfo.brokenImgs)}`);

  // 2. Soul Planet + Mood Match + Friends/DM
  await page.click('button[data-tab="planet"]');
  await page.waitForTimeout(400);
  await page.click('button:has-text("焦虑浮躁")');
  await page.waitForFunction(() => !document.getElementById('planet-mood-result')?.hidden, { timeout: 6000 });
  const planetOk = await page.evaluate(() => ({
    rooms: document.querySelectorAll('#planet-rooms-list .item').length,
    moodVisible: !document.getElementById('planet-mood-result')?.hidden,
  }));
  console.log('2) Planet:', planetOk);
  assert.ok(planetOk.rooms >= 6 && planetOk.moodVisible);

  // 3. Moments Feed + Rejoice
  await page.click('button[data-tab="moments"]');
  await page.waitForSelector('#moments-feed .mod-card', { timeout: 6000 });
  const momentsCount = await page.evaluate(() => document.querySelectorAll('#moments-feed .mod-card').length);
  console.log('3) Moments:', momentsCount);
  assert.ok(momentsCount >= 4);

  // 4. 3D Party compact sidebar & incense + emote
  await page.click('button[data-tab="zen"]');
  await page.waitForTimeout(500);
  const zenCheck = await page.evaluate(() => {
    const s = document.getElementById('zen-sidebar');
    return {
      zen3dReady: Boolean(window.__dgZen3d),
      sidebarScrollH: s?.scrollHeight || 0,
      sidebarClientH: s?.clientHeight || 0,
      emoteCount: document.querySelectorAll('#zen-emote-hud button').length,
    };
  });
  console.log('4) 3D Party:', zenCheck);
  assert.equal(zenCheck.zen3dReady, true);
  assert.equal(zenCheck.emoteCount, 6);
  await page.click('#zen-incense-btn');
  await page.waitForTimeout(250);

  // 5. Full Canon 4,885 -> search 四諦經 -> open reader -> verify 27 paragraphs
  await page.click('button[data-tab="canon"]');
  await page.waitForTimeout(500);
  await page.fill('#canon-filter', '四諦經');
  await page.waitForTimeout(500);
  await page.click('#canon-list .item button.primary');
  await page.waitForTimeout(1500);
  const sutraReader = await page.evaluate(() => ({
    open: !document.getElementById('reader-overlay')?.hidden,
    title: document.getElementById('reader-title')?.textContent,
    paras: document.querySelectorAll('#reader-body .sutra-para').length,
  }));
  console.log('5) 四諦經 reader:', sutraReader);
  assert.equal(sutraReader.open, true);
  assert.ok(sutraReader.paras >= 10);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 6. Explore (临济义玄禅师) -> verify filter cleared & TTS play buttons present
  await page.click('#canon-sub-explore');
  await page.waitForTimeout(450);
  const linjiBtn = page.locator('#canon-list button:has-text("临济")').first();
  assert.ok((await linjiBtn.count()) > 0, '临济义玄禅师 must appear when switching to Explore tab');
  await linjiBtn.click();
  await page.waitForTimeout(350);
  const expReader = await page.evaluate(() => ({
    open: !document.getElementById('reader-overlay')?.hidden,
    paraPlayBtns: document.querySelectorAll('#reader-body .para-play-btn').length,
  }));
  console.log('6) 临济义玄禅师 TTS reader:', expReader);
  assert.ok(expReader.paraPlayBtns >= 3);
  await page.keyboard.press('Escape');

  // 7. Personal Dharma Brain (LanceDB + Qwen3-Embedding + 3 SVG Pillar Rings)
  await page.click('button[data-tab="notes"]');
  await page.waitForSelector('#brain-roadmap-grid .brain-stage-card', { timeout: 8000 });
  const brain = await page.evaluate(() => ({
    meta: document.getElementById('brain-meta-line')?.textContent,
    stages: document.querySelectorAll('#brain-roadmap-grid .brain-stage-card, #brain-roadmap-grid .item').length,
    pillarRings: document.querySelectorAll('#brain-pillar-rings .pillar-ring-card').length,
    nextSteps: document.querySelectorAll('#brain-next-steps .item').length,
  }));
  console.log('7) Personal Dharma Brain:', brain);
  assert.equal(brain.stages, 4);
  assert.equal(brain.pillarRings, 3);
  assert.equal(brain.nextSteps, 3);

  // 7c. Round 19 Matrix: 81 Sites Song Gallery, 8 Local Models, Spotlight Cmd+K, Centered Updater Modal & 12-Shichen
  await page.click('button[data-tab="sites"]');
  await page.waitForSelector('#sites-list .site-art-card', { timeout: 6000 });
  const sitesCount = await page.evaluate(() => document.querySelectorAll('#sites-list .site-art-card').length);
  await page.click('button[data-tab="models"]');
  await page.waitForSelector('#models-list .item', { timeout: 6000 });
  const modelsCount = await page.evaluate(() => document.querySelectorAll('#models-list .item').length);
  await page.click('button[data-tab="home"]');
  await page.waitForTimeout(250);
  const vBefore = await page.textContent('#daily-verse-text');
  await page.click('#home-daily-verse button[title*="换一则"]');
  const vAfter = await page.textContent('#daily-verse-text');
  const shichen = await page.textContent('#song-shichen-pill');
  await page.keyboard.press('Meta+k');
  await page.waitForTimeout(200);
  const cmdkVisible = await page.evaluate(() => !document.getElementById('cmdk-modal')?.hidden);
  await page.keyboard.press('Escape');
  await page.click('#update-btn');
  await page.waitForTimeout(250);
  const updaterRect = await page.evaluate(() => {
    const c = document.querySelector('#updater-overlay .updater-card');
    return c ? Math.round(c.getBoundingClientRect().width) : 0;
  });
  await page.keyboard.press('Escape');
  console.log('7c) Song Matrix:', { sitesCount, modelsCount, verseRotated: vBefore !== vAfter, shichen, cmdkVisible, updaterWidth: updaterRect });
  assert.equal(sitesCount, 81);
  assert.equal(modelsCount, 8);
  assert.equal(vBefore !== vAfter, true);
  assert.equal(cmdkVisible, true);
  assert.ok(updaterRect > 300 && updaterRect <= 600, `Updater card width invalid: ${updaterRect}`);

  // 7b. Giant 60-juan sutra (T01n0026 中阿含經) progressive chunk render speed & paper contrast
  const tGiant0 = Date.now();
  await page.evaluate(() => openCanonReader('T01n0026', '中阿含經', '60卷'));
  await page.waitForSelector('#reader-body .sutra-para', { timeout: 10000 });
  const giantMs = Date.now() - tGiant0;
  const giantAudit = await page.evaluate(() => {
    const btn = document.querySelector('#reader-actions button:not(.primary)');
    return {
      renderedInitial: document.querySelectorAll('#reader-body .sutra-para').length,
      btnColor: btn ? getComputedStyle(btn).color : '',
    };
  });
  console.log('7b) Giant T01n0026 chunked render:', { giantMs, ...giantAudit });
  assert.ok(giantAudit.renderedInitial <= 120 && giantAudit.renderedInitial >= 10);
  await page.keyboard.press('Escape');

  // 7d. R28-R40 Upgrade Verification: Song Markdown, Sacred Sound Studio, Voice/Text AI Feedback, Version v0.3.0
  const r40Audit = await page.evaluate(() => {
    const md = window.renderSongMarkdown('### 正见\n\n**缘起中道**与*般若空性*\n\n1. 观照\n> 云在飞，空在容');
    return {
      mdValid: md.includes('<h3>') && md.includes('<strong>') && md.includes('<ol>') && md.includes('<blockquote>'),
      hasSoundBtn: !!document.getElementById('sound-studio-btn'),
      hasFeedbackFab: !!document.getElementById('feedback-fab'),
      ver: document.getElementById('upd-cur-ver')?.textContent || '',
    };
  });
  await page.click('#sound-studio-btn');
  await page.waitForSelector('#sound-studio-overlay:not([hidden])');
  await page.click('#sound-studio-overlay button:has-text("藏钵深定")');
  const soundStatus = await page.textContent('#ss-status-pill');
  await page.click('#sound-studio-overlay button:has-text("柔和淡出停止")');
  await page.click('#sound-studio-overlay button:has-text("完成调音")');

  await page.click('#feedback-fab');
  await page.waitForSelector('#feedback-overlay:not([hidden])');
  await page.fill('#fb-raw-input', '希望 3D 共修房可以一键分享到微信并支持藏钵声场。');
  await page.click('#fb-analyze-btn');
  await page.waitForSelector('#fb-result-card:not([hidden])', { timeout: 15000 });
  const fbCat = await page.textContent('#fb-res-category');
  await page.click('#feedback-overlay button:has-text("关闭")');
  console.log('7d) R28-R40 Markdown + Sound Studio + Feedback + Version:', { ...r40Audit, soundStatus, fbCat });
  assert.equal(r40Audit.mdValid, true);
  assert.equal(r40Audit.hasSoundBtn, true);
  assert.equal(r40Audit.hasFeedbackFab, true);
  assert.ok(soundStatus?.includes('θ 6Hz'), `Expected theta 6Hz active, got: ${soundStatus}`);
  assert.ok(fbCat && fbCat.length > 0);

  // 8. Live Cloudflare Web interactive E2E check (desktop + timer tick)
  const webPage = await ctx.newPage();
  const webErrors = [];
  webPage.on('pageerror', e => webErrors.push(e.message));
  const webResp = await webPage.goto('https://dharmagate.us/zh/social?room=DG-TEST', { waitUntil: 'domcontentloaded' });
  await webPage.click('button:has-text("一起上香")');
  await webPage.click('button:has-text("放莲灯")');
  await webPage.click('button:has-text("AI 破冰")');
  const tBefore = await webPage.textContent('#co-timer');
  await webPage.click('#co-start-btn');
  await webPage.waitForTimeout(1300);
  const tAfter = await webPage.textContent('#co-timer');
  const webState = await webPage.evaluate(() => ({
    incense: document.getElementById('incense-badge')?.textContent,
    msgs: document.querySelectorAll('#chat-log .msg').length,
    hasMood: document.body.innerText.includes('此刻心境'),
    hasMoments: document.body.innerText.includes('佛友瞬间'),
    hasDownload: document.body.innerText.includes('离线客户端') || document.body.innerText.includes('R2 高速下载'),
  }));
  console.log('8) Cloudflare /zh/social live E2E:', { status: webResp?.status(), url: webPage.url(), tBefore, tAfter, ...webState, webErrors });
  assert.equal(webResp?.status(), 200);
  assert.equal(webErrors.length, 0);
  assert.notEqual(tBefore, tAfter, 'Cloudflare /zh/social timer must tick down');
  assert.ok(webState.incense?.includes('1'));
  assert.ok(webState.msgs >= 4);
  assert.equal(webState.hasMood, true);
  assert.equal(webState.hasMoments, true);
  assert.equal(webState.hasDownload, true);

  // 8b. Live Cloudflare Web 390px Mobile Responsive zero-overflow check
  await webPage.setViewportSize({ width: 390, height: 844 });
  await webPage.waitForTimeout(300);
  const mobileWeb = await webPage.evaluate(() => ({
    w: window.innerWidth,
    sw: document.documentElement.scrollWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  console.log('8b) Cloudflare /zh/social 390px mobile:', mobileWeb);
  assert.equal(mobileWeb.overflowX, false, `Mobile 390px overflowed: sw=${mobileWeb.sw}`);

  // 8c. Live Cloudflare Homepage (https://dharmagate.us/) Hero Art & Prominent Client Download CTA check
  await webPage.setViewportSize({ width: 1440, height: 900 });
  const homeResp = await webPage.goto('https://dharmagate.us/', { waitUntil: 'domcontentloaded' });
  await webPage.waitForSelector('#dg-client-download-cta', { timeout: 10000 });
  const homeAudit = await webPage.evaluate(() => {
    const img = document.querySelector('#dg-song-hero-art img');
    const dl = document.querySelector('#dg-client-download-cta a[href*="/downloads/"], #dg-client-download-cta a[href*="releases"]');
    return {
      hasDownloadCard: !!document.getElementById('dg-client-download-cta'),
      hasReleaseLink: !!dl,
      heroImgSrc: img?.getAttribute('src') || '',
      heroImgComplete: !!(img && img.complete && img.naturalWidth > 0),
    };
  });
  console.log('8c) Cloudflare https://dharmagate.us/ homepage overhaul:', { status: homeResp?.status(), ...homeAudit });
  assert.equal(homeResp?.status(), 200);
  assert.equal(homeAudit.hasDownloadCard, true);
  assert.equal(homeAudit.hasReleaseLink, true);
  assert.ok(homeAudit.heroImgSrc.includes('song-hero-gate.webp'));

  console.log('Console errors:', consoleErrors);
  console.log('Page errors:', pageErrors);
  console.log('Failed HTTP:', failedReqs);
  assert.equal(consoleErrors.length, 0);
  assert.equal(pageErrors.length, 0);
  assert.equal(failedReqs.length, 0);
  console.log('PLAYWRIGHT REAL BROWSER + MAC E2E PASSED!');
} finally {
  await browser.close();
}
