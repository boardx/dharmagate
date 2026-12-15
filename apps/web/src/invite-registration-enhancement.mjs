/**
 * Invite Registration Usability Enhancement (Round 1)
 * Improves /practice/chant?view=community#chant-invite-registration flow:
 * - Fixes brand casing (DharmaGate · 达摩之门) and applies Xuanzang parchment/malachite/cinnabar styling
 * - Adds 3-step visual guidance, clear input placeholders, live invite token parser/validator,
 *   one-click clipboard paste, prominent primary CTA, inline error/status feedback,
 *   direct return-to-login link, and auto-scroll/focus on #chant-invite-registration or ?invite=
 */
export const INVITE_UX_SCRIPT_PATH = '/_dharmagate/practice/invite-ux.js';

const CHANT_PATHS = new Set(['/practice/chant', '/practice/chant/']);

export const INVITE_UX_CSS = `
/* DharmaGate Invite Registration UX Enhancement (Round 1) */
#chant-invite-registration{
  position:relative;
  overflow:hidden;
  background:#fffdf8;
  border:1px solid #d5cebe;
  border-radius:16px;
  padding:26px 28px 24px;
  box-shadow:0 14px 36px rgba(31,48,43,.075);
  scroll-margin-top:24px;
}
#chant-invite-registration::before{
  content:"";
  position:absolute;
  inset:0 0 auto 0;
  height:3px;
  background:linear-gradient(90deg,#2e4e42 0%,#b2813f 52%,#9e5232 100%);
}
.dg-invite-eyebrow{
  display:inline-flex;
  align-items:center;
  gap:8px;
  padding:3px 10px;
  border-radius:5px;
  background:rgba(158,82,50,.09);
  border:1px solid rgba(158,82,50,.32);
  color:#9e5232;
  font:600 11.5px/1.3 "Songti SC","Noto Serif CJK SC",serif;
  letter-spacing:.14em;
  margin-bottom:10px;
}
#chant-invite-registration h3{
  font:500 24px/1.35 "Songti SC","Noto Serif CJK SC",Georgia,serif;
  color:#1f302b;
  margin:0 0 8px;
}
.dg-invite-steps{
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:8px;
  list-style:none;
  margin:14px 0 18px;
  padding:0;
}
.dg-invite-steps li{
  padding:9px 11px;
  border-radius:9px;
  background:#f6f1e6;
  border:1px solid #dfd8c9;
  color:#5c665e;
  font-size:12.5px;
  line-height:1.45;
}
.dg-invite-steps li[data-active="true"]{
  background:#eef3ec;
  border-color:#2e4e42;
  color:#1f302b;
  font-weight:550;
}
.dg-invite-steps li[data-done="true"]{
  background:#f8f0ea;
  border-color:rgba(158,82,50,.4);
  color:#6c3721;
}
#chant-register-form{
  display:flex;
  flex-direction:column;
  gap:14px;
}
#chant-register-form label{
  display:flex;
  flex-direction:column;
  gap:6px;
  font-size:13.5px;
  font-weight:550;
  color:#1f302b;
  margin:0;
}
.dg-invite-input-row{
  display:flex;
  gap:8px;
  align-items:stretch;
}
.dg-invite-input-row input{
  flex:1;
  min-width:0;
}
#chant-register-form input{
  width:100%;
  padding:12px 14px;
  border-radius:9px;
  border:1px solid #bdb5a4;
  background:#fff;
  color:#1f302b;
  font-size:14.5px;
}
#chant-register-form input:focus{
  outline:none;
  border-color:#2e4e42;
  box-shadow:0 0 0 3px rgba(46,78,66,.15);
}
#dg-invite-paste-btn{
  flex:none;
  padding:0 14px;
  border-radius:9px;
  border:1px solid #c6bead;
  background:#f6f1e6;
  color:#1f302b;
  font-size:13px;
  font-weight:550;
  cursor:pointer;
  white-space:nowrap;
}
#dg-invite-paste-btn:hover{
  background:#eae3d4;
  border-color:#2e4e42;
}
.dg-invite-hint{
  font-size:12px;
  font-weight:400;
  color:#636d65;
  margin-top:2px;
}
.dg-invite-hint[data-state="valid"]{
  color:#255841;
  font-weight:550;
}
.dg-invite-hint[data-state="invalid"]{
  color:#9e5232;
}
.dg-invite-actions{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:12px;
  margin-top:4px;
}
#chant-register-submit{
  min-height:46px;
  padding:11px 22px;
  border-radius:9px;
  border:1px solid #2e4e42;
  background:#2e4e42;
  color:#fff;
  font-size:15px;
  font-weight:550;
  letter-spacing:.04em;
  cursor:pointer;
  box-shadow:0 6px 16px rgba(46,78,66,.18);
  transition:background-color .16s ease,transform .12s ease;
}
#chant-register-submit:hover:not(:disabled){
  background:#1f3b31;
  transform:translateY(-1px);
}
#chant-register-submit:disabled{
  opacity:.65;
  cursor:wait;
}
.dg-invite-login-link{
  display:inline-flex;
  align-items:center;
  min-height:44px;
  padding:8px 14px;
  border-radius:9px;
  border:1px solid #d1c9b9;
  background:#faf7ef;
  color:#2e4e42;
  font-size:13.5px;
  text-decoration:none;
}
.dg-invite-login-link:hover{
  background:#efe9dc;
  border-color:#2e4e42;
}
#chant-register-status:not(:empty){
  margin:14px 0 0;
  padding:12px 14px;
  border-radius:9px;
  background:#eef3ec;
  border:1px solid #c3d3be;
  color:#1f302b;
  font-size:13.5px;
  line-height:1.6;
}
#chant-register-status[data-state="error"]:not(:empty){
  background:#fdf1ec;
  border-color:#e2bfb0;
  color:#7f3520;
}
@media(max-width:720px){
  #chant-invite-registration{padding:20px 18px}
  .dg-invite-steps{grid-template-columns:1fr}
  .dg-invite-actions{flex-direction:column;align-items:stretch}
  .dg-invite-login-link{justify-content:center}
}
`;

