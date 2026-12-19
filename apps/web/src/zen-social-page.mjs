/**
 * DharmaGate Unified 3D Temple Sanctuary & Host-Relayed WebRTC Co-Practice (/social, /zh/social)
 * Uses the EXACT SAME Three.js 1,016-seat temple engine (zen3d.bundle.js) + 81-site paradigm mapping (sites_geo_81.js)
 * as the Desktop App, connected via Single Global DO signaling + Host-Relayed WebRTC DataChannel & Pure-Voice Audio!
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
:root{--bg:#06110d;--panel:rgba(10,23,18,0.82);--gold:#e8c783;--jade:#9ef0c0;--ink:#f2ede2;--muted:#9fb2a7;--line:rgba(223,189,126,0.28)}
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
button{appearance:none;border:1px solid var(--line);background:rgba(15,31,24,0.82);color:var(--ink);border-radius:999px;padding:6px 12px;font-size:12.5px;cursor:pointer;transition:.16s}
button:hover{border-color:var(--gold);transform:translateY(-1px)}
button.primary{background:linear-gradient(135deg,#25684d,#1a4b37);border-color:rgba(158,240,192,0.5);color:#f3faf5;font-weight:600}
button.gold{background:linear-gradient(135deg,#c99f54,#9b7232);border-color:#f3d89c;color:#141008;font-weight:700}
.left-panel{position:fixed;top:68px;left:14px;bottom:76px;width:308px;max-width:calc(100vw - 28px);background:var(--panel);backdrop-filter:blur(18px);border:1px solid var(--line);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;z-index:18;box-shadow:0 24px 60px rgba(0,0,0,0.55);overflow-y:auto}
.left-panel.collapsed{display:none}
.sec-card{background:rgba(255,255,255,0.035);border:1px solid rgba(223,189,126,0.16);border-radius:13px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.peer-list{display:flex;flex-direction:column;gap:5px;max-height:110px;overflow-y:auto}
.peer-item{display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-radius:9px;background:rgba(255,255,255,0.04);font-size:12px}
.chat-log{flex:1;min-height:110px;max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;font-size:12px;padding-right:4px}
.chat-msg{padding:6px 9px;border-radius:10px;background:rgba(255,255,255,0.045);border:1px solid rgba(223,189,126,0.12);line-height:1.45}
.chat-msg strong{color:var(--gold)}
.chat-form{display:flex;gap:6px}
.chat-form input{flex:1;min-width:0;background:rgba(0,0,0,0.34);border:1px solid var(--line);border-radius:999px;padding:7px 12px;color:var(--ink);font-size:12.5px;outline:none}
.chat-form input:focus{border-color:var(--jade)}
.dock{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;padding:8px 14px;border-radius:999px;background:var(--panel);backdrop-filter:blur(16px);border:1px solid var(--line);box-shadow:0 16px 40px rgba(0,0,0,0.55);z-index:20;max-width:calc(100vw - 24px);overflow-x:auto}
.toast{position:fixed;top:68px;left:50%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;background:rgba(16,42,31,0.94);border:1px solid var(--jade);color:#e9faf0;font-size:12.5px;z-index:40;opacity:0;pointer-events:none;transition:.25s}
.toast.show{opacity:1}
@media(max-width:720px){.left-panel{width:calc(100vw - 28px);bottom:76px;max-height:48vh;top:auto}}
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
    <a href="/downloads/DharmaGate-v1.5.1-macOS-arm64.zip" download style="text-decoration:none;"><button type="button" class="gold">⬇ Mac 客户端</button></a>
  </div>
</div>

<aside class="left-panel" id="left-panel">
  <div class="sec-card">
    <div class="row" style="justify-content:space-between;">
      <strong style="color:var(--gold);font-size:13px;">房间 ${esc(room)}</strong>
      <span id="role-pill" class="badge" style="font-size:11px;">同步中</span>
    </div>
    <div class="row" style="font-size:12px;color:var(--muted);justify-content:space-between;">
      <span>🕯️ 共上 <strong id="incense-num" style="color:#f5dba1;">0</strong> 炷香</span>
      <span>📿 共念 <strong id="chant-num" style="color:#9ef0c0;">0</strong> 声</span>
    </div>
    <button type="button" class="primary" id="start-sit-btn" onclick="startSyncedMeditation()">🔔 全房同步静坐 · 入定（20分）</button>
    <div class="grid-2">
      <button type="button" id="voice-btn" onclick="toggleVoice()">🎙️ 纯语音连麦</button>
      <button type="button" onclick="doRitual('incense')">🕯️ 敬香发愿</button>
      <button type="button" onclick="doRitual('chant')">📿 同步木鱼念佛</button>
      <button type="button" onclick="doRitual('bell')">🔔 击引磬</button>
    </div>
  </div>

  <div class="sec-card">
    <div class="row" style="justify-content:space-between;">
      <strong style="font-size:12px;color:#9ef0c0;">🪷 同堂共修莲友（实时 3D 同席）</strong>
      <input id="nick-input" value="" placeholder="法名/昵称" style="width:92px;background:rgba(0,0,0,0.3);border:1px solid var(--line);border-radius:8px;padding:3px 7px;color:var(--ink);font-size:11.5px;" onchange="updateNick()">
    </div>
    <div class="peer-list" id="peer-list"></div>
  </div>

  <div class="sec-card" style="flex:1;">
    <strong style="font-size:12px;color:var(--gold);">💬 轻声共语（WebRTC 房主 P2P 中继）</strong>
    <div class="chat-log" id="chat-log">
      <div class="chat-msg"><strong>道场知客</strong>：已加载与客户端完全一致的 1,016 席千人 3D 寺庙实景。所有聊天、上香、同步打坐与语音均优先经房主电脑 WebRTC 直连中继。</div>
    </div>
    <form class="chat-form" onsubmit="sendChat(event)">
      <input id="chat-input" placeholder="轻声问候同修（如：阿弥陀佛）…" maxlength="200">
      <button type="submit" class="primary" style="padding:6px 12px;">发送</button>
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

<script src="${RELAY_ORIGIN}/assets/sites_geo_81.js"></script>
<script src="${RELAY_ORIGIN}/assets/zen3d.bundle.js"></script>
<script>
const ROOM_CODE = ${JSON.stringify(room)};
const SITE_CODE = ${JSON.stringify(siteCode)};
const REQ_SPACE = ${JSON.stringify(requestedSpace)};
const RELAY_WS = ${JSON.stringify(RELAY_WS)};
const MY_PEER_ID = 'web_' + Math.random().toString(36).slice(2, 9);
let myName = localStorage.getItem('dg_web_nick') || ('清风居士-' + MY_PEER_ID.slice(-3).toUpperCase());
document.getElementById('nick-input').value = myName;

let engine = null;
let ws = null;
let hostPeerId = null;
let isHost = false;
let peers = [];
let incenseCount = 0;
let chantCount = 0;
let timerInterval = null;
let localStream = null;
let voiceOn = false;

// Host-Relayed WebRTC Star Topology:
// - If I am Host: peerConns holds connections to every Guest; I receive events on their DataChannel and fan out to all other Guests!
// - If I am Guest: peerConns holds 1 direct WebRTC connection to the Room Host!
const peerConns = new Map(); // remotePeerId -> { pc, dc, pendingIce: [] }
const RTC_CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function appendChat(author, text) {
  const log = document.getElementById('chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = '<strong>' + String(author).replace(/</g,'&lt;') + '</strong>：' + String(text).replace(/</g,'&lt;');
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

function init3D() {
  const geo = (window.DG_SITES_GEO_81 || {})[SITE_CODE] || { spaceId: 'zhulin', spaceName: '曹溪竹林祖庭堂', lighting: 'dawn' };
  const spaceId = REQ_SPACE || geo.spaceId || 'zhulin';
  const lighting = geo.lighting || 'dawn';
  document.getElementById('site-title').textContent = SITE_CODE + ' · ' + (geo.spaceName || ROOM_CODE);
  const canvas = document.getElementById('zen-canvas');
  if (typeof window.createZen3DEngine === 'function') {
    engine = window.createZen3DEngine(canvas, {});
    engine.setSpace(spaceId);
    engine.setLighting(lighting);
    engine.setViewMode('aerial');
    setTimeout(() => engine?.setViewMode?.('courtyard'), 350);
  }
}

function setCamera(mode) { engine?.setViewMode?.(mode); }
function togglePanel() { document.getElementById('left-panel').classList.toggle('collapsed'); }

const renderedRemoteIds = new Set();
function seatPoseForIndex(idx) {
  const angle = ((idx % 10) / 10) * Math.PI * 2 + 0.35;
  const r = 1.95;
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, yaw: Math.atan2(-Math.cos(angle) * r, -Math.sin(angle) * r) };
}

function renderRoster() {
  document.getElementById('peer-count-badge').textContent = '🟢 ' + Math.max(1, peers.length) + '/1000 在席';
  document.getElementById('role-pill').textContent = isHost ? '👑 本机为房主中继' : '🪷 已连入房主中继';
  const box = document.getElementById('peer-list');
  box.innerHTML = peers.map(p => {
    const me = p.peer === MY_PEER_ID ? '（我）' : '';
    const crown = p.peer === hostPeerId ? '👑 ' : '🪷 ';
    return '<div class="peer-item"><span>' + crown + String(p.name || '行者').replace(/</g,'&lt;') + me + '</span><span style="color:#9ef0c0;font-size:11px;">席位 #' + ((p.seat || 0) + 1) + '</span></div>';
  }).join('');
  // Sync real remote 3D avatars into the Three.js scene via upsertRemotePeer / removeRemotePeer!
  if (engine && typeof engine.upsertRemotePeer === 'function') {
    const currentRemotes = new Set();
    peers.filter(p => p.peer !== MY_PEER_ID).forEach((p, i) => {
      currentRemotes.add(p.peer);
      renderedRemoteIds.add(p.peer);
      engine.upsertRemotePeer(p.peer, {
        avatar: p.avatar || { display_name: p.name || '同修行者', robe: 'qing_shan' },
        pose: (p.pose && typeof p.pose === 'object') ? p.pose : seatPoseForIndex(typeof p.seat === 'number' ? p.seat : (i + 1)),
        speaking: false,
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

function updateRelayBadge() {
  const b = document.getElementById('relay-mode-badge');
  const openCount = [...peerConns.values()].filter(x => x.dc && x.dc.readyState === 'open').length;
  if (isHost) {
    b.textContent = openCount > 0 ? ('⚡ 房主 P2P 中继中（' + openCount + ' 直连）') : '👑 房主主机就绪（等待同修）';
  } else if (openCount > 0) {
    b.textContent = '⚡ P2P 房主中继已直连（零云端流量）';
  } else {
    b.textContent = '🔄 正在与房主建立 WebRTC 直连…';
  }
}

function sendSignal(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function handleRoomEvent(msg, fromRemotePeer) {
  if (!msg || !msg.type) return;
  // If I am Host and received event from a Guest over WebRTC DC, fan it out to all OTHER Guests directly from my computer!
  if (isHost && fromRemotePeer) {
    for (const [pid, conn] of peerConns.entries()) {
      if (pid !== fromRemotePeer && conn.dc && conn.dc.readyState === 'open') {
        try { conn.dc.send(JSON.stringify(msg)); } catch (_) {}
      }
    }
  }
  const actor = msg.name || '同修';
  if (msg.type === 'chat') {
    appendChat(actor, msg.text || '');
  } else if (msg.type === 'incense') {
    incenseCount = Math.max(incenseCount + 1, Number(msg.incense_count || 0));
    document.getElementById('incense-num').textContent = incenseCount;
    engine?.triggerRitual?.('incense');
    showToast('🕯️ ' + actor + ' 敬上清香一炷');
  } else if (msg.type === 'chant') {
    chantCount = Math.max(chantCount + 1, Number(msg.chant_count || 0));
    document.getElementById('chant-num').textContent = chantCount;
    engine?.triggerRitual?.('chant');
    showToast('📿 ' + actor + ' 敲击木鱼共念');
  } else if (msg.type === 'bell' || msg.type === 'tea' || msg.type === 'lantern' || msg.type === 'bow' || msg.type === 'sit') {
    engine?.triggerRitual?.(msg.type);
    const map = { bell: '击引磬清心', tea: '奉清茶一盏', lantern: '放荷花心灯', bow: '合十礼敬', sit: '安住入定' };
    showToast('🪷 ' + actor + ' ' + (map[msg.type] || '修习'));
  } else if (msg.type === 'timer_start') {
    startLocalCountdown(Number(msg.minutes || 20));
    showToast('🔔 ' + actor + ' 发起全房同步静坐 ' + (msg.minutes || 20) + ' 分钟');
  } else if (msg.type === 'state_sync' && !isHost) {
    incenseCount = Number(msg.incense_count || incenseCount);
    chantCount = Number(msg.chant_count || chantCount);
    document.getElementById('incense-num').textContent = incenseCount;
    document.getElementById('chant-num').textContent = chantCount;
  }
}

function broadcastEvent(evt) {
  const payload = { ...evt, peer: MY_PEER_ID, name: myName, ts: Date.now() };
  let sentP2P = false;
  for (const conn of peerConns.values()) {
    if (conn.dc && conn.dc.readyState === 'open') {
      try { conn.dc.send(JSON.stringify(payload)); sentP2P = true; } catch (_) {}
    }
  }
  // Only fall back to signaling hub if we have peers in room and NO P2P DataChannel is open yet
  if (!sentP2P && peers.length > 1) {
    sendSignal({ ...payload, viaFallback: true });
  }
}

function createPeerConnection(remoteId, initiator) {
  if (peerConns.has(remoteId)) {
    try { peerConns.get(remoteId).pc.close(); } catch (_) {}
    peerConns.delete(remoteId);
  }
  const pc = new RTCPeerConnection(RTC_CFG);
  const entry = { pc, dc: null, pendingIce: [] };
  peerConns.set(remoteId, entry);

  if (localStream) {
    for (const track of localStream.getTracks()) pc.addTrack(track, localStream);
  }

  pc.onicecandidate = (e) => {
    if (e.candidate) sendSignal({ type: 'rtc_ice', to: remoteId, candidate: e.candidate });
  };

  pc.ontrack = (e) => {
    const wrap = document.getElementById('remote-audios');
    let audio = document.getElementById('aud-' + remoteId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.id = 'aud-' + remoteId;
      audio.autoplay = true;
      wrap.appendChild(audio);
    }
    audio.srcObject = e.streams[0];
  };

  const wireDC = (dc) => {
    entry.dc = dc;
    dc.onopen = () => {
      updateRelayBadge();
      if (isHost) {
        try { dc.send(JSON.stringify({ type: 'state_sync', incense_count: incenseCount, chant_count: chantCount })); } catch (_) {}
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
  const qs = 'room=' + encodeURIComponent(ROOM_CODE) + '&peer=' + encodeURIComponent(MY_PEER_ID) + '&name=' + encodeURIComponent(myName);
  ws = new WebSocket(RELAY_WS + '/ws/zen-room?' + qs);
  ws.onopen = () => {
    sendSignal({ type: 'hello', name: myName, avatar: { display_name: myName } });
  };
  ws.onmessage = async (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      if (msg.type === 'snapshot') {
        hostPeerId = msg.hostPeer;
        isHost = !!msg.isHost;
        peers = msg.peers || [];
        renderRoster();
        updateRelayBadge();
        // If I am a Guest and there is a Host, immediately open a direct WebRTC DataChannel to the Host!
        if (!isHost && hostPeerId && hostPeerId !== MY_PEER_ID) {
          createPeerConnection(hostPeerId, true);
        }
      } else if (msg.type === 'peer_join' || msg.type === 'peer_leave' || msg.type === 'roster') {
        const prevHost = hostPeerId;
        hostPeerId = msg.hostPeer || hostPeerId;
        isHost = (hostPeerId === MY_PEER_ID);
        peers = msg.peers || peers;
        renderRoster();
        if (msg.type === 'peer_join' && msg.peer !== MY_PEER_ID) {
          showToast('🪷 ' + (msg.name || '同修') + ' 进入道场共修');
        }
        if (msg.type === 'peer_leave' && peerConns.has(msg.peer)) {
          try { peerConns.get(msg.peer).pc.close(); } catch (_) {}
          peerConns.delete(msg.peer);
        }
        // If Host changed and I am Guest, connect to new Host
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
    document.getElementById('relay-mode-badge').textContent = '🔄 断线重连中…';
    setTimeout(connectRelay, 2500);
  };
}

function doRitual(kind) {
  const evt = { type: kind };
  if (kind === 'incense') { incenseCount++; document.getElementById('incense-num').textContent = incenseCount; evt.incense_count = incenseCount; }
  if (kind === 'chant') { chantCount++; document.getElementById('chant-num').textContent = chantCount; evt.chant_count = chantCount; }
  engine?.triggerRitual?.(kind);
  broadcastEvent(evt);
  showToast('✨ 已同步法仪至全堂同修');
}

function sendChat(e) {
  e.preventDefault();
  const inp = document.getElementById('chat-input');
  const txt = inp.value.trim();
  if (!txt) return;
  inp.value = '';
  appendChat(myName, txt);
  broadcastEvent({ type: 'chat', text: txt });
}

function startLocalCountdown(minutes) {
  clearInterval(timerInterval);
  let sec = Math.max(60, minutes * 60);
  const badge = document.getElementById('timer-badge');
  const tick = () => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    badge.textContent = m + ':' + s;
    if (sec <= 0) { clearInterval(timerInterval); showToast('🔔 同步静坐圆满出定'); }
    sec--;
  };
  tick();
  timerInterval = setInterval(tick, 1000);
}

function startSyncedMeditation() {
  startLocalCountdown(20);
  engine?.triggerRitual?.('sit');
  broadcastEvent({ type: 'timer_start', minutes: 20 });
  showToast('🔔 已发起全房 20 分钟同步静坐');
}

async function toggleVoice() {
  const btn = document.getElementById('voice-btn');
  if (!voiceOn) {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      voiceOn = true;
      btn.textContent = '🔊 语音连麦中（点静音）';
      btn.classList.add('primary');
      // Renegotiate with active peer connections to add pure-voice audio track
      for (const [remoteId, entry] of peerConns.entries()) {
        for (const t of localStream.getTracks()) entry.pc.addTrack(t, localStream);
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        sendSignal({ type: 'rtc_offer', to: remoteId, sdp: entry.pc.localDescription });
      }
      showToast('🎙️ 纯语音 WebRTC 连麦已开启');
    } catch (e) {
      showToast('⚠️ 无法访问麦克风，请检查浏览器权限');
    }
  } else {
    voiceOn = false;
    btn.textContent = '🎙️ 纯语音连麦';
    btn.classList.remove('primary');
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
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
