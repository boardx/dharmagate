/**
 * DharmaGate Unified 3D Temple Sanctuary & Host-Relayed WebRTC Co-Practice v1.5.4 (/social, /zh/social)
 * 10-Round Multi-User Hardened (2..10+ concurrent users):
 * - Deterministic collision-free 3D seating (0..999)
 * - Host-Relayed WebRTC DataChannel + WebAudio MCU Pure-Voice Mixer (zero Cloudflare media cost)
 * - Auto-mute during synchronized meditation + Spacebar Push-To-Talk
 * - Late-joiner full state hydration (active countdown, incense/chant totals, last 12 chats)
 * - Unified Desktop/Web protocol + msgId deduplication + WebAudio Bell & Mokugyo + rAF-throttled UI
 */

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const RELAY_ORIGIN = 'https://dharmagate-zen-relay.boardx.workers.dev';
const RELAY_WS = 'wss://dharmagate-zen-relay.boardx.workers.dev';

export function isZenSocialPath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/zh/social' || clean === '/social' || clean === '/zen-social' || clean === '/zh/zen-social';
}

export function renderZenSocialPage(request) {
  const url = new URL(request.url);
  const rawRoom = (url.searchParams.get('room') || url.searchParams.get('invite') || 'DG-10-MAIN').trim().toUpperCase();
  const room = rawRoom.replace(/[^A-Z0-9_-]/g, '').slice(0, 40) || 'DG-10-MAIN';
  const siteMatch = room.match(/(DG-\d{2})/i);
  const siteCode = siteMatch ? siteMatch[1].toUpperCase() : 'DG-10';
  const requestedSpace = (url.searchParams.get('space') || '').trim().replace(/[^a-z0-9_]/gi, '').slice(0, 32);

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>达摩之门 · 3D 千人共修道场（${esc(room)}）</title>
<style>
:root{--bg:#06110d;--panel:rgba(10,23,18,0.84);--gold:#e8c783;--jade:#9ef0c0;--ink:#f2ede2;--muted:#9fb2a7;--line:rgba(223,189,126,0.28)}
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:var(--bg);color:var(--ink);font:14px/1.5 "PingFang SC",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#zen-canvas{position:fixed;inset:0;width:100vw;height:100vh;display:block;cursor:grab}
#zen-canvas:active{cursor:grabbing}
.hud-top{position:fixed;top:14px;left:14px;right:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;z-index:20;pointer-events:none;flex-wrap:wrap}
.hud-top>*{pointer-events:auto}
.pill-bar{display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:var(--panel);backdrop-filter:blur(16px);border:1px solid var(--line);box-shadow:0 12px 32px rgba(0,0,0,0.45)}
.seal{width:24px;height:24px;border-radius:7px;background:linear-gradient(145deg,#a33725,#6c1f14);border:1px solid var(--gold);color:#f9ebd0;display:inline-flex;align-items:center;justify-content:center;font:600 13px/1 "Songti SC",serif}
.badge{font-size:11.5px;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,0.06);border:1px solid rgba(223,189,126,0.22);color:#e6d4ad}
.badge.live{color:var(--jade);border-color:rgba(158,240,192,0.4);background:rgba(30,90,64,0.32)}
.badge.p2p{color:#ffd98a;border-color:rgba(232,199,131,0.45);background:rgba(130,90,28,0.28)}
button{appearance:none;border:1px solid var(--line);background:rgba(15,31,24,0.84);color:var(--ink);border-radius:999px;padding:6px 12px;font-size:12.5px;cursor:pointer;transition:.15s}
button:hover{border-color:var(--gold);transform:translateY(-1px)}
button.primary{background:linear-gradient(135deg,#25684d,#1a4b37);border-color:rgba(158,240,192,0.5);color:#f3faf5;font-weight:600}
button.danger{background:linear-gradient(135deg,#7c2d23,#571e17);border-color:rgba(248,160,140,0.5);color:#fff2ef}
button.gold{background:linear-gradient(135deg,#c99f54,#9b7232);border-color:#f3d89c;color:#141008;font-weight:700}
button.seg{padding:4px 9px;font-size:11.5px}
button.seg.active{border-color:var(--gold);background:rgba(232,199,131,0.2);color:#fff0cc}
.left-panel{position:fixed;top:68px;left:14px;bottom:76px;width:320px;max-width:calc(100vw - 28px);background:var(--panel);backdrop-filter:blur(18px);border:1px solid var(--line);border-radius:18px;padding:13px;display:flex;flex-direction:column;gap:9px;z-index:18;box-shadow:0 24px 60px rgba(0,0,0,0.55);overflow-y:auto}
.left-panel.collapsed{display:none}
.sec-card{background:rgba(255,255,255,0.035);border:1px solid rgba(223,189,126,0.16);border-radius:13px;padding:10px 11px;display:flex;flex-direction:column;gap:7px}
.row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.peer-list{display:flex;flex-direction:column;gap:4px;max-height:132px;overflow-y:auto}
.peer-item{display:flex;align-items:center;justify-content:space-between;padding:4px 8px;border-radius:9px;background:rgba(255,255,255,0.04);font-size:11.5px;cursor:pointer}
.peer-item:hover{background:rgba(232,199,131,0.12)}
.chat-log{flex:1;min-height:100px;max-height:180px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;font-size:12px;padding-right:4px}
.chat-msg{padding:5px 9px;border-radius:10px;background:rgba(255,255,255,0.045);border:1px solid rgba(223,189,126,0.12);line-height:1.45;word-break:break-word}
.chat-msg strong{color:var(--gold)}
.chat-form{display:flex;gap:6px}
.chat-form input{flex:1;min-width:0;background:rgba(0,0,0,0.34);border:1px solid var(--line);border-radius:999px;padding:6px 11px;color:var(--ink);font-size:12px;outline:none}
.chat-form input:focus{border-color:var(--jade)}
.dock{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;padding:8px 14px;border-radius:999px;background:var(--panel);backdrop-filter:blur(16px);border:1px solid var(--line);box-shadow:0 16px 40px rgba(0,0,0,0.55);z-index:20;max-width:calc(100vw - 24px);overflow-x:auto}
.toast{position:fixed;top:68px;left:50%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;background:rgba(16,42,31,0.94);border:1px solid var(--jade);color:#e9faf0;font-size:12.5px;z-index:40;opacity:0;pointer-events:none;transition:.22s}
.toast.show{opacity:1}
.handoff-overlay{position:fixed;inset:0;z-index:60;background:rgba(4,12,9,0.72);backdrop-filter:blur(14px);display:flex;align-items:center;justify-content:center;padding:18px;transition:.25s}
.handoff-overlay.hidden{display:none!important}
.handoff-card{width:min(480px,94vw);background:linear-gradient(165deg,#10261d,#081510);border:1.5px solid rgba(223,189,126,0.52);border-radius:22px;padding:24px 26px;box-shadow:0 32px 90px rgba(0,0,0,0.78);display:flex;flex-direction:column;gap:14px}
.handoff-nick-row{display:flex;gap:8px;align-items:center}
.handoff-nick-row input{flex:1;background:rgba(0,0,0,0.36);border:1px solid rgba(223,189,126,0.42);border-radius:12px;padding:10px 13px;color:#f6efe0;font-size:14px;outline:none}
.handoff-nick-row input:focus{border-color:#9ef0c0}
.handoff-status{font-size:12px;color:#9ef0c0;background:rgba(158,240,192,0.09);border:1px solid rgba(158,240,192,0.24);border-radius:10px;padding:8px 12px;line-height:1.55}
@media(max-width:720px){.left-panel{width:calc(100vw - 28px);bottom:76px;max-height:50vh;top:auto}}
</style>
</head>
<body>
<canvas id="zen-canvas"></canvas>

<div class="hud-top">
  <div class="pill-bar">
    <span class="seal">门</span>
    <strong id="site-title" style="font:600 14px/1 'Songti SC',serif;color:#f6e6c4;">达摩之门 · ${esc(room)}</strong>
    <span class="badge live" id="peer-count-badge">🟢 1/1000 在席</span>
    <span class="badge p2p" id="relay-mode-badge">⚡ 连接房主中继…</span>
    <span class="badge" id="timer-badge">20:00</span>
  </div>
  <div class="pill-bar">
    <button type="button" onclick="setCamera('aerial')">🦅 千人鸟瞰</button>
    <button type="button" onclick="setCamera('courtyard')">🏛️ 中庭</button>
    <button type="button" onclick="setCamera('cushion')">🪷 禅席</button>
    <button type="button" onclick="togglePanel()">面板</button>
    <button type="button" onclick="copyInvite()">🔗 邀请同修</button>
    <button type="button" class="primary" onclick="openInDesktopClient(true)" title="如已安装达摩之门客户端，立即唤起并进入本房间">🚀 用客户端打开</button>
    <a href="/downloads/DharmaGate-v1.5.7-macOS-arm64.zip" download style="text-decoration:none;"><button type="button" class="gold">⬇ Mac 客户端</button></a>
  </div>
</div>

<!-- Smart Client Auto-Launch & 1-Click Guest Onboarding Card -->
<div class="handoff-overlay" id="invite-handoff-overlay" role="dialog" aria-modal="true" aria-label="同修邀约入座引导">
  <div class="handoff-card">
    <div style="display:flex;align-items:center;gap:12px;">
      <span class="seal" style="width:40px;height:40px;font-size:20px;">门</span>
      <div>
        <div style="font:600 18px/1.3 'Songti SC',serif;color:#f7e4bc;">诚邀同修 · 进入 3D 禅堂共修</div>
        <div style="font-size:12px;color:#b8cabf;margin-top:2px;">房间口令：<strong style="color:#dfbd7e;">${esc(room)}</strong> · 实时同堂敬香 · 纯语音连麦 · 同步静坐</div>
      </div>
    </div>
    <div class="handoff-status" id="handoff-status">
      🚀 正在尝试唤起您电脑上的「达摩之门」客户端直达本房间…<br/>
      <span style="color:#c8d9cf;">如未安装客户端，下方 1 秒填法名即可直接在网页免费入座！</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;">
      <label for="handoff-nick-input" style="font-size:12px;color:#dfbd7e;font-weight:600;">您的共修法名（免注册 · 自动记住）</label>
      <div class="handoff-nick-row">
        <input id="handoff-nick-input" maxlength="20" placeholder="输入您的法名，如 清风居士…" />
        <button type="button" onclick="rollZenNick()" title="随机换一个雅致法名">🎲 换一个</button>
      </div>
    </div>
    <button type="button" class="primary" style="padding:11px 16px;font-size:14px;font-weight:600;" onclick="confirmWebEntry()">🙏 1 秒网页直接入座共修（免登录）</button>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button type="button" style="padding:8px 10px;border-color:rgba(158,240,192,0.45);color:#b7f5d2;" onclick="openInDesktopClient(true)">🚀 唤起桌面客户端</button>
      <a href="/downloads/DharmaGate-v1.5.7-macOS-arm64.zip" download style="text-decoration:none;"><button type="button" class="gold" style="width:100%;padding:8px 10px;">⬇ 下载 Mac 客户端</button></a>
    </div>
    <div style="font-size:11px;color:#9bb3a6;text-align:center;">💡 客户端支持 5ms 离线 3D 佛像、4,885 部离线大藏经与本机隐私 AI 善知识</div>
  </div>
</div>

<aside class="left-panel" id="left-panel">
  <div class="sec-card">
    <div class="row" style="justify-content:space-between;">
      <strong style="color:var(--gold);font-size:13px;">房间 ${esc(room)}</strong>
      <span id="role-pill" class="badge" style="font-size:11px;">同步中</span>
    </div>
    <div class="row" style="font-size:11.5px;color:var(--muted);justify-content:space-between;">
      <span>🕯️ 共上 <strong id="incense-num" style="color:#f5dba1;">0</strong> 炷香</span>
      <span>📿 共念 <strong id="chant-num" style="color:#9ef0c0;">0</strong> 声</span>
    </div>
    <div class="row" style="justify-content:space-between;">
      <button type="button" class="seg host-only-ctrl" onclick="pickMinutes(10,this)">10分</button>
      <button type="button" class="seg host-only-ctrl" onclick="pickMinutes(15,this)">15分</button>
      <button type="button" class="seg host-only-ctrl active" onclick="pickMinutes(20,this)">20分</button>
      <button type="button" class="seg host-only-ctrl" onclick="pickMinutes(30,this)">30分</button>
    </div>
    <button type="button" class="primary host-only-ctrl" id="start-sit-btn" onclick="toggleSyncedMeditation()">🔔 全房同步静坐 · 入定</button>
    <div id="host-space-row" style="display:flex;align-items:center;gap:6px;">
      <span style="font-size:11px;color:var(--muted);white-space:nowrap;">🏛️ 道场样式</span>
      <select id="space-style-select" class="host-only-ctrl" onchange="hostChangeSpace(this.value)" style="flex:1;background:rgba(0,0,0,0.34);border:1px solid var(--line);border-radius:8px;padding:4px 7px;color:var(--ink);font-size:11.5px;">
        <option value="grand_buddha_hall">大雄宝殿（金色佛像）</option>
        <option value="chan_meditation_hall">禅堂（东西广单·跑香道）</option>
        <option value="dharma_lecture_hall">法堂（狮子法座·讲经案）</option>
        <option value="mountain_gate_cloister">山门与回廊（三解脱门）</option>
        <option value="refectory_tea_hall">五观斋堂与客堂</option>
        <option value="songfeng">松风禅院</option>
        <option value="zhulin">竹林茶禅</option>
        <option value="yueye">净土莲池</option>
        <option value="emei_cloud">峨眉云海金顶</option>
        <option value="ci_en">慈恩翻经阁</option>
        <option value="kyoto_karesansui">京都枯山水</option>
        <option value="koya_shingon">高野山真言</option>
        <option value="tibet_gompa">西藏雪域扎仓</option>
        <option value="sea_theravada">南传森林戒堂</option>
        <option value="nalanda">那烂陀古塔</option>
        <option value="water_moon_minimal">当代水月极简</option>
      </select>
    </div>
    <div id="guest-lock-note" style="display:none;font-size:11px;color:#e8c783;padding:4px 8px;border-radius:8px;background:rgba(232,199,131,0.1);border:1px solid rgba(232,199,131,0.28);">🔒 空间样式与共修计时由房主统一控制并实时同步全堂</div>
    <label style="font-size:11px;color:var(--muted);display:flex;align-items:center;gap:5px;">
      <input type="checkbox" id="auto-mute-chk" checked> 入定自动闭麦 · 按住空格轻声发言
    </label>
    <div class="grid-2">
      <button type="button" id="voice-btn" onclick="toggleVoice()">🎙️ 纯语音连麦</button>
      <button type="button" onclick="doRitual('incense')">🕯️ 敬香发愿</button>
      <button type="button" onclick="doRitual('chant')">📿 同步木鱼念佛</button>
      <button type="button" onclick="doRitual('bell')">🔔 击引磬</button>
    </div>
  </div>

  <div class="sec-card">
    <div class="row" style="justify-content:space-between;">
      <strong style="font-size:12px;color:#9ef0c0;">🪷 同堂共修莲友（点名 @ 交流）</strong>
      <input id="nick-input" value="" placeholder="法名" style="width:86px;background:rgba(0,0,0,0.3);border:1px solid var(--line);border-radius:8px;padding:3px 7px;color:var(--ink);font-size:11.5px;" onchange="updateNick()">
    </div>
    <div class="peer-list" id="peer-list"></div>
  </div>

  <div class="sec-card" style="flex:1;">
    <div class="row" style="justify-content:space-between;">
      <strong style="font-size:12px;color:var(--gold);">💬 轻声共语</strong>
      <div class="row" style="gap:4px;">
        <button type="button" class="seg" onclick="quickSay('阿弥陀佛 🙏')">阿弥陀佛</button>
        <button type="button" class="seg" onclick="quickSay('随喜赞叹 🪷')">随喜</button>
        <button type="button" class="seg" onclick="quickSay('吃茶去 🍵')">吃茶</button>
      </div>
    </div>
    <div class="chat-log" id="chat-log">
      <div class="chat-msg"><strong>道场知客</strong>：已加载与客户端一致的 1,016 席千人 3D 寺庙实景。所有对谈、同步打坐与纯语音优先经房主电脑 WebRTC P2P 中继（支持 2–10+ 人同堂共修）。</div>
    </div>
    <form class="chat-form" onsubmit="sendChat(event)">
      <input id="chat-input" placeholder="轻声交流，回车发送…" maxlength="200">
      <button type="submit" class="primary" style="padding:6px 11px;">发送</button>
    </form>
  </div>
</aside>

<div class="dock">
  <button type="button" onclick="doRitual('bow')">🙏 合十</button>
  <button type="button" onclick="doRitual('sit')">🧘 入定</button>
  <button type="button" onclick="doRitual('incense')">🕯️ 上香</button>
  <button type="button" onclick="doRitual('bell')">🔔 击磬</button>
  <button type="button" onclick="doRitual('tea')">🍵 奉茶</button>
  <button type="button" onclick="doRitual('lantern')">🪷 放灯</button>
</div>

<div class="toast" id="toast"></div>
<div id="remote-audios" style="display:none"></div>

<script src="${RELAY_ORIGIN}/assets/sites_geo_81.js?v=157"></script>
<script src="${RELAY_ORIGIN}/assets/sites_3d_dna_81.js?v=157"></script>
<script src="${RELAY_ORIGIN}/assets/zen3d.bundle.js?v=157"></script>
<script>
const ROOM_CODE = ${JSON.stringify(room)};
const SITE_CODE = ${JSON.stringify(siteCode)};
const REQ_SPACE = ${JSON.stringify(requestedSpace)};
const RELAY_WS = ${JSON.stringify(RELAY_WS)};
const MY_PEER_ID = 'web_' + Math.random().toString(36).slice(2, 9);
const ZEN_NICKS = ['清风居士', '明月行者', '松风行者', '莲心同修', '妙音居士', '云水行者', '静心居士', '青莲同修', '竹影行者', '慈航居士'];
let myName = localStorage.getItem('dg_web_nick') || (ZEN_NICKS[Math.floor(Math.random() * ZEN_NICKS.length)] + '-' + MY_PEER_ID.slice(-2).toUpperCase());
document.getElementById('nick-input').value = myName;
const handoffNickEl = document.getElementById('handoff-nick-input');
if (handoffNickEl) handoffNickEl.value = myName;

function buildDesktopDeepLink() {
  const spaceParam = REQ_SPACE ? ('&space=' + encodeURIComponent(REQ_SPACE)) : '';
  return 'dharmagate://join?room=' + encodeURIComponent(ROOM_CODE) + spaceParam;
}

function openInDesktopClient(manual) {
  const url = buildDesktopDeepLink();
  const statusEl = document.getElementById('handoff-status');
  if (manual && statusEl) {
    statusEl.innerHTML = '🚀 已发送唤起指令（<code>' + url + '</code>）！若浏览器弹出确认框，请点击「打开 DharmaGate Zen」。';
  }
  try {
    let iframe = document.getElementById('dg-deeplink-frame');
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'dg-deeplink-frame';
      iframe.style.display = 'none';
      document.body.appendChild(iframe);
    }
    iframe.src = url;
  } catch (_) {
    if (manual) window.location.href = url;
  }
  if (manual) showToast('🚀 正在唤起达摩之门桌面客户端…');
}

function rollZenNick() {
  const base = ZEN_NICKS[Math.floor(Math.random() * ZEN_NICKS.length)];
  const next = base + '-' + Math.random().toString(36).slice(2, 4).toUpperCase();
  if (handoffNickEl) handoffNickEl.value = next;
}

function confirmWebEntry() {
  const chosen = (handoffNickEl?.value || '').trim() || myName;
  myName = chosen;
  localStorage.setItem('dg_web_nick', myName);
  const nickInput = document.getElementById('nick-input');
  if (nickInput) nickInput.value = myName;
  document.getElementById('invite-handoff-overlay')?.classList.add('hidden');
  if (typeof saveNick === 'function') saveNick();
  playZenBell();
  showToast('🙏 欢迎「' + myName + '」入席！点下方可敬香发愿，点左侧可纯语音连麦');
}

// Automatic Smart Redirect:
// 1. Immediately attempt to wake installed Desktop App via dharmagate://join?room=...
// 2. If browser loses focus/visibility within 1.5s -> Desktop App opened! Quietly show confirmation and avoid duplicate Web audio.
// 3. If Desktop App is NOT installed after 1.5s -> automatically fall back to Web 3D room (returning users auto-enter with 0 clicks; first-time guests see 1-click name entry).
(function initInviteHandoff() {
  const sp = new URLSearchParams(window.location.search);
  const statusEl = document.getElementById('handoff-status');
  const overlay = document.getElementById('invite-handoff-overlay');
  if (sp.get('web') === '1') {
    overlay?.classList.add('hidden');
    return;
  }

  let appOpened = false;
  const markAppOpened = () => {
    if (appOpened) return;
    appOpened = true;
    if (statusEl) {
      statusEl.innerHTML = '✅ <strong>已为您自动跳转至「达摩之门」桌面客户端！</strong><br/><span style="color:#c8d9cf;">您可以直接关闭此网页，或点击下方按钮改用网页版共修。</span>';
    }
    try { if (ws && ws.readyState === 1) ws.close(); } catch (_) {}
  };

  const onVis = () => { if (document.hidden) markAppOpened(); };
  const onBlur = () => { markAppOpened(); };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('blur', onBlur);

  // Trigger automatic native app launch right away
  setTimeout(() => openInDesktopClient(false), 180);

  // After 1.6s, if browser stayed in foreground -> app not installed -> smooth automatic Web fallback!
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('blur', onBlur);
    if (appOpened) return;
    const hasSavedNick = Boolean(localStorage.getItem('dg_web_nick'));
    if (hasSavedNick) {
      // Returning web user: 0-click auto-enter into 3D temple!
      confirmWebEntry();
    } else if (statusEl) {
      statusEl.innerHTML = '🏯 未检测到本机客户端，已自动切换至<strong>网页 3D 禅堂</strong>。<br/><span style="color:#c8d9cf;">确认下方法名后点按钮即刻入座，完全免登录！</span>';
    }
  }, 1600);
})();

let engine = null;
let ws = null;
let hostPeerId = null;
let isHost = false;
let peers = [];
let incenseCount = 0;
let chantCount = 0;
let selectedMinutes = 20;
let meditationRunning = false;
let timerEndsAt = 0;
let timerInterval = null;
let localStream = null;
let voiceOn = false;
let voiceMutedByMeditation = false;
let audioCtx = null;
let mcuDest = null;
let rosterRaf = 0;
let heartbeatTimer = null;

// Event deduplication ring buffer (prevents double-counting across P2P + fallback)
const seenMsgIds = new Set();
function markSeen(id) {
  if (!id) return false;
  if (seenMsgIds.has(id)) return true;
  seenMsgIds.add(id);
  if (seenMsgIds.size > 300) {
    const first = seenMsgIds.values().next().value;
    seenMsgIds.delete(first);
  }
  return false;
}
function newMsgId() { return MY_PEER_ID + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6); }

// Real studio-recorded Temple Bronze Yinqing (引磬/铜钵) & Mokugyo (木鱼) with warm bronze fallback
const YINQING_URL = '${RELAY_ORIGIN}/assets/yinqing.mp3';
const MOKUGYO_URL = '${RELAY_ORIGIN}/assets/mokugyo.mp3';
function playZenBell() {
  try {
    const a = new Audio(YINQING_URL);
    a.volume = 0.72;
    const p = a.play();
    if (p && p.catch) p.catch(() => playZenBellFallback());
  } catch (_) { playZenBellFallback(); }
}
function playZenBellFallback() {
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    // Warm struck bronze partials (inharmonic ratios 1 : 2.756 : 5.404 + gentle 2.2Hz shimmer)
    [[396, 0.14, 4.2], [398.2, 0.08, 4.0], [1091, 0.055, 2.6], [2140, 0.025, 1.5]].forEach(([freq, amp, dur]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(now); osc.stop(now + dur + 0.05);
    });
  } catch (_) {}
}
function playMokugyo() {
  try {
    const a = new Audio(MOKUGYO_URL);
    a.volume = 0.78;
    const p = a.play();
    if (p && p.catch) p.catch(() => playMokugyoFallback());
  } catch (_) { playMokugyoFallback(); }
}
function playMokugyoFallback() {
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.075);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g).connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.14);
  } catch (_) {}
}

// Host-Relayed WebRTC Star Topology + Host WebAudio MCU Audio Mixer (zero Cloudflare media traffic!)
const peerConns = new Map(); // remotePeerId -> { pc, dc, pendingIce: [] }
const RTC_CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

function appendChat(author, text) {
  const log = document.getElementById('chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = '<strong>' + String(author).replace(/</g,'&lt;') + '</strong>：' + String(text).replace(/</g,'&lt;');
  log.appendChild(div);
  while (log.children.length > 80) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}

let currentSpaceId = 'zhulin';
let currentLighting = 'dawn';

function applySpaceAndLighting(spaceId, lighting, announce) {
  const nextSpace = spaceId || currentSpaceId;
  const nextLight = lighting || currentLighting;
  const changed = nextSpace !== currentSpaceId || nextLight !== currentLighting;
  currentSpaceId = nextSpace;
  currentLighting = nextLight;
  const sel = document.getElementById('space-style-select');
  if (sel && [...sel.options].some(o => o.value === nextSpace)) sel.value = nextSpace;
  if (engine && changed) {
    engine.setSpace(nextSpace);
    engine.setLighting(nextLight);
    if (announce) showToast('🏛️ 房主已同步切换道场空间样式');
  }
}

function syncHostControlLocks() {
  document.querySelectorAll('.host-only-ctrl').forEach(el => {
    el.disabled = !isHost;
    el.style.opacity = isHost ? '1' : '0.52';
    el.style.cursor = isHost ? 'pointer' : 'not-allowed';
  });
  const note = document.getElementById('guest-lock-note');
  if (note) note.style.display = isHost ? 'none' : 'block';
  const btn = document.getElementById('start-sit-btn');
  if (btn && !isHost) {
    btn.textContent = meditationRunning ? '🧘 跟随房主静坐入定中…' : '⏳ 等待房主发起同步静坐';
  } else if (btn && isHost) {
    btn.textContent = meditationRunning ? '⏹ 结束同步静坐 · 出定' : '🔔 全房同步静坐 · 入定';
  }
}

function hostChangeSpace(nextSpace) {
  if (!isHost) { showToast('🔒 仅房主可切换道场空间样式'); return; }
  applySpaceAndLighting(nextSpace, currentLighting, false);
  sendSignal({ type: 'space_change', spaceId: currentSpaceId, lighting: currentLighting });
  broadcastEvent({ type: 'space_change', spaceId: currentSpaceId, lighting: currentLighting });
  showToast('🏛️ 已向全堂同步切换空间样式');
}

function init3D() {
  const geo = (window.DG_SITES_GEO_81 || {})[SITE_CODE] || { spaceId: 'zhulin', spaceName: '曹溪竹林祖庭堂', lighting: 'dawn' };
  const siteDna = (window.DG_SITES_3D_DNA_81 || {})[SITE_CODE] || null;
  currentSpaceId = REQ_SPACE || geo.spaceId || 'zhulin';
  currentLighting = geo.lighting || 'dawn';
  const sel = document.getElementById('space-style-select');
  if (sel && [...sel.options].some(o => o.value === currentSpaceId)) sel.value = currentSpaceId;
  document.getElementById('site-title').textContent = SITE_CODE + ' · ' + (geo.spaceName || ROOM_CODE) + (siteDna ? ' · ' + siteDna.deityName.split('（')[0] : '');
  const canvas = document.getElementById('zen-canvas');
  if (typeof window.createZen3DEngine === 'function') {
    engine = window.createZen3DEngine(canvas, {});
    engine.setSpace(currentSpaceId, siteDna);
    engine.setLighting(currentLighting);
    engine.setViewMode('aerial');
    setTimeout(() => engine?.setViewMode?.('courtyard'), 350);
  }
}

function setCamera(mode) { engine?.setViewMode?.(mode); }
function togglePanel() { document.getElementById('left-panel').classList.toggle('collapsed'); }

// Deterministic collision-free 3D seating for up to 1,000 concurrent peers (inner ring 10 seats + outer rings)
const TATAMI_SEAT_COORDS = [
  [-2.55, 0.15], [-1.70, 1.25], [-0.55, 1.85], [0.55, 1.85], [1.70, 1.25],
  [2.55, 0.15], [-2.20, 2.35], [-0.85, 2.85], [0.85, 2.85], [2.20, 2.35],
];
const renderedRemoteIds = new Set();
function seatPoseForIndex(seatIdx) {
  const s = Math.max(0, Number(seatIdx || 0));
  if (s < TATAMI_SEAT_COORDS.length) {
    const [x, z] = TATAMI_SEAT_COORDS[s];
    return { x, z, yaw: Math.atan2(-x, -2.35 - z) };
  }
  const ring = Math.floor((s - 10) / 24) + 1;
  const posInRing = (s - 10) % 24;
  const angle = (posInRing / 24) * Math.PI * 2;
  const r = 6.2 + ring * 1.45;
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, yaw: Math.atan2(-Math.cos(angle) * r, -Math.sin(angle) * r) };
}

function scheduleRosterRender() {
  if (rosterRaf) return;
  rosterRaf = requestAnimationFrame(() => {
    rosterRaf = 0;
    renderRosterNow();
  });
}

function renderRosterNow() {
  document.getElementById('peer-count-badge').textContent = '🟢 ' + Math.max(1, peers.length) + '/1000 在席';
  document.getElementById('role-pill').textContent = isHost ? '👑 房主中继主机' : '🪷 已连入房主';
  const box = document.getElementById('peer-list');
  box.innerHTML = peers.map(p => {
    const me = p.peer === MY_PEER_ID ? '（我）' : '';
    const crown = p.peer === hostPeerId ? '👑 ' : '🪷 ';
    const st = p.speaking ? ' 🔊' : (p.meditating ? ' 🧘' : '');
    const safeName = String(p.name || '行者').replace(/</g,'&lt;');
    return '<div class="peer-item" onclick="mentionPeer(' + JSON.stringify(p.name || '同修') + ')"><span>' + crown + safeName + me + st + '</span><span style="color:#9ef0c0;font-size:10.5px;">席位 #' + ((p.seat || 0) + 1) + '</span></div>';
  }).join('');
  if (engine && typeof engine.upsertRemotePeer === 'function') {
    const currentRemotes = new Set();
    peers.filter(p => p.peer !== MY_PEER_ID).forEach((p, i) => {
      currentRemotes.add(p.peer);
      renderedRemoteIds.add(p.peer);
      engine.upsertRemotePeer(p.peer, {
        avatar: p.avatar || { display_name: p.name || '同修行者', robe: 'qing_shan' },
        pose: seatPoseForIndex(typeof p.seat === 'number' ? p.seat : (i + 1)),
        speaking: Boolean(p.speaking),
      });
    });
    for (const oldId of [...renderedRemoteIds]) {
      if (!currentRemotes.has(oldId)) {
        engine.removeRemotePeer?.(oldId);
        renderedRemoteIds.delete(oldId);
      }
    }
  }
}

function mentionPeer(name) {
  const inp = document.getElementById('chat-input');
  inp.value = '@' + name + ' ' + inp.value;
  inp.focus();
}

function updateRelayBadge() {
  const b = document.getElementById('relay-mode-badge');
  const openCount = [...peerConns.values()].filter(x => x.dc && x.dc.readyState === 'open').length;
  if (isHost) {
    b.textContent = openCount > 0 ? ('⚡ 房主 P2P 中继（' + openCount + ' 直连）') : '👑 房主主机就绪';
  } else if (openCount > 0) {
    b.textContent = '⚡ P2P 房主中继直连';
  } else {
    b.textContent = '🌐 云端信令同步中';
  }
}

function sendSignal(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function checkpointHostState() {
  if (!isHost) return;
  sendSignal({
    type: 'state_checkpoint',
    spaceId: currentSpaceId,
    lighting: currentLighting,
    incense_count: incenseCount,
    chant_count: chantCount,
    timer: meditationRunning ? { minutes: selectedMinutes, endsAt: timerEndsAt, by: myName } : null,
  });
}

function handleRoomEvent(msg, fromRemotePeer) {
  if (!msg || !msg.type) return;
  if (msg.msgId && markSeen(msg.msgId)) return;
  // Room Host fans out Guest P2P events directly to all OTHER Guests (Zero Cloudflare DO traffic!)
  if (isHost && fromRemotePeer) {
    const raw = JSON.stringify(msg);
    for (const [pid, conn] of peerConns.entries()) {
      if (pid !== fromRemotePeer && conn.dc && conn.dc.readyState === 'open') {
        try { conn.dc.send(raw); } catch (_) {}
      }
    }
  }
  const actor = msg.name || '同修';
  const t = msg.type === 'emote' ? (msg.emote || 'bow') : msg.type;
  if (t === 'space_change') {
    if (msg.spaceId || msg.lighting) applySpaceAndLighting(msg.spaceId, msg.lighting, true);
  } else if (t === 'chat') {
    appendChat(actor, msg.text || '');
  } else if (t === 'incense') {
    incenseCount = Math.max(incenseCount + 1, Number(msg.incense_count || 0));
    document.getElementById('incense-num').textContent = incenseCount;
    engine?.triggerIncense?.();
    playZenBell();
    showToast('🕯️ ' + actor + ' 敬上清香一炷');
    checkpointHostState();
  } else if (t === 'chant') {
    chantCount = Math.max(chantCount + Number(msg.delta || 1), Number(msg.chant_count || 0));
    document.getElementById('chant-num').textContent = chantCount;
    playMokugyo();
    showToast('📿 ' + actor + ' 敲击木鱼共念');
    checkpointHostState();
  } else if (t === 'bell' || t === 'tea' || t === 'lantern' || t === 'bow' || t === 'sit' || t === 'meditate') {
    if (t === 'bell') playZenBell();
    engine?.triggerEmote?.(t, msg.from || msg.peer);
    const map = { bell: '击引磬清心', tea: '奉清茶一盏', lantern: '放荷花心灯', bow: '合十礼敬', sit: '安住入定', meditate: '安住入定' };
    showToast('🪷 ' + actor + ' ' + (map[t] || '修习'));
  } else if (t === 'timer_start' || (t === 'meditation' && msg.action === 'start')) {
    const mins = Number(msg.minutes || 20);
    const remSec = msg.remainingSec || (mins * 60);
    startLocalCountdown(remSec, mins);
    playZenBell();
    showToast('🔔 ' + actor + ' 发起全房同步静坐 ' + mins + ' 分钟');
    checkpointHostState();
  } else if (t === 'timer_stop' || (t === 'meditation' && msg.action === 'stop')) {
    stopLocalCountdown();
    playZenBell();
    showToast('🔔 ' + actor + ' 结束了同步静坐');
    checkpointHostState();
  } else if (t === 'state_sync' && !isHost) {
    if (msg.spaceId || msg.lighting) applySpaceAndLighting(msg.spaceId, msg.lighting, false);
    incenseCount = Math.max(incenseCount, Number(msg.incense_count || 0));
    chantCount = Math.max(chantCount, Number(msg.chant_count || 0));
    document.getElementById('incense-num').textContent = incenseCount;
    document.getElementById('chant-num').textContent = chantCount;
    if (msg.timer && msg.timer.remainingSec > 0 && !meditationRunning) {
      startLocalCountdown(msg.timer.remainingSec, msg.timer.minutes || 20);
    }
  }
}

function broadcastEvent(evt) {
  const msgId = newMsgId();
  markSeen(msgId);
  const payload = { ...evt, msgId, peer: MY_PEER_ID, from: MY_PEER_ID, name: myName, ts: Date.now() };
  let sentP2P = false;
  for (const conn of peerConns.values()) {
    if (conn.dc && conn.dc.readyState === 'open') {
      try { conn.dc.send(JSON.stringify(payload)); sentP2P = true; } catch (_) {}
    }
  }
  if (!sentP2P && peers.length > 1) {
    sendSignal({ ...payload, viaFallback: true });
  }
}

function getHostAudioTrack() {
  if (isHost) {
    const ctx = ensureAudioCtx();
    if (!mcuDest) mcuDest = ctx.createMediaStreamDestination();
    return mcuDest.stream.getAudioTracks()[0] || null;
  }
  return localStream ? localStream.getAudioTracks()[0] : null;
}

function createPeerConnection(remoteId, initiator) {
  if (peerConns.has(remoteId)) {
    try { peerConns.get(remoteId).pc.close(); } catch (_) {}
    peerConns.delete(remoteId);
  }
  const pc = new RTCPeerConnection(RTC_CFG);
  const entry = { pc, dc: null, pendingIce: [] };
  peerConns.set(remoteId, entry);

  const track = getHostAudioTrack();
  if (track) pc.addTrack(track, isHost ? mcuDest.stream : localStream);

  pc.onicecandidate = (e) => {
    if (e.candidate) sendSignal({ type: 'rtc_ice', to: remoteId, candidate: e.candidate });
  };

  pc.ontrack = (e) => {
    const stream = e.streams[0];
    // If I am Host, route incoming Guest audio into Host WebAudio MCU mixer so ALL 10 Guests hear each other!
    if (isHost && stream) {
      try {
        const ctx = ensureAudioCtx();
        if (!mcuDest) mcuDest = ctx.createMediaStreamDestination();
        ctx.createMediaStreamSource(stream).connect(mcuDest);
      } catch (_) {}
    }
    const wrap = document.getElementById('remote-audios');
    let audio = document.getElementById('aud-' + remoteId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.id = 'aud-' + remoteId;
      audio.autoplay = true;
      wrap.appendChild(audio);
    }
    audio.srcObject = stream;
  };

  const wireDC = (dc) => {
    entry.dc = dc;
    dc.onopen = () => {
      updateRelayBadge();
      if (isHost) {
        try {
          dc.send(JSON.stringify({
            type: 'state_sync',
            incense_count: incenseCount,
            chant_count: chantCount,
            timer: meditationRunning ? { minutes: selectedMinutes, remainingSec: Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)) } : null,
          }));
        } catch (_) {}
      }
    };
    dc.onclose = () => updateRelayBadge();
    dc.onmessage = (e) => {
      try { handleRoomEvent(JSON.parse(e.data), remoteId); } catch (_) {}
    };
  };

  if (initiator) {
    wireDC(pc.createDataChannel('zen-room-dc', { ordered: true }));
    pc.createOffer().then(offer => pc.setLocalDescription(offer)).then(() => {
      sendSignal({ type: 'rtc_offer', to: remoteId, sdp: pc.localDescription });
    }).catch(() => {});
  } else {
    pc.ondatachannel = (e) => wireDC(e.channel);
  }
  return entry;
}

function connectRelay() {
  clearInterval(heartbeatTimer);
  const qs = 'room=' + encodeURIComponent(ROOM_CODE) + '&peer=' + encodeURIComponent(MY_PEER_ID) + '&name=' + encodeURIComponent(myName) + '&space=' + encodeURIComponent(currentSpaceId) + '&lighting=' + encodeURIComponent(currentLighting);
  ws = new WebSocket(RELAY_WS + '/ws/zen-room?' + qs);
  ws.onopen = () => {
    sendSignal({ type: 'hello', name: myName, meditating: meditationRunning, speaking: voiceOn && !voiceMutedByMeditation, avatar: { display_name: myName } });
    heartbeatTimer = setInterval(() => sendSignal({ type: 'ping' }), 25000);
  };
  ws.onmessage = async (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      if (msg.type === 'pong') return;
      if (msg.type === 'snapshot') {
        hostPeerId = msg.hostPeer;
        isHost = !!msg.isHost;
        peers = msg.peers || [];
        if (typeof msg.seat === 'number' && msg.seat < 10) engine?.sitOnSeat?.(msg.seat);
        if (msg.spaceId || msg.lighting) applySpaceAndLighting(msg.spaceId, msg.lighting, false);
        incenseCount = Math.max(incenseCount, Number(msg.incense_count || 0));
        chantCount = Math.max(chantCount, Number(msg.chant_count || 0));
        document.getElementById('incense-num').textContent = incenseCount;
        document.getElementById('chant-num').textContent = chantCount;
        if (msg.timer && msg.timer.remainingSec > 0) {
          startLocalCountdown(msg.timer.remainingSec, msg.timer.minutes || 20);
        }
        if (Array.isArray(msg.recent_chats)) {
          msg.recent_chats.forEach(c => appendChat(c.name, c.text));
        }
        scheduleRosterRender();
        syncHostControlLocks();
        updateRelayBadge();
        if (!isHost && hostPeerId && hostPeerId !== MY_PEER_ID) {
          createPeerConnection(hostPeerId, true);
        }
      } else if (msg.type === 'space_change') {
        if (msg.spaceId || msg.lighting) applySpaceAndLighting(msg.spaceId, msg.lighting, true);
      } else if (msg.type === 'timer_start' || msg.type === 'timer_stop' || msg.type === 'meditation') {
        handleRoomEvent(msg, null);
      } else if (msg.type === 'peer_join' || msg.type === 'peer_leave' || msg.type === 'roster') {
        const prevHost = hostPeerId;
        hostPeerId = msg.hostPeer || hostPeerId;
        isHost = (hostPeerId === MY_PEER_ID);
        peers = msg.peers || peers;
        scheduleRosterRender();
        syncHostControlLocks();
        if (msg.type === 'peer_join' && msg.peer !== MY_PEER_ID) {
          showToast('🪷 ' + (msg.name || '同修') + ' 入席共修');
        }
        if (msg.type === 'peer_leave' && peerConns.has(msg.peer)) {
          try { peerConns.get(msg.peer).pc.close(); } catch (_) {}
          peerConns.delete(msg.peer);
          if (msg.hostChanged) showToast(isHost ? '👑 本机已自动接任房主中继主机' : '🔄 房主已无缝切换');
        }
        if (!isHost && hostPeerId && hostPeerId !== prevHost && hostPeerId !== MY_PEER_ID) {
          createPeerConnection(hostPeerId, true);
        }
        updateRelayBadge();
      } else if (msg.type === 'rtc_offer' && msg.from) {
        const entry = createPeerConnection(msg.from, false);
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of entry.pendingIce.splice(0)) await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        const ans = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(ans);
        sendSignal({ type: 'rtc_answer', to: msg.from, sdp: entry.pc.localDescription });
      } else if (msg.type === 'rtc_answer' && msg.from) {
        const entry = peerConns.get(msg.from);
        if (entry) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          for (const c of entry.pendingIce.splice(0)) await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
      } else if (msg.type === 'rtc_ice' && msg.from && msg.candidate) {
        const entry = peerConns.get(msg.from);
        if (entry) {
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else {
            entry.pendingIce.push(msg.candidate);
          }
        }
      } else if (msg.viaFallback) {
        handleRoomEvent(msg, null);
      }
    } catch (_) {}
  };
  ws.onclose = () => {
    clearInterval(heartbeatTimer);
    document.getElementById('relay-mode-badge').textContent = '🔄 断线重连中…';
    setTimeout(connectRelay, 2500);
  };
}

function pickMinutes(m, btn) {
  if (!isHost) { showToast('🔒 仅房主可设置共修时长'); return; }
  selectedMinutes = m;
  document.querySelectorAll('.seg').forEach(b => { if (b.textContent.endsWith('分')) b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  if (!meditationRunning) document.getElementById('timer-badge').textContent = String(m).padStart(2, '0') + ':00';
}

function applyMicMuteState() {
  if (!localStream) return;
  const muted = meditationRunning && voiceMutedByMeditation;
  localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
  sendSignal({ type: 'presence', speaking: voiceOn && !muted, meditating: meditationRunning });
}

function startLocalCountdown(remainingSec, minutes) {
  clearInterval(timerInterval);
  meditationRunning = true;
  selectedMinutes = minutes || selectedMinutes;
  timerEndsAt = Date.now() + remainingSec * 1000;
  const btn = document.getElementById('start-sit-btn');
  btn.textContent = '⏹ 结束同步静坐 · 出定';
  btn.classList.remove('primary'); btn.classList.add('danger');
  if (document.getElementById('auto-mute-chk')?.checked) {
    voiceMutedByMeditation = true;
    applyMicMuteState();
  }
  sendSignal({ type: 'presence', meditating: true, speaking: voiceOn && !voiceMutedByMeditation });
  const badge = document.getElementById('timer-badge');
  const tick = () => {
    const left = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    badge.textContent = '🧘 ' + mm + ':' + ss;
    if (left <= 0) {
      stopLocalCountdown();
      playZenBell();
      showToast('🔔 同步静坐圆满出定');
    }
  };
  tick();
  timerInterval = setInterval(tick, 1000);
}

function stopLocalCountdown() {
  clearInterval(timerInterval);
  meditationRunning = false;
  voiceMutedByMeditation = false;
  applyMicMuteState();
  const btn = document.getElementById('start-sit-btn');
  btn.textContent = '🔔 全房同步静坐 · 入定';
  btn.classList.remove('danger'); btn.classList.add('primary');
  document.getElementById('timer-badge').textContent = String(selectedMinutes).padStart(2, '0') + ':00';
  sendSignal({ type: 'presence', meditating: false, speaking: voiceOn });
}

function toggleSyncedMeditation() {
  if (!isHost) { showToast('🔒 共修计时由房主统一控制，请跟随房主入定'); return; }
  if (!meditationRunning) {
    startLocalCountdown(selectedMinutes * 60, selectedMinutes);
    playZenBell();
    engine?.triggerEmote?.('sit');
    sendSignal({ type: 'timer_start', minutes: selectedMinutes, remainingSec: selectedMinutes * 60 });
    broadcastEvent({ type: 'timer_start', minutes: selectedMinutes, remainingSec: selectedMinutes * 60 });
    checkpointHostState();
    showToast('🔔 已向全堂发起 ' + selectedMinutes + ' 分钟同步静坐');
  } else {
    stopLocalCountdown();
    playZenBell();
    sendSignal({ type: 'timer_stop' });
    broadcastEvent({ type: 'timer_stop' });
    checkpointHostState();
    showToast('🔔 已同步全房出定');
  }
}

// Spacebar Push-To-Talk during meditation!
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && meditationRunning && voiceOn && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    if (voiceMutedByMeditation) { voiceMutedByMeditation = false; applyMicMuteState(); showToast('🎙️ 正在轻声发言…'); }
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && meditationRunning && voiceOn && document.activeElement?.tagName !== 'INPUT') {
    if (document.getElementById('auto-mute-chk')?.checked) { voiceMutedByMeditation = true; applyMicMuteState(); }
  }
});

function doRitual(kind) {
  const evt = { type: kind };
  if (kind === 'incense') { incenseCount++; document.getElementById('incense-num').textContent = incenseCount; evt.incense_count = incenseCount; playZenBell(); engine?.triggerIncense?.(); }
  else if (kind === 'chant') { chantCount++; document.getElementById('chant-num').textContent = chantCount; evt.chant_count = chantCount; evt.delta = 1; playMokugyo(); }
  else if (kind === 'bell') { playZenBell(); engine?.triggerEmote?.('bell'); }
  else { engine?.triggerEmote?.(kind); }
  broadcastEvent(evt);
  checkpointHostState();
  showToast('✨ 已同步法仪至全堂同修');
}

function quickSay(txt) {
  appendChat(myName, txt);
  broadcastEvent({ type: 'chat', text: txt });
}

function sendChat(e) {
  e.preventDefault();
  const inp = document.getElementById('chat-input');
  const txt = inp.value.trim();
  if (!txt) return;
  inp.value = '';
  quickSay(txt);
}

async function toggleVoice() {
  const btn = document.getElementById('voice-btn');
  if (!voiceOn) {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      voiceOn = true;
      btn.textContent = '🔊 语音连麦中（点静音）';
      btn.classList.add('primary');
      if (isHost) {
        const ctx = ensureAudioCtx();
        if (!mcuDest) mcuDest = ctx.createMediaStreamDestination();
        ctx.createMediaStreamSource(localStream).connect(mcuDest);
      }
      applyMicMuteState();
      const sendTrack = getHostAudioTrack();
      for (const [remoteId, entry] of peerConns.entries()) {
        if (sendTrack) entry.pc.addTrack(sendTrack, isHost ? mcuDest.stream : localStream);
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        sendSignal({ type: 'rtc_offer', to: remoteId, sdp: entry.pc.localDescription });
      }
      showToast('🎙️ 纯语音 WebRTC 连麦已开启（支持 10 人混音）');
    } catch (e) {
      showToast('⚠️ 无法访问麦克风，请检查浏览器权限');
    }
  } else {
    voiceOn = false;
    btn.textContent = '🎙️ 纯语音连麦';
    btn.classList.remove('primary');
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    sendSignal({ type: 'presence', speaking: false, meditating: meditationRunning });
    showToast('🔇 已关闭麦克风');
  }
}

function updateNick() {
  myName = document.getElementById('nick-input').value.trim() || myName;
  localStorage.setItem('dg_web_nick', myName);
  sendSignal({ type: 'hello', name: myName, avatar: { display_name: myName } });
}

function copyInvite() {
  const txt = '诚邀同修进入达摩之门 3D 千人共修道场 · 房间：' + ROOM_CODE + ' · ' + location.href;
  navigator.clipboard?.writeText(txt).then(() => showToast('✅ 已复制邀请链接，发给好友即可同堂共修！')).catch(() => showToast(location.href));
}

init3D();
connectRelay();
</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