export const INVITE_UX_JS = `(function enhanceInviteRegistration(){
  if(window.__dgInviteUxMounted)return;
  window.__dgInviteUxMounted=true;
  var box=document.getElementById('chant-invite-registration');
  var form=document.getElementById('chant-register-form');
  var inviteInput=document.getElementById('chant-register-invite');
  var emailInput=document.getElementById('chant-register-email');
  var submitBtn=document.getElementById('chant-register-submit');
  var statusEl=document.getElementById('chant-register-status');
  if(!box||!form||!inviteInput||!emailInput||!submitBtn||!statusEl)return;

  inviteInput.setAttribute('placeholder','粘贴同修分享的邀请链接（含 #join=...）或 43 位邀请码');
  emailInput.setAttribute('placeholder','例如：you@example.com');

  function extractToken(raw){
    var s=String(raw||'').trim();
    if(!s)return '';
    if(s.includes('://')){
      try{
        var u=new URL(s);
        var fromHash=new URLSearchParams(u.hash.slice(1)).get('join');
        var fromQuery=u.searchParams.get('join')||u.searchParams.get('invite');
        s=(fromHash||fromQuery||'').trim();
      }catch{return '';}
    }
    return /^[A-Za-z0-9_-]{43}$/.test(s)?s:'';
  }

  // Support ?invite= or ?join= query params in addition to #join=
  try{
    var params=new URLSearchParams(location.search);
    var qToken=params.get('invite')||params.get('join')||'';
    if(qToken&&!inviteInput.value){
      inviteInput.value=qToken;
    }
  }catch{}

  // Wrap invite input with Paste button + live validation hint
  var inviteRow=document.createElement('div');
  inviteRow.className='dg-invite-input-row';
  inviteInput.parentNode.insertBefore(inviteRow,inviteInput);
  inviteRow.appendChild(inviteInput);

  if(navigator.clipboard&&typeof navigator.clipboard.readText==='function'){
    var pasteBtn=document.createElement('button');
    pasteBtn.type='button';
    pasteBtn.id='dg-invite-paste-btn';
    pasteBtn.textContent='粘贴';
    pasteBtn.addEventListener('click',function(){
      navigator.clipboard.readText().then(function(txt){
        if(txt){inviteInput.value=txt.trim();updateHint();emailInput.focus();}
      }).catch(function(){});
    });
    inviteRow.appendChild(pasteBtn);
  }

  var hint=document.createElement('span');
  hint.className='dg-invite-hint';
  hint.textContent='支持直接粘贴完整邀请链接，系统会自动提取其中的 43 位邀请码。';
  inviteRow.parentNode.appendChild(hint);

  // Wrap submit button + direct return-to-login button
  var actions=document.createElement('div');
  actions.className='dg-invite-actions';
  submitBtn.parentNode.insertBefore(actions,submitBtn);
  actions.appendChild(submitBtn);
  var loginLink=document.createElement('a');
  loginLink.className='dg-invite-login-link';
  loginLink.href='/zh/login';
  loginLink.textContent='已有账号？返回邮箱登录';
  actions.appendChild(loginLink);

  function setStep(step){
    box.querySelectorAll('.dg-invite-steps li').forEach(function(li,idx){
      li.removeAttribute('data-active');
      li.removeAttribute('data-done');
      var n=idx+1;
      if(n<step)li.setAttribute('data-done','true');
      else if(n===step)li.setAttribute('data-active','true');
    });
  }

  function updateHint(){
    var raw=inviteInput.value.trim();
    if(!raw){
      hint.setAttribute('data-state','idle');
      hint.textContent='支持直接粘贴完整邀请链接，系统会自动提取其中的 43 位邀请码。';
      return;
    }
    var tok=extractToken(raw);
    if(tok){
      hint.setAttribute('data-state','valid');
      hint.textContent='✓ 已识别有效 43 位邀请码，填写邮箱后即可申请验证邮件。';
      statusEl.removeAttribute('data-state');
    }else{
      hint.setAttribute('data-state','invalid');
      hint.textContent='尚未识别到 43 位邀请码，请核对是否完整复制了邀请链接（含 #join=...）。';
    }
  }

  inviteInput.addEventListener('input',updateHint);
  inviteInput.addEventListener('paste',function(){setTimeout(updateHint,10);});
  updateHint();

  // Provide immediate inline feedback on invalid submit before legacy handler exits silently to top banner
  form.addEventListener('submit',function(){
    var tok=extractToken(inviteInput.value);
    if(!tok){
      statusEl.setAttribute('data-state','error');
      statusEl.textContent='邀请链接或邀请码格式不正确：请完整粘贴同修分享的邀请链接（含 #join=...）或 43 位邀请码。';
      inviteInput.focus();
      return;
    }
    statusEl.removeAttribute('data-state');
    statusEl.textContent='正在提交邀请与邮箱校验，请稍候…';
  },true);

  if(typeof MutationObserver==='function'){
    new MutationObserver(function(){
      var txt=statusEl.textContent||'';
      if(txt.includes('申请已接收')){
        statusEl.removeAttribute('data-state');
        setStep(2);
      }
    }).observe(statusEl,{childList:true,characterData:true,subtree:true});
  }

  // Auto-scroll to invite card when arriving via #chant-invite-registration or #join=
  if(location.hash==='#chant-invite-registration'||location.hash.includes('join=')||location.search.includes('invite=')){
    setTimeout(function(){
      if(!box.hidden){
        box.scrollIntoView({behavior:'smooth',block:'center'});
        if(!inviteInput.value)inviteInput.focus({preventScroll:true});
        else emailInput.focus({preventScroll:true});
      }
    },180);
  }
})();`;

