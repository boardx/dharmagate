/**
 * DharmaGate Fullscreen 3D Cosmic Song-Dynasty Lotus Sanctuary (/zh/social)
 * 100vw x 100vh interactive 3D perspective canvas (mouse/touch orbit, breathing golden lotus mandala,
 * reflective moonlit lake, rising sky lanterns, incense light pillars, acoustic shockwaves)
 * paired with collapsible Apple VisionOS frosted-glass HUD & zero broken images.
 */
import { SONG_HERO_GATE_WEBP_PATH } from './homepage-hero-art.mjs';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function isZenSocialPath(pathname) {
  const clean = String(pathname || '').replace(/\/+$/, '') || '/';
  return clean === '/zh/social' || clean === '/social' || clean === '/zen-social' || clean === '/zh/zen-social';
}

export function renderZenSocialPage(request) {
  const url = new URL(request.url);
  const rawRoom = (url.searchParams.get('room') || url.searchParams.get('invite') || 'DG-SOUL-CHAN').trim();
  const room = rawRoom.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'DG-SOUL-CHAN';

  const safeHeaders = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; frame-ancestors 'none';",
  };

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>达摩之门 · 3D 全屏莲华灵犀共修禅境（${esc(room)}）</title>
<style>
  :root {
    --bg: #08120f;
    --glass: rgba(11, 22, 18, 0.62);
    --glass-strong: rgba(10, 20, 16, 0.78);
    --border: rgba(223, 189, 126, 0.28);
    --ink: #f6f1e6;
    --muted: #b6c4ba;
    --gold: #e6c47f;
    --jade: #327a5b;
    --cinnabar: #9e3f2b;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
    background: var(--bg); color: var(--ink);
    font: 14px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  /* FULLSCREEN 100vw x 100vh 3D COSMIC LOTUS SANCTUARY CANVAS */
  #lotus-stage {
    position: fixed; inset: 0; width: 100vw; height: 100vh;
    display: block; z-index: 0; cursor: grab; touch-action: none;
  }
  #lotus-stage:active { cursor: grabbing; }

  /* FLOATING VISIONOS TOP BAR */
  .top-hud {
    position: fixed; top: 14px; left: 16px; right: 16px; z-index: 20;
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    pointer-events: none;
  }
  .hud-pill-bar {
    pointer-events: auto;
    display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap;
    padding: 7px 14px; border-radius: 999px;
    background: var(--glass); backdrop-filter: blur(22px) saturate(145%); -webkit-backdrop-filter: blur(22px) saturate(145%);
    border: 1px solid var(--border); box-shadow: 0 12px 32px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.08);
  }
  .seal {
    display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 6px;
    background: linear-gradient(135deg, #b34832, #872f1e); color: #f8f1e1;
    font: 700 12px "Songti SC", Georgia, serif; flex-shrink: 0;
  }
  .brand-title { font: 600 15px/1 "Songti SC", Georgia, serif; color: #f7ebd2; letter-spacing: 0.06em; }
  .pill {
    font-size: 11.5px; padding: 3px 10px; border-radius: 999px;
    background: rgba(230, 196, 127, 0.14); border: 1px solid rgba(230, 196, 127, 0.34); color: var(--gold);
    white-space: nowrap;
  }
  button, select, input, textarea {
    font: inherit; color: var(--ink); border-radius: 999px;
    border: 1px solid rgba(230, 196, 127, 0.28); background: rgba(255, 255, 255, 0.06);
    padding: 6px 12px; cursor: pointer; transition: all 0.16s ease;
  }
  button:hover { background: rgba(230, 196, 127, 0.2); border-color: rgba(230, 196, 127, 0.65); transform: translateY(-1px); }
  button.primary {
    background: linear-gradient(135deg, #2f7556, #21573f); border-color: rgba(134, 239, 172, 0.45);
    color: #fff; font-weight: 600;
  }
  button.primary:hover { background: linear-gradient(135deg, #388b66, #28694c); }
  button.gold-btn {
    background: linear-gradient(135deg, #d8a65c, #b58237); border-color: #f3d59c;
    color: #16231d; font-weight: 700;
  }
  input, textarea { border-radius: 10px; cursor: text; background: rgba(8, 16, 13, 0.55); }

  /* FLOATING POETIC VERSE & BREATH WHISPER (TOP-CENTER) */
  .verse-whisper {
    position: fixed; top: 68px; left: 50%; transform: translateX(-50%); z-index: 15;
    max-width: min(640px, calc(100vw - 32px)); text-align: center;
    padding: 8px 18px; border-radius: 999px;
    background: rgba(9, 18, 15, 0.48); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border: 1px solid rgba(230, 196, 127, 0.2); pointer-events: auto;
    display: flex; align-items: center; gap: 10px;
    transition: opacity 0.35s ease;
  }
  .verse-whisper blockquote {
    margin: 0; font: 500 13.5px/1.45 "Songti SC", Georgia, serif; color: #f6ecd6; letter-spacing: 0.04em;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .orbit-hint {
    position: fixed; left: 20px; bottom: 92px; z-index: 14;
    font-size: 11.5px; color: rgba(246, 241, 230, 0.72);
    padding: 5px 12px; border-radius: 999px; background: rgba(9, 18, 15, 0.46);
    border: 1px solid rgba(230, 196, 127, 0.2); backdrop-filter: blur(10px);
    pointer-events: none;
  }

  /* FLOATING COLLAPSIBLE RIGHT GLASS DRAWER (CHAT + MOOD + MOMENTS + FEEDBACK + R2 DOWNLOAD) */
  .side-drawer {
    position: fixed; top: 72px; right: 16px; bottom: 92px; width: min(360px, calc(100vw - 32px)); z-index: 18;
    display: flex; flex-direction: column; gap: 10px; overflow-y: auto; padding: 14px;
    border-radius: 18px; background: var(--glass-strong);
    backdrop-filter: blur(24px) saturate(145%); -webkit-backdrop-filter: blur(24px) saturate(145%);
    border: 1px solid var(--border); box-shadow: 0 20px 52px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08);
    transition: transform 0.32s cubic-bezier(.2,.85,.25,1), opacity 0.28s ease;
  }
  body.cinema-mode .side-drawer { transform: translateX(112%); opacity: 0; pointer-events: none; }
  body.cinema-mode .verse-whisper { opacity: 0.55; }
  .drawer-tabs { display: flex; gap: 5px; }
  .drawer-tabs button { flex: 1; padding: 5px 8px; font-size: 12px; }
  .drawer-tabs button.active { background: rgba(230, 196, 127, 0.22); border-color: var(--gold); color: #fff6df; }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  #chat-log {
    flex: 1; min-height: 120px; max-height: 210px; overflow-y: auto;
    display: flex; flex-direction: column; gap: 6px; padding-right: 2px;
  }
  .msg {
    padding: 7px 10px; border-radius: 10px; font-size: 12.5px; line-height: 1.5;
    background: rgba(255, 255, 255, 0.055); border: 1px solid rgba(255, 255, 255, 0.07);
  }
  .msg strong { color: var(--gold); }
  .dl-card {
    display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 12px;
    background: linear-gradient(135deg, rgba(46, 78, 66, 0.45), rgba(22, 38, 32, 0.65));
    border: 1px solid rgba(230, 196, 127, 0.34);
  }
  .dl-card img { width: 58px; height: 44px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); flex-shrink: 0; }

  /* FLOATING BOTTOM-CENTER AAA GAME ACTION DOCK */
  .bottom-dock {
    position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 22;
    max-width: calc(100vw - 24px);
    display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; overflow-x: auto;
    padding: 7px 12px; border-radius: 999px;
    background: rgba(10, 21, 17, 0.78); backdrop-filter: blur(24px) saturate(150%); -webkit-backdrop-filter: blur(24px) saturate(150%);
    border: 1px solid rgba(230, 196, 127, 0.38);
    box-shadow: 0 18px 46px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    scrollbar-width: none;
  }
  .bottom-dock::-webkit-scrollbar { display: none; }
  .bottom-dock button, .bottom-dock select { flex-shrink: 0; font-size: 12px; padding: 5px 9px; white-space: nowrap; }
  .dock-timer {
    font: 600 16px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--gold); letter-spacing: 0.05em; padding: 0 4px; flex-shrink: 0;
  }
  .dock-sep { width: 1px; height: 22px; background: rgba(230, 196, 127, 0.24); flex-shrink: 0; }
  .lotus-float {
    position: fixed; pointer-events: none; z-index: 90; font-size: 14px; font-weight: 600;
    color: #ffe39e; text-shadow: 0 2px 12px rgba(0,0,0,0.6);
    animation: floatUp 1.3s ease-out forwards;
  }
  @keyframes floatUp {
    0% { opacity: 1; transform: translate(-50%, 0) scale(0.9); }
    100% { opacity: 0; transform: translate(-50%, -68px) scale(1.15); }
  }
  @media (max-width: 720px) {
    .top-hud { top: 8px; left: 8px; right: 8px; }
    .hud-pill-bar { padding: 5px 10px; gap: 6px; }
    .verse-whisper { display: none; }
    .orbit-hint { display: none; }
    .side-drawer { top: 58px; right: 8px; left: 8px; width: auto; bottom: 76px; }
    .bottom-dock { bottom: 10px; padding: 7px 10px; gap: 5px; }
  }
</style>
</head>
<body>
  <!-- FULLSCREEN 100vw x 100vh INTERACTIVE 3D COSMIC SONG-DYNASTY LOTUS SANCTUARY -->
  <canvas id="lotus-stage" aria-label="3D 全屏宋风星海莲池共修禅境"></canvas>

  <!-- FLOATING TOP HUD -->
  <header class="top-hud">
    <div class="hud-pill-bar">
      <a href="/" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;">
        <span class="seal">门</span>
        <span class="brand-title">达摩之门 · 3D 莲华灵犀</span>
      </a>
      <span class="pill">房间 ${esc(room)}</span>
      <span class="pill" id="incense-badge">共上 0 炷香</span>
      <span class="pill" id="breath-pill" style="color:#9ef0c0;border-color:rgba(134,239,172,0.35);">吸气 · 安住当下</span>
    </div>
    <div class="hud-pill-bar">
      <button type="button" onclick="toggleCinemaMode()" id="cinema-btn" title="收起侧栏进入 100% 纯净全屏 3D 禅境">⛶ 纯净全屏</button>
      <button type="button" onclick="copyShare()">邀请好友</button>
      <a href="/downloads/DharmaGate-v1.4.0-macOS-arm64.zip" download style="text-decoration:none;"><button type="button" class="gold-btn">⬇ Mac 客户端 (R2)</button></a>
    </div>
  </header>

  <!-- FLOATING POETIC DAILY VERSE WHISPER -->
  <div class="verse-whisper" id="verse-whisper">
    <span class="seal" style="width:20px;height:20px;font-size:10px;">正</span>
    <span id="web-verse-src" style="font-size:11px;color:var(--gold);white-space:nowrap;">《金刚经》</span>
    <blockquote id="web-verse-txt">「应无所住而生其心。凡所有相，皆是虚妄；若见诸相非相，即见如来。」</blockquote>
    <button type="button" style="padding:2px 8px;font-size:11px;" onclick="rotateWebVerse()" title="换一偈">↻</button>
  </div>

  <div class="orbit-hint">✦ 拖拽任意处 360° 环视星海莲池 · 点击发光莲座落座 · 点击上方「纯净全屏」隐去面板</div>

  <!-- FLOATING COLLAPSIBLE VISIONOS GLASS DRAWER -->
  <aside class="side-drawer" id="side-drawer" aria-label="禅室共语、佛友瞬间与 AI 反馈">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <div style="display:flex;align-items:center;gap:9px;">
        <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true" style="flex-shrink:0;">
          <defs><radialGradient id="aiG" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#ffe7a8"/><stop offset="100%" stop-color="#2e5947"/></radialGradient></defs>
          <circle cx="20" cy="20" r="19" fill="url(#aiG)" stroke="#e6c47f" stroke-width="1.5"/>
          <text x="20" y="25" text-anchor="middle" fill="#16261f" font-size="16" font-weight="700" font-family="Songti SC, serif">玄</text>
        </svg>
        <div>
          <strong style="font:600 14.5px/1.2 'Songti SC',serif;color:#f7ebd2;display:block;">玄奘小沙弥 · AI 善知识</strong>
          <small style="color:var(--muted);font-size:11.5px;">四圣谛 · 缘起中道 · 3D 莲池共修陪伴</small>
        </div>
      </div>
      <button type="button" style="padding:3px 9px;font-size:11.5px;" onclick="toggleCinemaMode()">收起</button>
    </div>

    <!-- Mood Match -->
    <div class="row" style="gap:4px;">
      <span style="font-size:11.5px;color:var(--gold);">此刻心境：</span>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="pickMood('焦虑浮躁','心无挂碍，无挂碍故，无有恐怖 — 先共坐 10 分钟观息。')">🌫️ 焦虑</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="pickMood('疲惫倦怠','其国众生，无有众苦，但受诸乐 — 放一盏莲灯温柔休息。')">🌙 疲惫</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="pickMood('感恩祈福','发心供养三宝、慈悲众生，其福无量 — 敬上一炷心香！')">🕯️ 祈福</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="pickMood('澄明欢喜','随处作主，立处皆真 — 吃茶去，和同修聊两句！')">🪷 欢喜</button>
    </div>
    <div id="mood-card" style="padding:7px 10px;border-radius:10px;background:rgba(230,196,127,0.12);border:1px solid var(--border);font-size:12px;display:none;"></div>

    <!-- Quick Emotes & AI Host -->
    <div class="row" style="gap:4px;">
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="aiIcebreaker()">✨ AI 破冰</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="sendMsg('🙏 合十礼佛')">🙏 合十</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="sendMsg('🍵 奉茶结缘')">🍵 奉茶</button>
      <button type="button" style="font-size:11px;padding:3px 8px;" onclick="sendMsg('阿弥陀佛 🙏')">阿弥陀佛</button>
    </div>

    <div id="chat-log">
      <div class="msg"><strong>玄奘小沙弥 (AI)</strong>：欢迎来到全屏 3D 星海莲池（${esc(room)}）！拖拽画面可 360° 环视莲池，点下方「一起上香」「放莲灯」即刻绽放全屏光影。</div>
    </div>
    <form id="chat-form" class="row" style="flex-wrap:nowrap;">
      <input id="chat-in" placeholder="发一句轻声问候或分享当下心得…" style="flex:1;min-width:0;padding:6px 10px;font-size:12.5px;">
      <button class="primary" type="submit" style="padding:6px 12px;font-size:12.5px;">发送</button>
    </form>

    <!-- Moments -->
    <div style="border-top:1px solid rgba(230,196,127,0.18);padding-top:9px;">
      <div style="font:600 13px 'Songti SC',serif;color:var(--gold);margin-bottom:6px;">🪷 佛友瞬间精选 · 宋代四雅</div>
      <div class="msg"><strong>慧明行者</strong>：今晨在松风禅堂共坐 20 分钟，开静引磬响起那一刻特别清凉。<button type="button" style="float:right;padding:1px 7px;font-size:11px;" onclick="webRejoice(this)">🙏 随喜</button></div>
      <div class="msg" style="margin-top:5px;"><strong>青莲居士</strong>：晚课放了一盏莲花灯，愿十方同修身心安乐。<button type="button" style="float:right;padding:1px 7px;font-size:11px;" onclick="webRejoice(this)">🙏 随喜</button></div>
    </div>

    <!-- Desktop Client R2 Download Card (ZERO broken images — uses verified R2/Cloudflare WebP!) -->
    <div class="dl-card">
      <img src="${SONG_HERO_GATE_WEBP_PATH}" alt="达摩之门离线客户端">
      <div style="font-size:11.5px;color:var(--muted);line-height:1.45;">
        <strong style="color:#f6e7c8;display:block;font-size:12.5px;">达摩之门 Mac / Win 离线客户端 v1.4.0</strong>
        4,885 部全本经藏 · 3D 宋风禅堂 · 米字格抄经
        <a href="/downloads/DharmaGate-v1.4.0-macOS-arm64.zip" download style="color:var(--gold);display:inline-block;margin-left:4px;font-weight:600;">R2 高速下载 ⬇</a>
      </div>
    </div>

    <!-- Voice / Text AI Feedback -->
    <div id="feedback" style="padding:10px;border-radius:12px;background:rgba(230,196,127,0.08);border:1px solid rgba(230,196,127,0.3);">
      <div class="row" style="justify-content:space-between;margin-bottom:5px;">
        <strong style="font-size:12.5px;color:#f6e7c8;">🎙️ 语音 / 文字 · AI 反馈台</strong>
        <button type="button" id="web-fb-rec" style="font-size:11px;padding:2px 8px;" onclick="toggleWebFeedbackVoice()">🎙️ 口述</button>
      </div>
      <textarea id="web-fb-input" rows="2" placeholder="口述或输入您的建议，AI 自动归类并生成结构化需求…" style="width:100%;padding:6px 8px;font-size:12px;resize:vertical;"></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:5px;">
        <button type="button" class="primary" style="font-size:11.5px;padding:4px 10px;" onclick="analyzeWebFeedback()">✨ AI 生成结构化需求</button>
      </div>
      <div id="web-fb-out" style="display:none;margin-top:7px;padding:7px 9px;border-radius:8px;background:rgba(10,20,16,0.78);border:1px solid var(--border);font-size:11.5px;line-height:1.5;"></div>
    </div>
  </aside>

  <!-- FLOATING BOTTOM-CENTER AAA GAME ACTION DOCK -->
  <nav class="bottom-dock" aria-label="3D 全屏法仪与同步打坐控制栏">
    <button type="button" class="primary" onclick="offerIncense(this)">🕯️ 一起上香</button>
    <button type="button" onclick="launchLantern(this)">🪷 放莲灯</button>
    <button type="button" onclick="playWebSacred('bowl')">🥣 藏钵</button>
    <button type="button" onclick="strikeYinqing(this)">🔔 敲引磬</button>
    <button type="button" onclick="shakeWebFortune(this)">🏮 摇正见签</button>
    <button type="button" id="web-alpha-btn" onclick="toggleWebBinaural()">🧠 α 10Hz</button>
    <span class="dock-sep" aria-hidden="true"></span>
    <span class="dock-timer" id="co-timer">20:00</span>
    <select id="co-mins" aria-label="静坐时长" style="padding:5px 8px;"><option value="10">10分</option><option value="15">15分</option><option value="20" selected>20分</option><option value="30">30分</option></select>
    <button class="gold-btn" type="button" id="co-start-btn" onclick="toggleTimer()">开始同步打坐</button>
  </nav>

<script>
const roomCode = ${JSON.stringify(room)};
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dg-social-' + roomCode) : null;
const WEB_VERSES = [
  ['《金刚经》', '「应无所住而生其心。凡所有相，皆是虚妄；若见诸相非相，即见如来。」'],
  ['《心经》', '「照见五蕴皆空，度一切苦厄。色不异空，空不异色。」'],
  ['《中论》', '「众因缘生法，我说即是空，亦为是假名，亦是中道义。」'],
  ['《四谛经》', '「如实知苦、知苦集、知苦灭、知苦灭道，是为正见。」'],
];
let wvIdx = 0, incenseCount = 0, timerHandle = null, sec = 20 * 60;
let webAc = null, webBinNodes = [], webBinOn = false, webFbRec = null;

function toggleCinemaMode() {
  const on = document.body.classList.toggle('cinema-mode');
  const btn = document.getElementById('cinema-btn');
  if (btn) btn.textContent = on ? '💬 展开面板' : '⛶ 纯净全屏';
}
function rotateWebVerse() {
  wvIdx = (wvIdx + 1) % WEB_VERSES.length;
  document.getElementById('web-verse-src').textContent = WEB_VERSES[wvIdx][0];
  document.getElementById('web-verse-txt').textContent = WEB_VERSES[wvIdx][1];
}
function spawnFloatTag(el, txt) {
  const r = el?.getBoundingClientRect?.() || { left: window.innerWidth / 2, top: window.innerHeight - 90, width: 0 };
  const d = document.createElement('div');
  d.className = 'lotus-float'; d.textContent = txt || '🪷 随喜 +1';
  d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top - 10) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
}
function addLog(name, text) {
  const log = document.getElementById('chat-log');
  if (!log) return;
  const d = document.createElement('div'); d.className = 'msg';
  d.innerHTML = '<strong>' + String(name).replace(/</g,'&lt;') + '</strong>：' + String(text).replace(/</g,'&lt;');
  log.appendChild(d); log.scrollTop = log.scrollHeight;
}
function sendMsg(text) {
  if (!text) return;
  addLog('行者', text);
  bc?.postMessage({ type: 'chat', name: '行者', text });
}
document.getElementById('chat-form').onsubmit = (e) => {
  e.preventDefault();
  const inp = document.getElementById('chat-in');
  const t = (inp.value || '').trim();
  if (!t) return;
  inp.value = '';
  sendMsg(t);
};
function pickMood(mood, tip) {
  const box = document.getElementById('mood-card');
  if (box) { box.style.display = 'block'; box.innerHTML = '<strong style="color:var(--gold);">✦ 心境对治 · ' + mood + '</strong><div style="margin-top:2px;">' + tip + '</div>'; }
  addLog('玄奘小沙弥 (AI)', '感应到你此刻「' + mood + '」：' + tip);
}
function webRejoice(btn) {
  spawnFloatTag(btn, '🪷 随喜功德 +1');
  playWebSacred('yinqing');
  btn.textContent = '🙏 已随喜';
}
function aiIcebreaker() {
  const lines = [
    '欢迎各位同修齐聚全屏星海莲池！请先轻点「一起上香」，再放一盏心愿莲灯。',
    '《金刚经》云：「应无所住而生其心。」愿今夜 20 分钟共坐，放下万缘，轻安自在。',
  ];
  addLog('玄奘小沙弥 (AI)', lines[Math.floor(Math.random() * lines.length)]);
}
function copyShare() {
  const text = '诚邀同修进入达摩之门 3D 全屏莲池禅境一起上香打坐 · 房间：' + roomCode + ' · ' + location.href;
  navigator.clipboard?.writeText(text).catch(()=>{});
  addLog('系统', '✓ 已复制共修邀请链接，可直接分享给好友');
}

// --- Sacred WebAudio Engine ---
function playWebSacred(kind) {
  try {
    if (!webAc) webAc = new (window.AudioContext || window.webkitAudioContext)();
    if (webAc.state === 'suspended') webAc.resume();
    const now = webAc.currentTime;
    const map = {
      yinqing: [[2093, 0.22, 4.4], [2096.2, 0.14, 4.0], [4186, 0.06, 2.8]],
      bowl: [[136.1, 0.30, 7.2], [137.4, 0.18, 6.8], [375, 0.10, 4.8]],
      mokugyo: [[520, 0.24, 0.09], [1040, 0.10, 0.06]],
    };
    (map[kind] || map.yinqing).forEach(([f, a, d]) => {
      const o = webAc.createOscillator(), g = webAc.createGain();
      o.type = kind === 'mokugyo' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(a, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g).connect(webAc.destination); o.start(now); o.stop(now + d + 0.05);
    });
  } catch {}
}
function strikeYinqing(btn) {
  playWebSacred('yinqing');
  spawnShockwave(0, 0, '#ffe49e', 2.4);
  if (btn) spawnFloatTag(btn, '🔔 清越引磬');
}
function offerIncense(btn) {
  incenseCount++;
  document.getElementById('incense-badge').textContent = '共上 ' + incenseCount + ' 炷香';
  playWebSacred('bowl');
  triggerIncensePillar();
  spawnFloatTag(btn, '🕯️ 敬香祈福 · 光柱冲霄');
  addLog('行者', '🕯️ 敬上一炷心香，愿十方众生身心安乐。');
  bc?.postMessage({ type: 'incense' });
}
function launchLantern(btn) {
  playWebSacred('yinqing');
  for (let i = 0; i < 4; i++) spawnSkyLantern((Math.random() - 0.5) * 320, 0);
  spawnShockwave(0, 0, '#9ef0c0', 1.8);
  spawnFloatTag(btn, '🪷 放飞祈福莲灯');
  addLog('行者', '🪷 在星海莲池放飞了一盏祈福莲灯。');
}
function shakeWebFortune(btn) {
  const slips = [
    '上上签 · 应无所住：今日遇事轻拿轻放，心无挂碍即得轻安。',
    '上吉签 · 随处作主：不随烦恼起舞，当下观呼吸三息即见清明。',
    '妙慧签 · 缘起中道：善待每一次相遇，敬一盏茶、赞叹一位同修。',
  ];
  playWebSacred('bowl');
  spawnPetalShower(36);
  const pick = slips[Math.floor(Math.random() * slips.length)];
  spawnFloatTag(btn, '🏮 摇得正见禅签');
  addLog('宋代禅签', '🏮 ' + pick);
}
function toggleWebBinaural() {
  const btn = document.getElementById('web-alpha-btn');
  if (webBinOn) {
    webBinNodes.forEach(n => { try { n.stop(); } catch {} });
    webBinNodes = []; webBinOn = false;
    if (btn) btn.textContent = '🧠 α 10Hz';
    return;
  }
  try {
    if (!webAc) webAc = new (window.AudioContext || window.webkitAudioContext)();
    if (webAc.state === 'suspended') webAc.resume();
    const g = webAc.createGain(); g.gain.value = 0.045; g.connect(webAc.destination);
    [[216, -1], [226, 1]].forEach(([f, p]) => {
      const o = webAc.createOscillator(), pan = webAc.createStereoPanner();
      o.frequency.value = f; pan.pan.value = p;
      o.connect(pan).connect(g); o.start(); webBinNodes.push(o);
    });
    webBinOn = true;
    if (btn) btn.textContent = '🧠 α 10Hz · 开';
    addLog('声场', '🎧 已开启科学 α 10Hz 双耳节拍（216/226Hz），建议佩戴耳机止观专注');
  } catch {}
}
function toggleTimer() {
  const btn = document.getElementById('co-start-btn');
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; btn.textContent = '继续打坐'; return; }
  if (sec <= 0 || btn.textContent === '开始同步打坐') sec = (Number(document.getElementById('co-mins')?.value) || 20) * 60;
  strikeYinqing();
  btn.textContent = '暂停打坐';
  timerHandle = setInterval(() => {
    sec = Math.max(0, sec - 1);
    const m = String(Math.floor(sec / 60)).padStart(2, '0'), s = String(sec % 60).padStart(2, '0');
    document.getElementById('co-timer').textContent = m + ':' + s;
    if (sec === 0) {
      clearInterval(timerHandle); timerHandle = null;
      btn.textContent = '开始同步打坐';
      playWebSacred('bowl'); spawnPetalShower(48);
      addLog('共修', '🔔 本次同步静坐圆满，愿以此功德回向十方众生！');
    }
  }, 1000);
}
function toggleWebFeedbackVoice() {
  const btn = document.getElementById('web-fb-rec'), inp = document.getElementById('web-fb-input');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { addLog('反馈', '当前浏览器不支持内置语音转写，请直接输入文字由 AI 归类。'); inp?.focus(); return; }
  if (webFbRec) { try { webFbRec.stop(); } catch {} webFbRec = null; if (btn) btn.textContent = '🎙️ 口述'; return; }
  const rec = new SR(); rec.lang = 'zh-CN'; rec.continuous = true; rec.interimResults = true;
  webFbRec = rec; if (btn) btn.textContent = '⏹ 停止';
  rec.onresult = (ev) => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; if (inp) inp.value = t; };
  rec.onend = () => { webFbRec = null; if (btn) btn.textContent = '🎙️ 口述'; };
  try { rec.start(); } catch {}
}
function analyzeWebFeedback() {
  const txt = (document.getElementById('web-fb-input')?.value || '').trim();
  const out = document.getElementById('web-fb-out');
  if (!txt || !out) return;
  const low = txt.toLowerCase();
  const cat = /崩溃|打不开|报错|bug|错误/.test(low) ? '缺陷反馈 (Bug)'
    : /声音|引磬|藏钵|木鱼|脑波|咒/.test(low) ? '声学与法器'
    : /3d|道场|共修|全屏|动画|社交/.test(low) ? '3D 社交与道场'
    : /经|ai|模型/.test(low) ? '经藏与 AI 质量' : '界面体验 (UX)';
  out.style.display = 'block';
  out.innerHTML = '<strong style="color:var(--gold);">[' + cat + ' · P1 高]</strong> 结构化需求已提炼：' + txt.replace(/</g,'&lt;');
  addLog('AI 反馈台', '✓ 已归类为「' + cat + '」');
}

