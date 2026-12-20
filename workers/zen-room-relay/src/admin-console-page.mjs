// DharmaGate Operations Admin Console (/admin) — 9.5/10 Song-Dynasty + Apple Clean Triage Workbench

export function renderAdminConsolePage() {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>达摩之门 · 反馈运营后台（Admin Console）</title>
<style>
  :root{--bg:#07130e;--panel:rgba(15,34,26,0.9);--line:rgba(223,189,126,0.28);--gold:#dfbd7e;--jade:#9ef0c0;--ink:#f4efe2;--muted:#a4bab0;--danger:#f59e9e;}
  *{box-sizing:border-box}
  [hidden]{display:none!important;}
  body{margin:0;min-height:100vh;background:radial-gradient(circle at 20% 0%,#122b20,#06110c 70%);color:var(--ink);font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;}
  header{position:sticky;top:0;z-index:20;display:flex;justify-content:space-between;align-items:center;padding:12px 24px;background:rgba(7,19,14,0.88);backdrop-filter:blur(16px);border-bottom:1px solid var(--line);gap:12px;flex-wrap:wrap;}
  .brand{display:flex;align-items:center;gap:10px;}
  .seal{width:32px;height:32px;border-radius:9px;background:linear-gradient(145deg,#9b3428,#6b1e16);border:1px solid var(--gold);display:grid;place-items:center;font:700 16px/1 "Songti SC",serif;color:#fce7bd;}
  button,select,input,textarea{font:inherit;color:var(--ink);border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,0.05);padding:7px 12px;outline:none;}
  button{cursor:pointer;transition:.16s;white-space:nowrap;}
  button:hover:not(:disabled){border-color:var(--gold);background:rgba(223,189,126,0.14);}
  button:disabled{opacity:0.55;cursor:not-allowed;}
  button.primary{background:linear-gradient(135deg,#24694d,#174734);border-color:rgba(158,240,192,0.55);color:#ebfff3;font-weight:600;}
  button.gold{background:linear-gradient(135deg,#997336,#6e4f1e);border-color:var(--gold);color:#fff5dc;font-weight:600;}
  button.danger{border-color:rgba(245,158,158,0.45);color:#fecaca;}
  .done-pill{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:10px;font-size:12.5px;border:1px solid rgba(158,240,192,0.38);background:rgba(36,105,77,0.18);color:#9ef0c0;font-weight:600;}
  .fb-card.is-busy{opacity:0.72;pointer-events:none;}
  .fb-card.is-done{border-color:rgba(158,240,192,0.22);background:rgba(12,26,20,0.72);}
  .wrap{max-width:1280px;margin:0 auto;padding:22px 24px 60px;}
  .login-box{max-width:420px;margin:90px auto;background:var(--panel);border:1.5px solid var(--line);border-radius:20px;padding:28px;display:flex;flex-direction:column;gap:14px;box-shadow:0 28px 80px rgba(0,0,0,0.65);}
  .kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:18px;}
  .kpi{background:var(--panel);border:1px solid var(--line);border-radius:15px;padding:14px 16px;cursor:pointer;transition:.15s;}
  .kpi:hover,.kpi.active{border-color:var(--gold);background:rgba(223,189,126,0.1);}
  .kpi small{color:var(--muted);font-size:12px;display:block;}
  .kpi strong{font-size:24px;color:#fae6bd;display:block;margin-top:4px;}
  .toolbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:16px;}
  .fb-list{display:flex;flex-direction:column;gap:14px;}
  .fb-card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px 20px;display:flex;flex-direction:column;gap:11px;}
  .badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11.5px;border:1px solid var(--line);background:rgba(255,255,255,0.05);}
  .st-submitted{color:#fde68a;border-color:rgba(253,230,138,0.45);background:rgba(253,230,138,0.1);}
  .st-github_queued{color:#9ef0c0;border-color:rgba(158,240,192,0.48);background:rgba(36,105,77,0.28);}
  .st-released_pending_confirm{color:#93c5fd;border-color:rgba(147,197,253,0.48);background:rgba(37,99,235,0.2);}
  .st-closed_confirmed,.st-closed_auto_timeout{color:#a7f3d0;border-color:rgba(167,243,208,0.35);opacity:0.85;}
  .st-merged{color:#d8b4fe;border-color:rgba(216,180,254,0.4);}
  .st-deferred{color:#fdba74;border-color:rgba(253,186,116,0.4);}
  .st-wontfix{color:#fca5a5;border-color:rgba(252,165,165,0.4);}
  .att-strip{display:flex;gap:10px;flex-wrap:wrap;}
  .att-thumb{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,0.32);border:1px solid rgba(255,255,255,0.12);font-size:12px;cursor:pointer;text-decoration:none;color:var(--ink);}
  .att-thumb img{width:46px;height:46px;object-fit:cover;border-radius:6px;}
  .actions-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);}
  .toast{position:fixed;top:68px;right:24px;z-index:50;padding:10px 16px;border-radius:999px;background:#184a36;border:1px solid var(--gold);color:#fff6de;font-size:13px;opacity:0;pointer-events:none;transition:.25s;}
  .toast.show{opacity:1;}
  .lightbox{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,0.86);display:flex;align-items:center;justify-content:center;padding:24px;}
  .lightbox[hidden]{display:none!important;}
  .lightbox img{max-width:92vw;max-height:88vh;border-radius:12px;border:1px solid var(--gold);}
</style>
</head>
<body>
<header>
  <div class="brand">
    <span class="seal">营</span>
    <div>
      <strong style="font:600 16px/1.2 'Songti SC',serif;color:#f7e4bc;">达摩之门 · 反馈闭环运营后台</strong>
      <div style="font-size:11.5px;color:var(--muted);" id="gh-status-line">GitHub Issues (label: user feedback) + 用户通知 + 3天自动关单</div>
    </div>
  </div>
  <div style="display:flex;gap:8px;align-items:center;">
    <button type="button" id="sweep-btn" hidden onclick="runSweep()">⏰ 立即执行 3 天超时巡检</button>
    <button type="button" id="refresh-btn" hidden onclick="loadAdminFeedback()">🔄 刷新列表</button>
    <button type="button" id="logout-btn" hidden class="danger" onclick="adminLogout()">退出登录</button>
  </div>
</header>

<div class="wrap">
  <div id="login-view" class="login-box">
    <h2 style="margin:0;font:600 20px/1.3 'Songti SC',serif;color:#f7e4bc;">🔐 运营管理员登录</h2>
    <div style="font-size:12.5px;color:var(--muted);">登录后可审核全部用户反馈、查看上传附件、一键推送 GitHub Issue（自动打 <code>user feedback</code> 标签）、合并/延迟/不开发、发布通知用户确认。</div>
    <input id="adm-name" value="达摩之门产品运营官" placeholder="管理员名称" />
    <input id="adm-pass" type="password" placeholder="输入管理员口令" onkeydown="if(event.key==='Enter')adminLogin()" />
    <button type="button" class="primary" style="padding:10px;" onclick="adminLogin()">进入运营后台 →</button>
    <div id="login-err" style="font-size:12px;color:var(--danger);"></div>
  </div>

  <div id="dashboard-view" hidden>
    <div class="kpi-grid" id="kpi-grid"></div>
    <div class="toolbar">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <input id="search-input" placeholder="🔍 搜索标题 / 内容 / 提交人 / Issue号…" style="width:280px;" oninput="renderList()" />
        <select id="status-filter" onchange="renderList()">
          <option value="all">全部状态</option>
          <option value="submitted">📩 待审核</option>
          <option value="github_queued">🚀 已推 GitHub 开发中</option>
          <option value="released_pending_confirm">🎉 已发布 · 待用户确认(3天)</option>
          <option value="closed_confirmed">✅ 用户确认关闭</option>
          <option value="closed_auto_timeout">⏰ 3天超时自动关闭</option>
          <option value="merged">🔗 已合并</option>
          <option value="deferred">⏳ 延迟开发</option>
          <option value="wontfix">🚫 暂不开发</option>
        </select>
      </div>
      <div style="font-size:12px;color:var(--muted);" id="list-summary"></div>
    </div>
    <div class="fb-list" id="fb-list"></div>
  </div>
</div>

<div class="toast" id="toast"></div>
<div class="lightbox" id="lightbox" hidden onclick="this.hidden=true"><img id="lightbox-img" alt="附件大图预览" /></div>

<script>
const API_BASE = 'https://dharmagate-zen-relay.boardx.workers.dev';
const STATUS_LABELS = {
  submitted: '📩 待管理员审核',
  github_queued: '🚀 已入 GitHub 开发队列',
  released_pending_confirm: '🎉 已发布 · 待用户确认',
  closed_confirmed: '✅ 用户已确认关闭',
  closed_auto_timeout: '⏰ 3天超时自动关闭',
  merged: '🔗 已合并至其他需求',
  deferred: '⏳ 延迟开发',
  wontfix: '🚫 暂不开发'
};
let adminToken = sessionStorage.getItem('dg_admin_token') || '';
let allItems = [];

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3200);
}
function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

async function adminLogin() {
  const password = document.getElementById('adm-pass').value.trim();
  const admin_name = document.getElementById('adm-name').value.trim() || '运营官';
  document.getElementById('login-err').textContent = '';
  const res = await (await fetch(API_BASE + '/api/admin/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password, admin_name })
  })).json();
  if (!res.ok) { document.getElementById('login-err').textContent = res.error || '登录失败'; return; }
  adminToken = res.token;
  sessionStorage.setItem('dg_admin_token', adminToken);
  enterDashboard();
}

function adminLogout() {
  sessionStorage.removeItem('dg_admin_token');
  adminToken = '';
  location.reload();
}

function enterDashboard() {
  document.getElementById('login-view').hidden = true;
  document.getElementById('dashboard-view').hidden = false;
  document.getElementById('sweep-btn').hidden = false;
  document.getElementById('refresh-btn').hidden = false;
  document.getElementById('logout-btn').hidden = false;
  loadAdminFeedback();
}

async function loadAdminFeedback() {
  const res = await (await fetch(API_BASE + '/api/admin/feedback?status=all', {
    headers: { 'x-admin-token': adminToken }
  })).json();
  if (!res.ok) { adminLogout(); return; }
  allItems = res.items || [];
  document.getElementById('gh-status-line').textContent = res.github_connected
    ? '🟢 GitHub Issues 实时连通（boardx/dharmagate · label: user feedback）'
    : '🟡 本地模式（配置 GITHUB_TOKEN 后自动推送至 boardx/dharmagate）';
  const c = res.counts || {};
  const kpis = [
    ['all', '全部反馈', c.total || 0],
    ['submitted', '📩 待审核', c.submitted || 0],
    ['github_queued', '🚀 GitHub 开发中', c.github_queued || 0],
    ['released_pending_confirm', '🎉 待用户确认', c.released_pending_confirm || 0],
    ['closed_confirmed', '✅ 已结单', c.closed || 0],
    ['merged', '🔗 已合并', c.merged || 0],
    ['deferred', '⏳ 延迟开发', c.deferred || 0],
    ['wontfix', '🚫 暂不开发', c.wontfix || 0],
  ];
  const activeFilter = document.getElementById('status-filter').value;
  document.getElementById('kpi-grid').innerHTML = kpis.map(([k, lbl, val]) =>
    '<div class="kpi' + (activeFilter === k ? ' active' : '') + '" onclick="document.getElementById(\\'status-filter\\').value=\\'' + k + '\\';renderList()"><small>' + lbl + '</small><strong>' + val + '</strong></div>'
  ).join('');
  renderList();
}

function renderList() {
  const q = (document.getElementById('search-input').value || '').trim().toLowerCase();
  const st = document.getElementById('status-filter').value;
  document.querySelectorAll('#kpi-grid .kpi').forEach((el, idx) => {
    const keys = ['all', 'submitted', 'github_queued', 'released_pending_confirm', 'closed_confirmed', 'merged', 'deferred', 'wontfix'];
    el.classList.toggle('active', keys[idx] === st);
  });
  const list = allItems.filter(it => {
    if (st === 'closed_confirmed') {
      if (it.status !== 'closed_confirmed' && it.status !== 'closed_auto_timeout') return false;
    } else if (st !== 'all' && it.status !== st) return false;
    if (q && !(it.title + it.raw_text + it.user_name + it.id + it.github_issue_number).toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('list-summary').textContent = '共显示 ' + list.length + ' / ' + allItems.length + ' 条反馈';
  const mergeOpts = allItems.filter(x => x.status === 'github_queued' || x.status === 'submitted')
    .map(x => '<option value="' + esc(x.id) + '">' + esc(x.title.slice(0, 26)) + (x.github_issue_number ? ' (#' + x.github_issue_number + ')' : '') + '</option>').join('');

  document.getElementById('fb-list').innerHTML = list.length ? list.map(it => {
    const dt = new Date(it.created_at).toLocaleString();
    const atts = (it.attachments || []).map(a => {
      const isImg = (a.type || '').startsWith('image/');
      return isImg
        ? '<a class="att-thumb" href="javascript:void(0)" onclick="openLightbox(\\'' + esc(a.dataUrl) + '\\')"><img src="' + esc(a.dataUrl) + '" /><span>' + esc(a.name) + '</span></a>'
        : '<a class="att-thumb" href="' + esc(a.dataUrl) + '" download="' + esc(a.name) + '">📎 ' + esc(a.name) + '</a>';
    }).join('');
    const ghBadge = it.github_issue_number
      ? '<a class="badge" style="color:#9ef0c0;text-decoration:none;" href="' + esc(it.github_issue_url) + '" target="_blank">🐙 GitHub #' + it.github_issue_number + ' (user feedback) ↗</a>'
      : '';
    const autoCloseInfo = it.status === 'released_pending_confirm' && it.auto_close_at
      ? '<span class="badge" style="color:#93c5fd;">⏰ 自动关单倒计时至 ' + new Date(it.auto_close_at).toLocaleString() + '</span>'
      : '';
    const isClosed = ['closed_confirmed', 'closed_auto_timeout', 'merged', 'wontfix'].includes(it.status);
    let actionHtml = '';
    if (it.status === 'submitted' || it.status === 'deferred') {
      actionHtml =
        '<input id="note-' + esc(it.id) + '" placeholder="填写给用户的处理说明 / 版本号…" style="flex:1;min-width:180px;font-size:12.5px;" />' +
        '<button type="button" class="primary" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'approve_github\\',this)">🚀 确认并推 GitHub</button>' +
        '<select id="merge-' + esc(it.id) + '" style="max-width:170px;font-size:12px;"><option value="">合并目标…</option>' + mergeOpts + '</select>' +
        '<button type="button" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'merge\\',this)">🔗 合并</button>' +
        (it.status !== 'deferred' ? '<button type="button" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'defer\\',this)">⏳ 延迟开发</button>' : '') +
        '<button type="button" class="danger" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'wontfix\\',this)">🚫 不开发</button>';
    } else if (it.status === 'github_queued') {
      actionHtml =
        '<span class="done-pill">✅ 已推 GitHub' + (it.github_issue_number ? ' #' + it.github_issue_number : '') + ' · 开发中</span>' +
        '<input id="note-' + esc(it.id) + '" placeholder="填写发布版本号与更新说明（如 v1.5.8）…" style="flex:1;min-width:180px;font-size:12.5px;" />' +
        '<button type="button" class="gold" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'mark_released\\',this)">📦 标记已发布·通知确认</button>' +
        '<button type="button" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'defer\\',this)">⏳ 延迟</button>';
    } else if (it.status === 'released_pending_confirm') {
      actionHtml =
        '<span class="done-pill" style="color:#93c5fd;border-color:rgba(147,197,253,0.45);background:rgba(37,99,235,0.18);">🎉 已发布 ' + esc(it.release_version || '') + ' · 等待用户确认（72h 自动关单）</span>' +
        '<input id="note-' + esc(it.id) + '" placeholder="补充发版说明（可选）…" style="flex:1;min-width:160px;font-size:12.5px;" />' +
        '<button type="button" class="gold" onclick="doAdminAction(\\'' + esc(it.id) + '\\',\\'mark_released\\',this)">🔔 再次提醒用户</button>';
    } else {
      actionHtml =
        '<span class="done-pill" style="opacity:0.85;">' + (STATUS_LABELS[it.status] || esc(it.status)) + (it.release_version ? ' · ' + esc(it.release_version) : '') + '</span>' +
        '<span style="font-size:12px;color:var(--muted);">该反馈单已完成闭环处理</span>';
    }
    return '<div class="fb-card' + (isClosed ? ' is-done' : '') + '" data-fb-id="' + esc(it.id) + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">' +
        '<div>' +
          '<strong style="font-size:16px;color:#fae6bd;">' + esc(it.title) + '</strong>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:3px;">提交人：' + esc(it.user_name) + ' (' + esc(it.user_id) + ') · 版本 ' + esc(it.app_version) + ' · 页面 ' + esc(it.current_tab) + ' · ' + dt + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
          '<span class="badge">' + esc(it.category) + '</span>' +
          '<span class="badge">' + esc(it.priority) + '</span>' +
          '<span class="badge st-' + esc(it.status) + '">' + (STATUS_LABELS[it.status] || esc(it.status)) + '</span>' +
          ghBadge + autoCloseInfo +
        '</div>' +
      '</div>' +
      '<div style="font-size:13px;color:#e3ece6;background:rgba(0,0,0,0.22);padding:10px 12px;border-radius:10px;white-space:pre-wrap;">' + esc(it.structured_requirement || it.raw_text) + '</div>' +
      (atts ? '<div class="att-strip">' + atts + '</div>' : '') +
      (it.admin_note ? '<div style="font-size:12px;color:var(--gold);">📝 运营备注：' + esc(it.admin_note) + '</div>' : '') +
      '<div class="actions-bar">' + actionHtml + '</div>' +
    '</div>';
  }).join('') : '<div style="text-align:center;color:var(--muted);padding:48px;">暂无该状态下的用户反馈</div>';
}

function openLightbox(src) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox').hidden = false;
}

async function doAdminAction(id, action, btnEl) {
  const admin_note = (document.getElementById('note-' + id)?.value || '').trim();
  const payload = { action, admin_note };
  if (action === 'merge') {
    const target_id = document.getElementById('merge-' + id)?.value || '';
    if (!target_id) { toast('请先在下拉框选择要合并的目标反馈单'); return; }
    payload.target_id = target_id;
  }
  if (action === 'mark_released') {
    payload.release_version = admin_note.startsWith('v') ? admin_note.split(' ')[0] : 'v1.5.8';
    payload.release_notes = admin_note || '已完成开发并发布上线';
  }
  const cardEl = btnEl ? btnEl.closest('.fb-card') : document.querySelector('[data-fb-id="' + id + '"]');
  const origText = btnEl ? btnEl.textContent : '';
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = action === 'approve_github' ? '⏳ 推送 GitHub 中…' : '⏳ 处理中…';
  }
  if (cardEl) cardEl.classList.add('is-busy');
  try {
    const res = await (await fetch(API_BASE + '/api/admin/feedback/' + encodeURIComponent(id) + '/action', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-token': adminToken },
      body: JSON.stringify(payload)
    })).json();
    if (!res.ok) {
      toast('操作失败：' + (res.error || '未知错误'));
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = origText; }
      if (cardEl) cardEl.classList.remove('is-busy');
      return;
    }
    toast('✅ 操作成功：' + (STATUS_LABELS[res.status] || res.status) + (res.github_issue_number ? ' (GitHub #' + res.github_issue_number + ')' : '') + ' · 列表已更新并通知用户！');
    await loadAdminFeedback();
  } catch (err) {
    toast('网络异常：' + String(err));
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = origText; }
    if (cardEl) cardEl.classList.remove('is-busy');
  }
}

async function runSweep() {
  const res = await (await fetch(API_BASE + '/api/feedback/auto-close-sweep', {
    method: 'POST', headers: { 'x-admin-token': adminToken }
  })).json();
  toast('⏰ 3 天超时巡检完成：自动关闭 ' + (res.swept_count || 0) + ' 条反馈并已通知用户');
  loadAdminFeedback();
}

if (adminToken) enterDashboard();
</script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
