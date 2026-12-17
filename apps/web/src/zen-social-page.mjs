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
  :root { --bg:#13201b; --card:rgba(20,34,29,0.86); --ink:#f6f1e6; --muted:#bccbc2; --gold:#dfbd7e; --accent:#2e6b50; --seal:#9e3f2b; --border:rgba(223,189,126,0.28); }
  * { box-sizing:border-box; }
  html, body { overflow-x:hidden; }
  body { margin:0; font-family:"PingFang SC","Noto Sans SC",-apple-system,system-ui,sans-serif; background:radial-gradient(circle at 50% 10%, #20372e, #0d1713 76%); color:var(--ink); min-height:100vh; }
  header { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:11px 20px; border-bottom:1px solid var(--border); background:rgba(13,24,20,0.88); backdrop-filter:blur(12px); position:sticky; top:0; z-index:10; }
  .brand { display:flex; align-items:center; gap:9px; font:600 16px/1.2 "Songti SC","STSong",Georgia,serif; color:#efe3c8; text-decoration:none; letter-spacing:0.06em; }
  .song-seal { display:inline-grid; place-items:center; width:24px; height:24px; border-radius:4px; background:linear-gradient(145deg,#a8422d,#8a3120); border:1px solid rgba(246,241,230,0.52); color:#f6f1e6; font:600 12.5px/1 "Songti SC",serif; flex-shrink:0; }
  .hero-wrap { max-width:1120px; margin:14px auto 0; padding:0 18px; }
  .song-banner { position:relative; overflow:hidden; border-radius:16px; border:1px solid rgba(212,180,122,0.36); background:#13201b; box-shadow:0 14px 36px rgba(0,0,0,0.32); }
  .song-banner::after { content:""; position:absolute; inset:4px; border-radius:12px; border:1px solid rgba(212,180,122,0.14); pointer-events:none; z-index:3; }
  .song-banner-bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:right center; opacity:0.88; animation:kenBurns 26s ease-in-out infinite alternate; pointer-events:none; }
  .song-banner-scrim { position:absolute; inset:0; background:linear-gradient(90deg, rgba(13,24,20,0.94) 0%, rgba(15,27,22,0.74) 55%, rgba(15,27,22,0.2) 100%); pointer-events:none; }
  .song-banner-content { position:relative; z-index:2; padding:16px 20px; display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap; }
  .song-smoke { position:absolute; right:22px; bottom:0; width:64px; height:96px; opacity:0.42; pointer-events:none; z-index:2; }
  .song-smoke path { fill:none; stroke:rgba(246,241,230,0.68); stroke-width:1.6; stroke-linecap:round; stroke-dasharray:90; animation:smokeRise 7s ease-in-out infinite; }
  @keyframes kenBurns { 0% { transform:scale(1); } 100% { transform:scale(1.06) translate3d(-1%, -0.6%, 0); } }
  @keyframes smokeRise { 0% { stroke-dashoffset:180; opacity:0; transform:translateY(6px); } 45% { opacity:0.75; } 100% { stroke-dashoffset:0; opacity:0; transform:translateY(-14px); } }
  @keyframes lotusFloat { 0% { opacity:1; transform:translate(-50%,0) scale(0.9); } 100% { opacity:0; transform:translate(-50%,-44px) scale(1.2); } }
  .lotus-float { position:fixed; pointer-events:none; z-index:99; font-size:15px; color:#f3dfb6; animation:lotusFloat 1.1s ease-out forwards; }
  main { max-width:1120px; margin:0 auto; padding:14px 18px 28px; display:grid; grid-template-columns:1.35fr 1fr; gap:16px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:16px; box-shadow:0 14px 36px rgba(0,0,0,0.28); transition:border-color 0.25s, box-shadow 0.25s; }
  .card.meditating { border-color:rgba(223,189,126,0.78); box-shadow:0 0 28px rgba(223,189,126,0.22); }
  h1,h2 { margin:0 0 8px; color:#efe3c8; font-family:"Songti SC","STSong",Georgia,serif; letter-spacing:0.04em; }
  .pill { display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; background:rgba(223,189,126,0.14); color:var(--gold); border:1px solid var(--border); }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  button { padding:7px 13px; border-radius:10px; border:1px solid var(--border); background:rgba(255,255,255,0.06); color:var(--ink); cursor:pointer; font-size:13px; white-space:nowrap; transition:background 0.16s, border-color 0.16s; }
  button.primary { background:var(--accent); border-color:rgba(134,239,172,0.45); font-weight:600; }
  button:hover { background:rgba(223,189,126,0.18); border-color:rgba(223,189,126,0.55); }
  button.primary:hover { filter:brightness(1.1); }
  input, select { padding:7px 10px; border-radius:10px; border:1px solid var(--border); background:rgba(255,255,255,0.05); color:var(--ink); font-size:13px; max-width:100%; }
  canvas { width:100%; height:310px; border-radius:14px; display:block; background:radial-gradient(circle at 50% 45%, rgba(46,78,66,0.55), rgba(9,16,13,0.96)); cursor:grab; }
  #chat-log { max-height:200px; overflow:auto; display:flex; flex-direction:column; gap:6px; margin:10px 0; }
  .msg { padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.045); border:1px solid rgba(255,255,255,0.08); font-size:13px; line-height:1.58; }
  .timer { font-size:38px; font-weight:300; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; color:var(--gold); letter-spacing:0.06em; text-align:center; margin:8px 0; }
  .ai-badge-row { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
  .ai-avatar { width:38px; height:38px; border-radius:50%; padding:2px; background:linear-gradient(135deg,#dfbd7e,#9e3f2b); flex-shrink:0; }
  .ai-avatar img { width:100%; height:100%; border-radius:50%; object-fit:cover; display:block; }
  .dl-card { margin-top:12px; border-radius:12px; overflow:hidden; border:1px solid rgba(212,180,122,0.3); background:rgba(14,24,20,0.85); display:flex; align-items:center; gap:12px; padding:10px; }
  .dl-card img { width:68px; height:52px; border-radius:8px; object-fit:cover; flex-shrink:0; }
  @media (max-width:860px) { main { grid-template-columns:1fr; padding:12px; } .hero-wrap { padding:0 12px; } }
  @media (max-width:640px) { header { padding:10px 12px; } .song-banner-content { padding:14px; } canvas { height:250px; } }
</style>
</head>
<body>
<header>
  <a class="brand" href="/"><span class="song-seal">门</span> 达摩之门 · 莲华灵犀 3D 佛学派对</a>
  <div class="row">
    <span class="pill" id="room-badge">房间 ${esc(room)}</span>
    <span class="pill" id="incense-badge">共上 0 炷香</span>
    <a href="/canon/zh" style="color:var(--ink);text-decoration:none;font-size:13px;">4,885 全藏</a>
    <a href="/practice/timer" style="color:var(--ink);text-decoration:none;font-size:13px;">静坐计时</a>
  </div>
</header>
<div class="hero-wrap">
  <div class="song-banner">
    <img class="song-banner-bg" src="/_dharmagate/art/planet-soul-cosmos.jpg" alt="宋代碧玉金莲星海">
    <div class="song-banner-scrim"></div>
    <svg class="song-smoke" viewBox="0 0 64 96" aria-hidden="true"><path d="M32 94 C20 72, 44 52, 30 30 C20 16, 38 8, 32 2"/></svg>
    <div class="song-banner-content">
      <div style="max-width:740px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span class="song-seal">正</span>
          <span style="font-size:12px;color:var(--gold);letter-spacing:0.08em;" id="web-verse-src">今日正见一偈 · 《金刚般若波罗蜜经》</span>
        </div>
        <div id="web-verse-txt" style="font:500 16.5px/1.6 'Songti SC',Georgia,serif;color:#f8f3e6;letter-spacing:0.04em;">「应无所住而生其心。凡所有相，皆是虚妄；若见诸相非相，即见如来。」</div>
      </div>
      <div class="row">
        <button type="button" onclick="rotateWebVerse()">↻ 换一偈</button>
        <button class="primary" type="button" onclick="copyShare()">复制微信邀请</button>
      </div>
    </div>
  </div>
</div>
<main>
  <section class="card" id="stage-card">
    <div class="row" style="justify-content:space-between;margin-bottom:8px;">
      <div>
        <h1 style="font-size:19px;">3D 莲华共修禅堂 · 邀 5 位同修一起上香打坐</h1>
        <small style="color:var(--muted);">宋代天文星宿莲座 · 点击席位落座 · 敬香放灯与清越引磬</small>
      </div>
    </div>
    <canvas id="lotus-stage" width="640" height="320"></canvas>
    <div class="row" style="margin-top:10px;">
      <input id="my-nick" value="行者" maxlength="12" style="max-width:88px;" aria-label="我的法号">
      <input id="wish-input" placeholder="发愿祈福（可选，如：愿身心安乐）" style="flex:1;min-width:140px;">
      <button class="primary" type="button" onclick="offerIncense(this)">🕯️ 一起上香</button>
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
      <div class="row" style="justify-content:center;margin-bottom:8px;" aria-label="禅密科学声场与宋代摇签">
        <button type="button" onclick="playWebSacred('bowl')">🥣 藏钵 136Hz</button>
        <button type="button" onclick="playWebSacred('vajra')">⚡ 金刚铃</button>
        <button type="button" onclick="playWebSacred('mokugyo')">🪵 清心木鱼</button>
        <button type="button" id="web-alpha-btn" onclick="toggleWebBinaural()">🧠 α 10Hz 脑波</button>
        <button type="button" onclick="shakeWebFortune()">🏮 摇正见签</button>
      </div>
      <div class="timer" id="co-timer">20:00</div>
      <div class="row" style="justify-content:center;">
        <select id="co-mins"><option value="10">10 分钟</option><option value="15">15 分钟</option><option value="20" selected>20 分钟</option><option value="30">30 分钟</option></select>
        <button class="primary" type="button" id="co-start-btn" onclick="toggleTimer()">开始同步打坐</button>
      </div>
    </div>
  </section>
  <aside class="card">
    <div class="ai-badge-row">
      <div class="ai-avatar"><img src="/_dharmagate/art/ai-xuanzang-guide.jpg" alt="玄奘小沙弥 AI 导师"></div>
      <div>
        <h2 style="margin:0;font-size:17px;">禅室轻声交流 & AI 善知识主持</h2>
        <small style="color:var(--muted);">玄奘小沙弥 · 四圣谛、缘起中道与正念实修陪伴</small>
      </div>
    </div>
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
      <input id="chat-in" placeholder="发一句轻声问候或分享当下心得…" style="flex:1;min-width:120px;">
      <button class="primary" type="submit">发送</button>
    </form>
    <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
      <h2 style="font-size:15px;">🪷 佛友瞬间精选 · 宋代四雅</h2>
      <div class="msg"><strong>慧明行者</strong>：今晨在松风禅堂共坐 20 分钟，开静引磬响起那一刻特别清凉。<button type="button" style="float:right;padding:2px 8px;font-size:11px;" onclick="webRejoice(this)">🙏 随喜</button></div>
      <div class="msg" style="margin-top:6px;"><strong>青莲居士</strong>：晚课放了一盏莲花灯，愿十方同修身心安乐。<button type="button" style="float:right;padding:2px 8px;font-size:11px;" onclick="webRejoice(this)">🙏 随喜</button></div>
      <div class="dl-card">
        <img src="/_dharmagate/art/hero-dharma-gate.jpg" alt="达摩之门离线客户端">
        <div style="font-size:12px;color:var(--muted);line-height:1.5;">
          <strong style="color:#efe3c8;display:block;">达摩之门 Mac / Windows 离线客户端 v0.3.0</strong>
          4,885 部离线全藏 · Qwen3-TTS 语音读经 · 禅密科学声场
          <a href="https://github.com/boardx/dharmagate/releases" target="_blank" rel="noopener" style="color:var(--gold);display:inline-block;margin-left:4px;">下载桌面客户端 ↗</a>
        </div>
      </div>
      <div id="feedback" style="margin-top:12px;padding:11px 12px;border-radius:12px;background:rgba(223,189,126,0.08);border:1px solid rgba(223,189,126,0.34);">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:13.5px;color:#f6e7c8;">🎙️ 语音 / 文字 · AI 智能反馈台</strong>
          <button type="button" id="web-fb-rec" style="font-size:11.5px;padding:3px 9px;" onclick="toggleWebFeedbackVoice()">🎙️ 语音口述</button>
        </div>
        <textarea id="web-fb-input" rows="2" placeholder="语音口述或输入您的建议/问题，AI 自动识别类型并生成结构化需求…" style="width:100%;background:rgba(0,0,0,0.22);border:1px solid var(--border);border-radius:8px;color:var(--ink);padding:7px 9px;font-size:12.5px;resize:vertical;"></textarea>
        <div class="row" style="justify-content:flex-end;margin-top:6px;">
          <button type="button" class="primary" style="font-size:12px;padding:5px 11px;" onclick="analyzeWebFeedback()">✨ AI 归类并生成结构化需求</button>
        </div>
        <div id="web-fb-out" style="display:none;margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(16,28,23,0.75);border:1px solid var(--border);font-size:12px;line-height:1.55;"></div>
      </div>
    </div>
  </aside>
</main>
<script>
const roomCode = ${JSON.stringify(room)};
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dg-social-' + roomCode) : null;
const WEB_VERSES = [
  ['《金刚般若波罗蜜经》', '「应无所住而生其心。凡所有相，皆是虚妄；若见诸相非相，即见如来。」'],
  ['《般若波罗蜜多心经》', '「照见五蕴皆空，度一切苦厄。色不异空，空不异色。」'],
  ['《中论·观四谛品》', '「众因缘生法，我说即是空，亦为是假名，亦是中道义。」'],
  ['《四谛经》', '「如实知苦、知苦集、知苦灭、知苦灭道，是为正见。」'],
];
let wvIdx = 0;
function rotateWebVerse() {
  wvIdx = (wvIdx + 1) % WEB_VERSES.length;
  document.getElementById('web-verse-src').textContent = '今日正见一偈 · ' + WEB_VERSES[wvIdx][0];
  document.getElementById('web-verse-txt').textContent = WEB_VERSES[wvIdx][1];
}
function spawnLotus(el, txt) {
  if (!el) return;
  const r = el.getBoundingClientRect(), d = document.createElement('div');
  d.className = 'lotus-float'; d.textContent = txt || '🪷 随喜 +1';
  d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top - 6) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1100);
}
function webRejoice(btn) { btn.textContent = '🙏 已随喜'; spawnLotus(btn, '🪷 随喜 +1'); strikeYinqing(); }
let incenseCount = 0, sec = 1200, timerHandle = null, rot = 0, beams = [], tick = 0;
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
function offerIncense(btn) {
  const w = document.getElementById('wish-input').value.trim() || '愿身心安乐，法喜充满';
  document.getElementById('wish-input').value = '';
  incenseCount++; document.getElementById('incense-badge').textContent = '共上 ' + incenseCount + ' 炷香';
  beams.push({ age: 0 }); strikeYinqing(); spawnLotus(btn, '🕯️ 敬香 +1');
  addLog(myName(), '🕯️ 敬上心香一炷 · ' + w);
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
  const card = document.getElementById('stage-card');
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; card?.classList.remove('meditating'); btn.textContent = '继续打坐'; return; }
  if (sec <= 0 || btn.textContent === '开始同步打坐') sec = Number(document.getElementById('co-mins').value) * 60;
  strikeYinqing(); card?.classList.add('meditating'); btn.textContent = '暂停打坐';
  timerHandle = setInterval(() => {
    sec = Math.max(0, sec - 1);
    const m = String(Math.floor(sec / 60)).padStart(2, '0'), s = String(sec % 60).padStart(2, '0');
    document.getElementById('co-timer').textContent = m + ':' + s;
    if (sec === 0) { clearInterval(timerHandle); timerHandle = null; card?.classList.remove('meditating'); strikeYinqing(); btn.textContent = '开始同步打坐'; addLog('共修', '🔔 本次同步静坐圆满，愿以此功德回向十方众生！'); }
  }, 1000);
}
function copyShare() {
  const text = '诚邀同修进入达摩之门 3D 共修禅室一起上香打坐 · 房间口令：' + roomCode + ' · ' + location.href;
  navigator.clipboard?.writeText(text).catch(()=>{});
  addLog('系统', '已复制微信邀请文案，可直接粘贴发给 5 位好友');
}
let webAc = null, webBinNodes = [], webBinOn = false, webFbRec = null;
function playWebSacred(kind) {
  try {
    if (!webAc) webAc = new (window.AudioContext || window.webkitAudioContext)();
    if (webAc.state === 'suspended') webAc.resume();
    const now = webAc.currentTime;
    const map = {
      bowl: [[136.1, 0.28, 6.2], [137.4, 0.16, 5.8], [375, 0.10, 4.2]],
      vajra: [[3136, 0.16, 3.2], [3141.5, 0.10, 2.9], [6272, 0.05, 2.0]],
      mokugyo: [[520, 0.24, 0.09], [1040, 0.10, 0.06]],
    };
    (map[kind] || map.bowl).forEach(([f, a, d]) => {
      const o = webAc.createOscillator(), g = webAc.createGain();
      o.type = kind === 'mokugyo' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(a, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g).connect(webAc.destination); o.start(now); o.stop(now + d + 0.04);
    });
    const labels = { bowl: '🥣 喜马拉雅 136.1Hz 藏钵声起', vajra: '⚡ 密宗金刚铃清音回荡', mokugyo: '🪵 轻敲清心木鱼 · 摄心一处' };
    addLog('声场', labels[kind] || '法器清音');
  } catch {}
}
function toggleWebBinaural() {
  const btn = document.getElementById('web-alpha-btn');
  if (webBinOn) {
    webBinNodes.forEach(n => { try { n.stop(); } catch {} });
    webBinNodes = []; webBinOn = false;
    if (btn) btn.textContent = '🧠 α 10Hz 脑波';
    addLog('声场', '已柔和关闭 α 10Hz 双耳节拍');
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
    addLog('声场', '🎧 已开启科学 α 10Hz 双耳节拍（216/226Hz），建议佩戴耳机体验止观专注');
  } catch {}
}
function shakeWebFortune() {
  const slips = [
    '上上签 · 应无所住：今日遇事轻拿轻放，心无挂碍即得轻安。',
    '上吉签 · 随处作主：不随烦恼起舞，当下观呼吸三息即见清明。',
    '妙慧签 · 缘起中道：善待每一次相遇，敬一盏茶、赞叹一位同修。',
  ];
  const pick = slips[Math.floor(Math.random() * slips.length)];
  playWebSacred('bowl');
  addLog('宋代禅签', '🏮 ' + pick);
}
function toggleWebFeedbackVoice() {
  const btn = document.getElementById('web-fb-rec'), inp = document.getElementById('web-fb-input');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { addLog('反馈', '当前浏览器不支持内置语音转写，请直接输入文字由 AI 归类。'); inp?.focus(); return; }
  if (webFbRec) { try { webFbRec.stop(); } catch {} webFbRec = null; if (btn) btn.textContent = '🎙️ 语音口述'; return; }
  const rec = new SR(); rec.lang = 'zh-CN'; rec.continuous = true; rec.interimResults = true;
  webFbRec = rec;
  if (btn) btn.textContent = '⏹ 停止录音';
  rec.onresult = (ev) => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; if (inp) inp.value = t; };
  rec.onend = () => { webFbRec = null; if (btn) btn.textContent = '🎙️ 语音口述'; };
  try { rec.start(); } catch {}
}
function analyzeWebFeedback() {
  const txt = (document.getElementById('web-fb-input')?.value || '').trim();
  const out = document.getElementById('web-fb-out');
  if (!txt || !out) return;
  const low = txt.toLowerCase();
  const cat = /崩溃|打不开|报错|bug|错误|没反应/.test(low) ? '缺陷反馈 (Bug)'
    : /声音|引磬|藏钵|木鱼|脑波|咒|音频/.test(low) ? '声学与法器'
    : /3d|道场|共修|聊天|邀请|社交/.test(low) ? '3D 社交与道场'
    : /经|ai|模型|检索/.test(low) ? '经藏与 AI 质量'
    : /界面|美观|颜色|布局|首页|图片/.test(low) ? '界面体验 (UX)' : '功能需求';
  const pri = cat.includes('Bug') ? 'P0 紧急' : 'P1 高';
  out.style.display = 'block';
  out.innerHTML = '<div><strong style="color:var(--gold);">[' + cat + ' · ' + pri + ']</strong> 结构化需求已生成</div>'
    + '<div style="margin-top:4px;color:var(--ink);"><strong>原始反馈：</strong>' + txt.replace(/</g, '&lt;') + '</div>'
    + '<div style="margin-top:4px;color:var(--muted);"><strong>验收目标：</strong>同步在 Mac/Win 离线客户端与线上浏览器端完成优化，并通过实机 E2E 回归验证。</div>';
  addLog('AI 反馈台', '✓ 已识别为「' + cat + '」并生成结构化需求卡片');
}
const cv = document.getElementById('lotus-stage'), ctx = cv.getContext('2d');
const stars = Array.from({ length: 40 }, (_, i) => ({ x: ((i * 113) % 620) + 10, y: ((i * 67) % 300) + 10, r: (i % 3) * 0.5 + 0.6, p: i * 0.6 }));
function loop() {
  requestAnimationFrame(loop); rot += 0.008; tick += 0.03;
  const w = cv.width, h = cv.height, cx = w/2, cy = h/2 + 20;
  ctx.clearRect(0, 0, w, h);
  for (const st of stars) {
    ctx.fillStyle = 'rgba(246,241,230,' + (0.16 + 0.2 * Math.sin(tick + st.p)).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(223,189,126,0.24)';
  ctx.beginPath(); ctx.ellipse(cx, cy, 170, 62, 0, 0, Math.PI * 2); ctx.stroke();
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * 150, y: cy + Math.sin(a) * 52, i });
  }
  ctx.strokeStyle = 'rgba(223,189,126,0.12)';
  for (let i = 0; i < pts.length; i++) {
    const nxt = pts[(i + 1) % pts.length];
    ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(nxt.x, nxt.y); ctx.stroke();
  }
  for (const pt of pts) {
    const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, 20);
    g.addColorStop(0, pt.i === 5 ? 'rgba(251,191,36,0.85)' : 'rgba(134,239,172,0.75)');
    g.addColorStop(1, 'rgba(223,189,126,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pt.x, pt.y, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pt.i === 5 ? '#fbbf24' : '#86efac';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.i === 5 ? 9 : 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6f1e6'; ctx.font = '12px "Songti SC", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(pt.i === 5 ? 'AI 导师✦' : '禅席 ' + (pt.i + 1), pt.x, pt.y - 14);
  }
  ctx.fillStyle = '#dfbd7e'; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6f1e6'; ctx.font = '12px "Songti SC", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('青铜香炉', cx, cy + 28);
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