// ============================================================================
// FULLSCREEN 100vw x 100vh 3D COSMIC SONG-DYNASTY LOTUS SANCTUARY ENGINE
// ============================================================================
const cv = document.getElementById('lotus-stage');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resizeCanvas() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.floor(W * DPR); cv.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Interactive 3D Orbit Camera
let camYaw = 0.25, targetYaw = 0.25, camPitch = 0.34, targetPitch = 0.34;
let dragging = false, lastX = 0, lastY = 0, activeSeat = 0;
cv.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  targetYaw += (e.clientX - lastX) * 0.005;
  targetPitch = Math.max(0.14, Math.min(0.68, targetPitch + (e.clientY - lastY) * 0.003));
  lastX = e.clientX; lastY = e.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });

// 3D Projection Helper
function project3D(x, y, z) {
  const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
  const rx = x * cy - z * sy;
  const rz = x * sy + z * cy;
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const ry = y * cp - rz * sp;
  const depth = y * sp + rz * cp + 680;
  const fov = Math.min(W, H) * 0.92;
  const scale = fov / Math.max(120, depth);
  const centerX = document.body.classList.contains('cinema-mode') || W < 720 ? W * 0.5 : W * 0.39;
  return { x: centerX + rx * scale, y: H * 0.56 - ry * scale, s: scale, d: depth };
}