export function isChantPagePath(pathname = '') {
  return CHANT_PATHS.has(pathname);
}

export function inviteUxScriptResponse(method = 'GET') {
  return new Response(method === 'HEAD' ? null : INVITE_UX_JS, {
    status: 200,
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}

export function enhanceInviteRegistrationHtml(html) {
  if (typeof html !== 'string' || !html.includes('id="chant-invite-registration"')) return html;
  const nonceMatch = html.match(/<style\s+nonce="([^"]+)"/i);
  const nonceAttr = nonceMatch ? ` nonce="${nonceMatch[1]}"` : '';
  let out = html;

  // Fix brand casing & inject Xuanzang eyebrow + 3-step visual flow inside #chant-invite-registration
  out = out.replace(
    '<h3>受邀加入 Dharmagate</h3>',
    '<span class="dg-invite-eyebrow">大慈恩翻经院 · 受邀加入</span>' +
    '<h3>受邀加入 达摩之门 · DharmaGate</h3>' +
    '<ol class="dg-invite-steps" aria-label="受邀注册步骤">' +
      '<li data-active="true">1. 填入邀请码与邮箱</li>' +
      '<li>2. 查收 10 分钟验证邮件</li>' +
      '<li>3. 当前浏览器确认并入组</li>' +
    '</ol>',
  );

  if (!out.includes('DharmaGate Invite Registration UX Enhancement') && out.includes('</head>')) {
    out = out.replace('</head>', `<style${nonceAttr}>${INVITE_UX_CSS}</style></head>`);
  }

  if (!out.includes(INVITE_UX_SCRIPT_PATH) && out.includes('</body>')) {
    out = out.replace('</body>', `<script src="${INVITE_UX_SCRIPT_PATH}" defer></script></body>`);
  }

  return out;
}

export async function enhanceInviteRegistrationResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!['GET', 'HEAD'].includes(request.method)) return response;
  const {pathname} = new URL(request.url);
  if (!isChantPagePath(pathname)) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html/i.test(contentType)) return response;

  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'etag']) headers.delete(key);
  if (request.method === 'HEAD') {
    return new Response(null, {status: response.status, statusText: response.statusText, headers});
  }

  const originalHtml = await response.text();
  return new Response(enhanceInviteRegistrationHtml(originalHtml), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
