export const builderPath='/monastery/earth/build';
export const builderScript=builderPath+'/editor.js';

const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function builderPage(site) {
  const siteId=site?.id??'';
  const map='/monastery/earth/globe'+(siteId?'?site='+encodeURIComponent(siteId):'');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>道场建造 · DharmaGate</title>
<style>
:root{color-scheme:dark;background:#15201d;color:#f3eee1;font:16px/1.55 "PingFang SC","Microsoft YaHei",system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}a{color:#dddeaa;text-underline-offset:.2em}button,select,input{font:inherit;color:inherit;min-height:44px;background:#263832;border:1px solid #607467;border-radius:6px;padding:6px 10px;min-width:0}
button{cursor:pointer}button:disabled{cursor:default;opacity:.5}button:hover:enabled{border-color:#e2c680}button:focus-visible,a:focus-visible,select:focus-visible,input:focus-visible,canvas:focus-visible{outline:3px solid #e9cb82;outline-offset:3px}
header{display:flex;gap:20px;align-items:center;padding:14px clamp(16px,3.5vw,52px);background:#1a2924;border-bottom:1px solid #3c5147}
header strong{letter-spacing:.04em}main{max-width:1550px;margin:auto;padding:20px clamp(12px,3.5vw,52px)}
h1{margin:0;font:600 clamp(25px,3vw,40px)/1.2 Georgia,serif}h2{font-size:1rem;margin:12px 0 6px}p{margin:6px 0;color:#d1dbcf}small{color:#d1dbcf}label{display:block;font-weight:600;margin-top:8px}select{width:100%;margin:4px 0}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,340px);gap:14px;margin-top:14px;align-items:start}
.stage,.panel{border:1px solid #4f6157;border-radius:10px;background:#1c2b26;min-width:0}.stage{overflow:hidden}.panel{padding:14px}
.toolbar,.row{display:flex;align-items:center;flex-wrap:wrap;gap:7px}.toolbar{padding:8px 10px}.toolbar button[aria-pressed=true],.primary{background:#e6d09a;border-color:#e6d09a;color:#142720;font-weight:700}
#view{height:clamp(390px,66vh,790px);position:relative;background:#9aa899}canvas{display:block;width:100%;height:100%;touch-action:none}
#coordinates{position:absolute;right:8px;top:8px;background:#14281eef;color:#fff;padding:4px 9px;border-radius:4px;font:13px/1.6 ui-monospace,monospace;pointer-events:none}
#hint{padding:6px 11px;font-size:.9rem;min-height:40px}#message{min-height:1.6em;margin-top:8px;color:#fff1c9}.fields{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.fields input,.fields select{width:100%;margin:3px 0 0}
#movement{display:flex;flex-wrap:wrap;gap:5px;padding:0 10px 10px}#movement button{touch-action:none}#inventory{max-height:180px;overflow:auto;padding:0;margin:5px 0;list-style:none}#inventory button{width:100%;margin:2px 0;text-align:left}#inventory button[aria-pressed=true]{border-color:#e2c680;color:#f4dfae}hr{border:0;border-top:1px solid #4f6157;margin:12px 0}
#yard-invite-link,#share-link{width:100%;margin-top:6px}#yard-name,#yard-chat input{width:100%;margin-top:4px}
#yard-log{margin:8px 0;padding-left:24px;max-height:190px;overflow:auto;overflow-wrap:anywhere}
#yard-people{margin:6px 0;overflow-wrap:anywhere}
[hidden]{display:none!important}
@media(max-width:770px){.workspace{grid-template-columns:1fr}#view{height:clamp(295px,47svh,480px)}main{padding-top:12px}}
</style></head>
<body data-site="${escape(siteId)}"><header><strong>DharmaGate</strong><a href="${map}">返回地球地图</a></header>
<main><h1>道场建造</h1><p>${site?`${escape(site.label)} · `:''}在独立虚拟地块布置院落。</p>
<noscript><p>启用 JavaScript 后可使用建造器。</p></noscript>
<div class="workspace">
<section class="stage" aria-label="院落三维场景">
<div class="toolbar"><button id="edit-mode" aria-pressed="true">建造视角</button><button id="walk-mode" aria-pressed="false">第一人称</button><button id="reset-view">回到起点</button>
<button id="view-near" aria-label="放大到构件位置">放大</button><button id="view-far" aria-label="缩小视图">缩小</button>
<button id="lighting" aria-pressed="false">傍晚光线</button></div>
<div id="view"><output id="coordinates"></output></div>
<p id="hint">选择构件后点击场景定位，也可输入坐标。</p>
<div id="movement" hidden>
<button data-move="ArrowLeft">左转</button><button data-move="KeyW">前进</button><button data-move="KeyS">后退</button><button data-move="ArrowRight">右转</button>
</div></section>
<aside class="panel">
<label for="template">院落模板</label><select id="template"></select><small id="case"></small>
<div id="tools"><hr><label for="piece">构件</label><select id="piece"></select>
<div class="fields">
<label for="x">东西 X（米）<input type="number" id="x" step="1" required></label>
<label for="z">南北 Z（米）<input type="number" id="z" step="1" required></label>
<label for="turn">朝向<select id="turn"><option value="0">0°</option><option value="1">90°</option><option value="2">180°</option><option value="3">270°</option></select></label>
</div>
<div class="row"><button id="apply" class="primary">放置</button><button id="suggest">找空位</button><button id="remove" hidden>删除</button><button id="cancel" hidden>完成编辑</button></div>
<h2>已放置</h2><div class="row" aria-label="编辑历史"><button id="undo-edit" disabled>撤销</button><button id="redo-edit" disabled>重做</button></div><ul id="inventory"></ul><hr>
<div class="row"><button id="save">保存到本机</button><button id="share">生成参观链接</button></div>
<label id="share-row" for="share-link" hidden>只读参观链接<input id="share-link" readonly></label></div>
<details id="yard-account" hidden><summary>账号与朋友同游</summary>
<p id="yard-status" role="status"></p>
<a id="yard-login" href="/zh/login" target="_blank" rel="noopener noreferrer" hidden>登录 DharmaGate</a>
<div id="yard-cloud" hidden>
<div class="row"><button id="yard-cloud-save">保存到云端</button><button id="yard-cloud-load">载入云端</button></div>
<div class="row"><button id="yard-invite-create">创建同游邀请</button><button id="yard-invite-revoke" hidden>撤销邀请</button></div>
<div id="yard-invite-row" hidden>
<label for="yard-invite-link">邀请链接<input id="yard-invite-link" readonly></label>
<div class="row"><button type="button" id="yard-invite-copy">复制邀请链接</button>
<a id="yard-owner-enter" target="_blank" rel="noopener">进入同游院落</a></div></div>
</div>
<div id="yard-entry" hidden><label for="yard-name">同游昵称<input id="yard-name" maxlength="24" autocomplete="nickname"></label>
<button id="yard-join">进入同游</button></div>
<button type="button" id="yard-connect-cancel" hidden>取消连接</button>
<section id="yard-room" hidden aria-label="同游互动">
<h2>院落同游</h2><p id="yard-people" aria-live="polite"></p>
<div class="row"><button id="yard-wave">打招呼</button><button id="yard-circle-join" aria-pressed="false">加入静坐</button>
<button id="yard-circle-start" disabled>开始共坐</button><button id="yard-leave">离开同游</button></div>
<p id="yard-circle" role="status"></p>
<ol id="yard-log" role="log" aria-label="院落聊天和招呼"></ol>
<form id="yard-chat"><label for="yard-text">聊天消息<input id="yard-text" maxlength="240" required></label><button>发送</button></form>
</section></details>
<p id="message" role="status"></p>
</aside></div></main>
<script type="module" src="${builderScript}"></script></body></html>`;
}