// Stars, Fireflies, Sky Lanterns, Shockwaves, Incense Pillars & Petals
const stars = Array.from({ length: 160 }, (_, i) => ({
  x: ((i * 197.3) % 100) / 100, y: ((i * 83.7) % 52) / 100,
  r: (i % 4 === 0 ? 1.8 : 0.9), ph: i * 0.41, sp: 0.8 + (i % 5) * 0.35
}));
const fireflies = Array.from({ length: 54 }, (_, i) => ({
  a: (i / 54) * Math.PI * 2, r: 120 + (i % 7) * 58, y: 18 + (i % 5) * 34,
  sp: 0.14 + (i % 4) * 0.06, ph: i * 0.9
}));
const skyLanterns = Array.from({ length: 9 }, (_, i) => ({
  x: (Math.random() - 0.5) * 620, y: 60 + i * 38, z: (Math.random() - 0.5) * 420,
  vy: 0.22 + (i % 3) * 0.08, ph: i * 1.1
}));
const shockwaves = [];
const pillars = [];
const petals = [];

function spawnShockwave(x, z, color, maxScale = 2.0) {
  shockwaves.push({ x, z, color, age: 0, maxScale });
}
function spawnSkyLantern(x, z) {
  skyLanterns.push({ x, y: 10, z, vy: 0.65 + Math.random() * 0.35, ph: Math.random() * 6 });
  if (skyLanterns.length > 26) skyLanterns.shift();
}
function triggerIncensePillar() {
  pillars.push({ age: 0 });
  spawnShockwave(0, 0, '#ffd98a', 2.6);
  spawnPetalShower(28);
}
function spawnPetalShower(n = 24) {
  for (let i = 0; i < n; i++) {
    petals.push({
      x: (Math.random() - 0.5) * 560, y: 260 + Math.random() * 140, z: (Math.random() - 0.5) * 400,
      vx: (Math.random() - 0.5) * 0.8, vy: -(0.7 + Math.random() * 0.9), rot: Math.random() * 6,
      col: i % 2 === 0 ? '#ffe4a3' : '#f7cdd8', age: 0
    });
  }
}

