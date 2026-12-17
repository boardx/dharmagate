const safeHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function isZenSocialPath(pathname) {
  return /^\/(?:(?:zh|en)\/)?(?:social|zen-social)\/?$/.test(String(pathname || ''));
}

export function renderZenSocialPage(request) {
  const url = new URL(request.url);
  const room = (url.searchParams.get('room') || url.searchParams.get('invite') || 'DG-SOUL-CHAN').trim().slice(0, 32);
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>达摩之门 · 莲华灵犀 3D 佛学社交派对</title>
<style>
  :root { --bg:#16241f; --card:rgba(24,39,34,0.88); --ink:#f6f1e6; --muted:#b8c7be; --gold:#dfbd7e; --accent:#2e6b50; --border:rgba(223,189,126,0.28); }
  * { box-sizing:border-box; }
  body { margin:0; font-family:"PingFang SC","Noto Sans SC",system-ui,sans-serif; background:radial-gradient(circle at 50% 15%, #233c33, #0f1a16 75%); color:var(--ink); min-height:100vh; }
  header { display:flex; align-items:center; justify-content:space-between; padding:12px 20px; border-bottom:1px solid var(--border); background:rgba(15,26,22,0.85); backdrop-filter:blur(10px); position:sticky; top:0; z-index:10; }
  .brand { display:flex; align-items:center; gap:10px; font-weight:700; color:var(--gold); text-decoration:none; }
  main { max-width:1120px; margin:0 auto; padding:18px; display:grid; grid-template-columns:1.35fr 1fr; gap:16px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:16px; box-shadow:0 14px 36px rgba(0,0,0,0.28); }
  h1,h2 { margin:0 0 8px; color:var(--gold); }
  .pill { display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; background:rgba(223,189,126,0.16); color:var(--gold); border:1px solid var(--border); }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  button { padding:8px 14px; border-radius:10px; border:1px solid var(--border); background:rgba(255,255,255,0.06); color:var(--ink); cursor:pointer; font-size:13.5px; }
  button.primary { background:var(--accent); border-color:rgba(134,239,172,0.45); font-weight:600; }
  button:hover { filter:brightness(1.12); }
  input, select { padding:8px 10px; border-radius:10px; border:1px solid var(--border); background:rgba(255,255,255,0.05); color:var(--ink); font-size:13.5px; }
  canvas { width:100%; height:310px; border-radius:14px; display:block; background:radial-gradient(circle at 50% 45%, rgba(46,78,66,0.6), rgba(9,16,13,0.95)); cursor:grab; }
  #chat-log { max-height:200px; overflow:auto; display:flex; flex-direction:column; gap:6px; margin:10px 0; }
  .msg { padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); font-size:13px; line-height:1.55; }
  .timer { font-size:38px; font-weight:700; color:var(--gold); letter-spacing:0.06em; text-align:center; margin:8px 0; }
  @media (max-width:860px) { main { grid-template-columns:1fr; } }
</style>
</head>
<body>
<header>
  <a class="brand" href="/">✦ 达摩之门 · 莲华灵犀 3D 佛学派对</a>
  <div class="row">
    <span class="pill" id="room-badge">房间 ${esc(room)}</span>
    <span class="pill" id="incense-badge">共上 0 炷香</span>
    <a href="/canon/zh" style="color:var(--ink);text-decoration:none;font-size:13px;">4,885 全藏</a>
    <a href="/practice/timer" style="color:var(--ink);text-decoration:none;font-size:13px;">静坐计时</a>
  </div>
</header>
<main>
  <section class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:8px;">
      <div>
        <h1 style="font-size:20px;">3D 莲华共修禅堂 · 邀 5 位同修一起上香打坐</h1>
        <small style="color:var(--muted);">拖拽旋转 3D 莲华星盘 · 点击席位落座 · 一键复制微信邀请</small>
      </div>
      <button class="primary" type="button" onclick="copyShare()">复制微信邀请</button>
    </div>
    <canvas id="lotus-stage" width="640" height="320"></canvas>
    <div class="row" style="margin-top:10px;">
      <input id="my-nick" value="行者" maxlength="12" style="max-width:90px;" aria-label="我的法号">
      <input id="wish-input" placeholder="发愿祈福（可选，如：愿身心安乐）" style="flex:1;">
      <button class="primary" type="button" onclick="offerIncense()">🕯️ 一起上香</button>
      <button type="button" onclick="releaseLantern()">🪷 放莲灯</button>
      <button type="button" onclick="strikeYinqing()">🔔 敲引磬</button>
      <button type="button" onclick="aiIcebreaker()">🤖 AI 破冰</button>
    </div>
    <div class="row" style="margin-top:8px;">
      <span style="font-size:12px;color:var(--gold);">此刻心境：</span>
      <button type="button" onclick="pickMood('焦虑浮躁','心无挂碍，无挂碍故，无有恐怖 — 建议先共坐 10 分钟数息。')">🌫️ 焦虑</button>
      <button type="button" onclick="pickMood('疲惫倦怠','其国众生，无有众苦，但受诸乐 — 放一盏莲灯温柔休息。')">🌙 疲惫</button>
      <button type="button" onclick="pickMood('感恩祈福','若人发心供养三宝、慈悲一切众生，其福无量 — 敬上一炷心香！')">🕯️ 祈福</button>
      <button type="button" onclick="pickMood('澄明欢喜','随处作主，立处皆真 — 吃茶去，和同修聊两句！')">🪷 欢喜</button>
    </div>
    <div id="mood-card" style="margin-top:6px;padding:8px 10px;border-radius:10px;background:rgba(223,189,126,0.12);border:1px solid var(--border);font-size:12.5px;display:none;"></div>
    <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
      <div class="timer" id="co-timer">20:00</div>
      <div class="row" style="justify-content:center;">
        <select id="co-mins"><option value="10">10 分钟</option><option value="15">15 分钟</option><option value="20" selected>20 分钟</option><option value="30">30 分钟</option></select>
        <button class="primary" type="button" id="co-start-btn" onclick="toggleTimer()">开始同步打坐</button>
      </div>
    </div>
  </section>
  <aside class="card">
    <h2>禅室轻声交流 & 礼仪互动</h2>
    <div class="row" style="margin-bottom:6px;">
      <button type="button" onclick="sendMsg('🙏 合十礼佛')">🙏 合十</button>
      <button type="button" onclick="sendMsg('🧘 盘腿入定')">🧘 入定</button>
      <button type="button" onclick="sendMsg('🍵 奉茶结缘')">🍵 奉茶</button>
      <button type="button" onclick="sendMsg('阿弥陀佛 🙏')">阿弥陀佛</button>
      <button type="button" onclick="sendMsg('随喜赞叹 🪷')">随喜赞叹</button>
    </div>
    <div id="chat-log">
      <div class="msg"><strong>玄奘小沙弥 (AI)</strong>：欢迎来到房间 ${esc(room)}！先点「一起上香」敬上一炷心香，再和同修们一起静坐 20 分钟吧。</div>
    </div>
    <form id="chat-form" class="row">
      <input id="chat-in" placeholder="发一句轻声问候或分享当下心得…" style="flex:1;">
      <button class="primary" type="submit">发送</button>
    </form>
    <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
      <h2 style="font-size:15px;">🪷 佛友瞬间精选</h2>
      <div class="msg"><strong>慧明行者</strong>：今晨在松风禅堂共坐 20 分钟，开静引磬响起那一刻特别清凉。<button type="button" style="float:right;padding:2px 8px;font-size:11px;" onclick="this.textContent='🙏 已随喜'">🙏 随喜</button></div>
      <div class="msg" style="margin-top:6px;"><strong>青莲居士</strong>：晚课放了一盏莲花灯，愿十方同修身心安乐。<button type="button" style="float:right;padding:2px 8px;font-size:11px;" onclick="this.textContent='🙏 已随喜'">🙏 随喜</button></div>
      <div style="margin-top:10px;font-size:12px;color:var(--muted);">需要 4,885 部离线全藏、Qwen3-TTS 语音读经与个人学佛大脑？<a href="https://github.com/boardx/dharmagate/releases" target="_blank" rel="noopener" style="color:var(--gold);">下载 Mac / Windows 桌面客户端 ↗</a></div>
    </div>
  </aside>
</main>
<script>
const roomCode = ${JSON.stringify(room)};
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dg-social-' + roomCode) : null;
let incenseCount = 0, sec = 1200, timerHandle = null, rot = 0, beams = [];
if (bc) {
  bc.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.type === 'incense') { incenseCount++; document.getElementById('incense-badge').textContent = '共上 ' + incenseCount + ' 炷香'; beams.push({ age: 0 }); strikeYinqing(); addLog(m.who || '同修', '🕯️ 敬上心香一炷 · ' + (m.wish || '愿身心安乐')); }
    else if (m.type === 'chat') { addLog(m.who || '同修', m.text || ''); }
    else if (m.type === 'timer' && !timerHandle) { sec = m.sec || 1200; toggleTimer(true); }
  };
}
function strikeYinqing() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), now = ac.currentTime;
    [[2093,0.18,4.6],[2096.2,0.12,4.3],[4186,0.06,3.1]].forEach(([f,a,d])=>{
      const o=ac.createOscillator(), g=ac.createGain(); o.type='sine'; o.frequency.setValueAtTime(f,now);
      g.gain.setValueAtTime(0.0005,now); g.gain.linearRampToValueAtTime(a,now+0.005); g.gain.exponentialRampToValueAtTime(0.0001,now+d);
      o.connect(g).connect(ac.destination); o.start(now); o.stop(now+d+0.05);
    });
  } catch {}
}
function addLog(who, txt) {
  const box = document.getElementById('chat-log');
  const d = document.createElement('div'); d.className = 'msg';
  d.innerHTML = '<strong>' + who + '</strong>：' + txt.replace(/</g,'&lt;');
  box.appendChild(d); box.scrollTop = box.scrollHeight;
}
function myName() { return (document.getElementById('my-nick')?.value || '').trim() || '行者'; }
function pickMood(m, tip) {
  const box = document.getElementById('mood-card');
  if (box) { box.style.display = 'block'; box.textContent = '✦ ' + m + ' · ' + tip; }
  strikeYinqing();
}
function releaseLantern() {
  beams.push({ age: 0, lantern: true, dx: (Math.random() - 0.5) * 90 });
  strikeYinqing();
  addLog(myName(), '🪷 放出一盏金色莲花灯，愿照破无明、身心轻安');
  bc?.postMessage({ type: 'chat', who: myName(), text: '🪷 放出一盏金色莲花灯' });
}
function offerIncense() {
  const w = document.getElementById('wish-input').value.trim() || '愿身心安乐，法喜充满';
  document.getElementById('wish-input').value = '';
  incenseCount++; document.getElementById('incense-badge').textContent = '共上 ' + incenseCount + ' 炷香';
  beams.push({ age: 0 }); strikeYinqing(); addLog(myName(), '🕯️ 敬上心香一炷 · ' + w);
  bc?.postMessage({ type: 'incense', who: myName(), wish: w });
}
function aiIcebreaker() {
  const topics = [
    '欢迎各位同修吃茶！今天破冰话题：最近一周，有没有哪一个瞬间让你突然觉得心静下来了？',
    '《心经》说「心无挂碍，无挂碍故，无有恐怖」。今天你最想放下哪一件小挂碍？',
    '临济禅师说「随处作主，立处皆真」。今晚共坐 20 分钟，一起把注意力带回当下这一口呼吸。',
  ];
  strikeYinqing();
  addLog('玄奘小沙弥 (AI)', topics[Math.floor(Math.random() * topics.length)]);
}
function sendMsg(t) { addLog('我', t); bc?.postMessage({ type: 'chat', who: '同修', text: t }); }
document.getElementById('chat-form').onsubmit = e => {
  e.preventDefault(); const inp = document.getElementById('chat-in');
  if (inp.value.trim()) { sendMsg(inp.value.trim()); inp.value = ''; }
};
function toggleTimer() {
  const btn = document.getElementById('co-start-btn');
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; btn.textContent = '继续打坐'; return; }
  if (sec <= 0 || btn.textContent === '开始同步打坐') sec = Number(document.getElementById('co-mins').value) * 60;
  strikeYinqing(); btn.textContent = '暂停打坐';
  timerHandle = setInterval(() => {
    sec = Math.max(0, sec - 1);
    const m = String(Math.floor(sec / 60)).padStart(2, '0'), s = String(sec % 60).padStart(2, '0');
    document.getElementById('co-timer').textContent = m + ':' + s;
    if (sec === 0) { clearInterval(timerHandle); timerHandle = null; strikeYinqing(); btn.textContent = '开始同步打坐'; addLog('共修', '🔔 本次同步静坐圆满，愿以此功德回向十方众生！'); }
  }, 1000);
}
function copyShare() {
  const text = '诚邀同修进入达摩之门 3D 共修禅室一起上香打坐 · 房间口令：' + roomCode + ' · ' + location.href;
  navigator.clipboard?.writeText(text).catch(()=>{});
  addLog('系统', '已复制微信邀请文案，可直接粘贴发给 5 位好友');
}
const cv = document.getElementById('lotus-stage'), ctx = cv.getContext('2d');
function loop() {
  requestAnimationFrame(loop); rot += 0.008;
  const w = cv.width, h = cv.height, cx = w/2, cy = h/2 + 20;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(223,189,126,0.22)';
  ctx.beginPath(); ctx.ellipse(cx, cy, 170, 62, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    const x = cx + Math.cos(a) * 150, y = cy + Math.sin(a) * 52;
    ctx.fillStyle = i === 5 ? '#fbbf24' : '#86efac';
    ctx.beginPath(); ctx.arc(x, y, i === 5 ? 10 : 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6f1e6'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(i === 5 ? 'AI 导师' : '禅席 ' + (i + 1), x, y - 14);
  }
  ctx.fillStyle = '#dfbd7e'; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6f1e6'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('青铜香炉', cx, cy + 28);
  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.age += 0.015;
    if (b.lantern) {
      const lx = cx + (b.dx || 0) * b.age, ly = cy - 170 * b.age;
      ctx.fillStyle = 'rgba(255,224,130,' + Math.max(0, 1 - b.age) + ')';
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,224,150,' + Math.max(0, 1 - b.age) + ')';
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 180 * b.age); ctx.stroke();
    }
    if (b.age >= 1) beams.splice(i, 1);
  }
}
loop();
</script>
</body>
</html>`;
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers: safeHeaders });
}