let t = 0;
function render() {
  requestAnimationFrame(render);
  t += 0.016;
  if (!dragging) targetYaw += 0.0018;
  camYaw += (targetYaw - camYaw) * 0.06;
  camPitch += (targetPitch - camPitch) * 0.06;

  // 4-4-6 Breathing Cycle (14s)
  const cyc = t % 14;
  const breath = cyc < 4 ? cyc / 4 : (cyc < 8 ? 1 : 1 - (cyc - 8) / 6);
  const bp = document.getElementById('breath-pill');
  if (bp) bp.textContent = cyc < 4 ? '吸气 · 澄心安住' : (cyc < 8 ? '止息 · 明净寂照' : '呼气 · 放下万缘');

  // 1. Deep Song-Dynasty Moonlit Celestial Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#040b10');
  sky.addColorStop(0.46, '#0d2224');
  sky.addColorStop(0.62, '#14322e');
  sky.addColorStop(1, '#050f0d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 2. Twinkling Celestial Starfield
  for (const st of stars) {
    const a = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
    ctx.fillStyle = 'rgba(255,248,226,' + a.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2); ctx.fill();
  }

  // 3. Luminous Song Full Moon + Celestial Halo
  const moonX = (document.body.classList.contains('cinema-mode') || W < 720 ? W * 0.5 : W * 0.39) + Math.sin(camYaw * 0.5) * 40;
  const moonY = H * 0.23;
  const mg = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 185);
  mg.addColorStop(0, 'rgba(255, 245, 214, 0.95)');
  mg.addColorStop(0.22, 'rgba(245, 212, 142, 0.35)');
  mg.addColorStop(0.6, 'rgba(130, 186, 166, 0.10)');
  mg.addColorStop(1, 'rgba(13, 34, 36, 0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(moonX, moonY, 185, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff5dc'; ctx.beginPath(); ctx.arc(moonX, moonY, 26, 0, Math.PI * 2); ctx.fill();

  // 4. Layered Song-Dynasty Mi-Fu Misty Ink Mountains on Horizon
  const horizonY = H * 0.52;
  const drawMountainLayer = (amp, freq, phase, yOff, col) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      const a = (x / W) * Math.PI * freq + camYaw * 0.6 + phase;
      const y = horizonY + yOff - Math.abs(Math.sin(a) * amp + Math.sin(a * 2.3) * amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  };
  drawMountainLayer(76, 2.2, 0.6, -12, 'rgba(22, 49, 46, 0.72)');
  drawMountainLayer(46, 3.1, 2.1, 4, 'rgba(14, 33, 30, 0.88)');

  // 5. Shimmering Moonlit Mirror Lake Reflections
  const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, H);
  lakeGrad.addColorStop(0, 'rgba(18, 48, 44, 0.92)');
  lakeGrad.addColorStop(0.45, 'rgba(9, 26, 24, 0.96)');
  lakeGrad.addColorStop(1, 'rgba(4, 12, 11, 1)');
  ctx.fillStyle = lakeGrad; ctx.fillRect(0, horizonY, W, H - horizonY);
  // Shimmering moon reflection ripples
  for (let i = 0; i < 16; i++) {
    const ry = horizonY + 12 + i * ((H - horizonY) / 18);
    const rw = (38 + i * 11) * (0.75 + 0.25 * Math.sin(t * 2.2 + i));
    ctx.fillStyle = 'rgba(255, 224, 148, ' + (0.16 * (1 - i / 18)).toFixed(3) + ')';
    ctx.fillRect(moonX - rw / 2 + Math.sin(t * 1.6 + i) * 14, ry, rw, 2);
  }

  // 6. 3D Sacred Golden Mandala Rings on the Lake Surface
  const centerP = project3D(0, 0, 0);
  [120, 220, 310].forEach((rad, idx) => {
    ctx.beginPath();
    for (let s = 0; s <= 64; s++) {
      const a = (s / 64) * Math.PI * 2;
      const pt = project3D(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      if (s === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = idx === 1 ? 'rgba(230, 196, 127, 0.36)' : 'rgba(134, 239, 172, 0.16)';
    ctx.lineWidth = idx === 1 ? 1.8 : 1.0;
    ctx.stroke();
  });

  // 7. Expanding 3D Acoustic & Incense Shockwaves
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]; sw.age += 0.014;
    if (sw.age >= 1) { shockwaves.splice(i, 1); continue; }
    const rad = 40 + sw.age * 280 * sw.maxScale;
    ctx.beginPath();
    for (let s = 0; s <= 48; s++) {
      const a = (s / 48) * Math.PI * 2;
      const pt = project3D(sw.x + Math.cos(a) * rad, 2, sw.z + Math.sin(a) * rad);
      if (s === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = sw.color; ctx.globalAlpha = Math.max(0, 0.85 * (1 - sw.age)); ctx.lineWidth = 3 * (1 - sw.age);
    ctx.stroke(); ctx.globalAlpha = 1;
  }

  // 8. 6 Orbiting 3D Luminous Meditation Seats (depth-sorted)
  const seatDefs = ['禅席 1', '禅席 2', '禅席 3', '禅席 4', '禅席 5', '玄奘 AI ✦'];
  const seats = seatDefs.map((lbl, i) => {
    const a = (i / 6) * Math.PI * 2 + t * 0.08;
    const p = project3D(Math.cos(a) * 220, 8 + Math.sin(t * 1.4 + i) * 5, Math.sin(a) * 220);
    return { ...p, i, lbl, isAi: i === 5 };
  });
  // Connecting dharma ley lines
  ctx.strokeStyle = 'rgba(230, 196, 127, 0.18)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  seats.forEach((s, idx) => { const n = seats[(idx + 1) % seats.length]; ctx.moveTo(s.x, s.y); ctx.lineTo(n.x, n.y); });
  ctx.stroke();

  seats.sort((a, b) => b.d - a.d).forEach((s) => {
    const r = Math.max(10, 26 * s.s);
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, r * 2.2);
    g.addColorStop(0, s.isAi ? 'rgba(255, 214, 108, 0.95)' : 'rgba(134, 239, 172, 0.88)');
    g.addColorStop(0.45, s.isAi ? 'rgba(230, 170, 62, 0.35)' : 'rgba(46, 138, 98, 0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    // Lotus cushion ellipse
    ctx.strokeStyle = s.isAi ? '#ffe08a' : '#a7f3c5'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = s.isAi ? '#fff2c2' : '#d8fbe5';
    ctx.beginPath(); ctx.arc(s.x, s.y - r * 0.25, r * 0.34, 0, Math.PI * 2); ctx.fill();
    // Seat label
    ctx.fillStyle = '#f8f2e4'; ctx.font = '600 12px "Songti SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(s.lbl, s.x, s.y - r * 1.15);
  });

  // 9. Centerpiece 3D Breathing Golden Lotus Mandala + Bronze Censer + Curling Incense Smoke
  const lotusScale = (0.9 + breath * 0.24) * centerP.s;
  const lg = ctx.createRadialGradient(centerP.x, centerP.y - 14 * lotusScale, 4, centerP.x, centerP.y - 14 * lotusScale, 120 * lotusScale);
  lg.addColorStop(0, 'rgba(255, 236, 170, 0.85)');
  lg.addColorStop(0.42, 'rgba(226, 172, 72, 0.30)');
  lg.addColorStop(1, 'rgba(226, 172, 72, 0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(centerP.x, centerP.y - 14 * lotusScale, 120 * lotusScale, 0, Math.PI * 2); ctx.fill();

  for (let p = 0; p < 12; p++) {
    const a = (p / 12) * Math.PI * 2 + t * 0.22;
    const tip = project3D(Math.cos(a) * (62 + breath * 14), 26 + breath * 10, Math.sin(a) * (62 + breath * 14));
    ctx.fillStyle = p % 2 === 0 ? 'rgba(250, 214, 130, 0.78)' : 'rgba(232, 176, 86, 0.58)';
    ctx.beginPath();
    ctx.moveTo(centerP.x, centerP.y);
    ctx.quadraticCurveTo((centerP.x + tip.x) / 2, tip.y - 18 * lotusScale, tip.x, tip.y);
    ctx.quadraticCurveTo((centerP.x + tip.x) / 2, centerP.y + 8 * lotusScale, centerP.x, centerP.y);
    ctx.fill();
  }
  // Curling sandalwood incense silk smoke
  ctx.strokeStyle = 'rgba(246, 236, 214, 0.34)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let sy = 0; sy < 150; sy += 6) {
    const sp = project3D(Math.sin(sy * 0.05 - t * 2.0) * (8 + sy * 0.14), 16 + sy, Math.cos(sy * 0.04 - t * 1.5) * (6 + sy * 0.1));
    if (sy === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
  }
  ctx.stroke();

  // Golden Incense Light Pillars
  for (let i = pillars.length - 1; i >= 0; i--) {
    const pl = pillars[i]; pl.age += 0.012;
    if (pl.age >= 1) { pillars.splice(i, 1); continue; }
    const a = Math.sin(pl.age * Math.PI) * 0.72;
    const pg = ctx.createLinearGradient(centerP.x, centerP.y, centerP.x, 0);
    pg.addColorStop(0, 'rgba(255, 224, 138, ' + a.toFixed(3) + ')');
    pg.addColorStop(1, 'rgba(255, 224, 138, 0)');
    ctx.fillStyle = pg;
    const pw = 24 + pl.age * 46;
    ctx.fillRect(centerP.x - pw / 2, 0, pw, centerP.y);
  }

  // 10. Floating 3D Kongming Sky Lanterns + Golden Fireflies + Falling Petals
  for (const lan of skyLanterns) {
    lan.y += lan.vy;
    if (lan.y > 460) { lan.y = 10; lan.x = (Math.random() - 0.5) * 600; lan.z = (Math.random() - 0.5) * 420; }
    const lp = project3D(lan.x + Math.sin(t + lan.ph) * 14, lan.y, lan.z);
    const lr = Math.max(4, 13 * lp.s);
    const gl = ctx.createRadialGradient(lp.x, lp.y, 1, lp.x, lp.y, lr * 3.2);
    gl.addColorStop(0, 'rgba(255, 232, 152, 0.95)');
    gl.addColorStop(0.45, 'rgba(246, 172, 72, 0.35)');
    gl.addColorStop(1, 'rgba(246, 172, 72, 0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lp.x, lp.y, lr * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff1c2'; ctx.beginPath(); ctx.arc(lp.x, lp.y, lr * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  for (const ff of fireflies) {
    const a = ff.a + t * ff.sp;
    const fp = project3D(Math.cos(a) * ff.r, ff.y + Math.sin(t * 2 + ff.ph) * 18, Math.sin(a) * ff.r);
    const fa = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3 + ff.ph));
    ctx.fillStyle = 'rgba(255, 224, 132, ' + fa.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(fp.x, fp.y, Math.max(1.5, 3.2 * fp.s), 0, Math.PI * 2); ctx.fill();
  }
  for (let i = petals.length - 1; i >= 0; i--) {
    const pt = petals[i]; pt.age += 0.012; pt.y += pt.vy; pt.x += pt.vx + Math.sin(t * 2 + pt.rot) * 0.6; pt.rot += 0.05;
    if (pt.y < -10 || pt.age > 3.5) { petals.splice(i, 1); continue; }
    const pp = project3D(pt.x, pt.y, pt.z);
    ctx.save(); ctx.translate(pp.x, pp.y); ctx.rotate(pt.rot);
    ctx.fillStyle = pt.col; ctx.globalAlpha = Math.max(0, 1 - pt.age / 3.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 5.5 * pp.s, 2.8 * pp.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
render();
</script>
</body>
</html>`;
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers: safeHeaders });
}
