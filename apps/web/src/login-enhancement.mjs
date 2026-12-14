import {BRAND_MONASTERY_WEBP_PATH} from './brand-monastery-art.mjs';

const LOGIN_PATHS = new Set(['/zh/login', '/zh/login/', '/en/login', '/en/login/', '/login', '/login/']);

/** Canonical DharmaGate archway + gold-dot SVG mark (matches site-navigation.mjs & desktop client). */
export const DHARMAGATE_CANONICAL_LOGO_SVG =
  '<svg class="dg-logo-mark" width="32" height="36" viewBox="0 0 40 46" fill="none" aria-hidden="true">' +
  '<path d="M5 40V21C5 11 12 5 20 2c8 3 15 9 15 19v19M12 40V23c0-7 3-12 8-15 5 3 8 8 8 15v17M20 16v24M2 40h36" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="20" cy="28" r="3.1" fill="#af8c4a"/>' +
  '</svg>';

const BRAND_HEADER_REPLACEMENT =
  `<a class="brand dg-brand-canonical" href="/" aria-label="达摩之门 DharmaGate 首页">${DHARMAGATE_CANONICAL_LOGO_SVG}<span class="dg-brand-text"><strong>达摩之门</strong><small>DHARMAGATE</small></span></a>`;

const HERO_AND_PILLARS_HTML =
  `<figure class="dg-login-hero">` +
    `<img src="${BRAND_MONASTERY_WEBP_PATH}" alt="达摩之门古刹山门与青松石径水墨插画" width="760" height="506" decoding="async">` +
    `<figcaption><span class="dg-hero-seal">山门晨曦</span><span>一门深入 · 万法归源 · 让每一次求知都有出处</span></figcaption>` +
  `</figure>` +
  `<div class="dg-login-pillars" aria-label="核心修学空间">` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4z" stroke="currentColor" stroke-width="1.6"/><path d="M8 8h8M8 12h6" stroke="#a77d34" stroke-width="1.6" stroke-linecap="round"/></svg></span>` +
      `<div><strong>经藏精读</strong><span>大正藏原文与原句证据核验</span></div>` +
    `</div>` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6"/><path d="M12 7.5V12l3 2" stroke="#a77d34" stroke-width="1.6" stroke-linecap="round"/></svg></span>` +
      `<div><strong>静坐与念佛</strong><span>原版计时、禅音与诵持记录</span></div>` +
    `</div>` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 20V11c0-4.4 3.6-8 8-9 4.4 1 8 4.6 8 9v9M2 20h20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="14" r="2" fill="#a77d34"/></svg></span>` +
      `<div><strong>81 座数字道场</strong><span>3D 禅境建院与云端共修</span></div>` +
    `</div>` +
  `</div>`;

const CARD_BADGE_HTML =
  `<div class="dg-card-head-badge" aria-hidden="true">${DHARMAGATE_CANONICAL_LOGO_SVG.replace('width="32" height="36"', 'width="22" height="25"')}<span>无密码安全验证 · 邮箱直达</span></div>`;

const ENHANCED_LOGIN_CSS = `
/* DharmaGate Login Visual & UX Enhancement (Rounds 1-8) */
body{background:radial-gradient(circle at 14% 10%,#fbf9f2 0%,#f5f3ec 48%,#ece9dd 100%);min-height:100vh}
header{max-width:1180px;padding:18px 32px;border-bottom:1px solid #d7dcd0}
.brand.dg-brand-canonical{display:inline-flex;align-items:center;gap:12px;text-decoration:none;color:var(--ink)}
.brand.dg-brand-canonical .dg-logo-mark{display:block;flex:none;width:32px;height:36px;color:var(--ink)}
.brand.dg-brand-canonical .dg-brand-text{display:flex;flex-direction:column;line-height:1.15}
.brand.dg-brand-canonical .dg-brand-text strong{font:600 22px/1.15 "Songti SC","Noto Serif CJK SC",Georgia,serif;letter-spacing:.08em;color:var(--ink)}
.brand.dg-brand-canonical .dg-brand-text small{margin-top:3px;font:500 10px/1 system-ui,sans-serif;letter-spacing:.22em;color:var(--muted)}
.home{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:1px solid #c6cfc0;border-radius:999px;text-decoration:none;font-size:13.5px;background:rgba(255,254,250,.75);transition:background-color .16s ease,border-color .16s ease}
.home:hover{background:#e9eee2;border-color:var(--green)}
.layout{max-width:1160px;margin:34px auto 40px;padding:0 32px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.88fr);gap:44px;align-items:start}
.intro{padding:4px 0}
.eyebrow{display:inline-flex;align-items:center;gap:8px;color:var(--gold);font-size:12px;font-weight:600;letter-spacing:.22em}
.eyebrow::before{content:"";width:18px;height:1px;background:var(--gold);display:inline-block}
h1{font-size:38px;line-height:1.28;letter-spacing:.04em;margin:10px 0 12px;color:var(--ink)}
h1 br{display:none}
.intro>p{max-width:520px;margin:0 0 18px;font-size:15px;color:var(--muted)}
.dg-login-hero{margin:0 0 18px;border-radius:16px;overflow:hidden;border:1px solid #d5dacb;background:#233c33;box-shadow:0 14px 36px rgba(35,60,51,.12);position:relative}
.dg-login-hero img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:center 46%}
.dg-login-hero figcaption{position:absolute;inset:auto 0 0 0;padding:28px 16px 12px;background:linear-gradient(180deg,rgba(20,34,27,0) 0%,rgba(20,34,27,.82) 72%,rgba(20,34,27,.92) 100%);color:#f6f3ea;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;letter-spacing:.04em}
.dg-hero-seal{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;background:rgba(175,140,74,.28);border:1px solid rgba(223,189,126,.65);color:#f3d79e;font-family:"Songti SC",serif;font-size:11.5px;letter-spacing:.12em}
.dg-login-pillars{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 18px}
.dg-pillar{display:flex;align-items:flex-start;gap:9px;padding:11px 12px;border-radius:12px;background:rgba(255,254,250,.82);border:1px solid #d9dfd1;box-shadow:0 4px 14px rgba(35,60,51,.04)}
.dg-pillar-icon{flex:none;width:30px;height:30px;border-radius:8px;background:#eef2e8;color:var(--green);display:grid;place-items:center;border:1px solid #d6dfd0}
.dg-pillar strong{display:block;font-size:13px;font-weight:600;color:var(--ink);line-height:1.3}
.dg-pillar span{display:block;font-size:11.5px;color:var(--muted);line-height:1.45;margin-top:2px}
.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0 0;padding:0}
.steps li{margin:0;padding:11px 12px;border-radius:11px;background:rgba(255,254,250,.68);border:1px solid #dde2d6;font-size:12.5px;line-height:1.5;gap:9px;align-items:center;transition:border-color .2s ease,background-color .2s ease}
.steps li:before{flex:0 0 24px;height:24px;line-height:22px;font-size:12px;font-weight:600;background:#fff;border-color:#b8c5b1}
.steps li[data-active="true"]{background:#eef4ea;border-color:var(--green);color:var(--ink)}
.steps li[data-active="true"]:before{background:var(--green);border-color:var(--green);color:#fff}
.steps li[data-done="true"]{background:#f4f7f0;border-color:#b5c7ae}
.steps li[data-done="true"]:before{background:#a77d34;border-color:#a77d34;color:#fff}
.card{background:#fffefa;border:1px solid #d5dbce;border-radius:20px;padding:30px 32px 28px;box-shadow:0 18px 48px rgba(35,60,51,.09),0 2px 6px rgba(35,60,51,.04);position:relative;overflow:hidden}
.card::before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,#2f5341 0%,#af8c4a 55%,#2f5341 100%)}
.dg-card-head-badge{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:#f2f5ed;border:1px solid #d8e0d0;color:var(--green);font-size:12px;font-weight:550;margin-bottom:14px}
.dg-card-head-badge .dg-logo-mark{width:18px;height:20px;color:var(--green)}
h2{font-size:28px;margin:0 0 6px;color:var(--ink)}
.subtle{margin:0;font-size:14px;color:var(--muted)}
label{margin:20px 0 7px;color:var(--ink)}
input{border:1px solid #b5c2b1;border-radius:10px;padding:13px 15px;background:#fff;transition:border-color .16s ease,box-shadow .16s ease}
input:focus{border-color:var(--green);box-shadow:0 0 0 3px rgba(52,87,69,.14)}
button{border-radius:10px;margin-top:16px;min-height:48px;font-size:15px;letter-spacing:.04em;box-shadow:0 6px 18px rgba(52,87,69,.18);transition:background-color .16s ease,transform .12s ease}
button:hover:not(:disabled){background:#244333;transform:translateY(-1px)}
.status{border-radius:10px;margin:16px 0;font-size:13.5px}
footer{padding:18px 32px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
footer[aria-label="运营入口"]{border-top:0;padding-top:0;padding-bottom:28px;font-size:12.5px}
footer[aria-label="运营入口"] p{margin:0}
@media(max-width:940px){
  .layout{grid-template-columns:1fr;gap:24px;margin:20px auto 32px;padding:0 20px}
  .dg-login-pillars{grid-template-columns:1fr}
  .steps{display:grid;grid-template-columns:1fr;gap:8px}
  .dg-login-hero img{aspect-ratio:16/9}
  h1{font-size:30px}
  .card{padding:24px 20px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const STEP_SYNC_SCRIPT = `(function syncLoginSteps(){
  var steps=document.querySelectorAll('.steps li');
  var status=document.getElementById('status');
  if(!steps.length||!status)return;
  function apply(){
    var st=status.getAttribute('data-state')||'idle';
    steps.forEach(function(li,idx){
      li.removeAttribute('data-active');
      li.removeAttribute('data-done');
      if(st==='accepted'){
        if(idx===0)li.setAttribute('data-done','true');
        if(idx===1)li.setAttribute('data-active','true');
      }else if(st==='pending'){
        if(idx===0)li.setAttribute('data-active','true');
      }else{
        if(idx===0)li.setAttribute('data-active','true');
      }
    });
  }
  apply();
  if(typeof MutationObserver==='function'){
    new MutationObserver(apply).observe(status,{attributes:true,attributeFilter:['data-state']});
  }
})();`;

export function isLoginPagePath(pathname = '') {
  return LOGIN_PATHS.has(pathname);
}

function updateCspForImages(csp) {
  if (!csp) return csp;
  if (/\bimg-src\b/i.test(csp)) return csp;
  return `${csp.replace(/;\s*$/, '')}; img-src 'self' data:`;
}

/**
 * Pure HTML transform for /zh/login and /en/login.
 * Preserves the original passwordless /auth-v2/request script, form markup, and CSP nonce.
 */
export function enhanceLoginHtml(html) {
  if (typeof html !== 'string' || !html.includes('id="login"')) return html;
  const nonceMatch = html.match(/<style\s+nonce="([^"]+)"/i);
  const nonceAttr = nonceMatch ? ` nonce="${nonceMatch[1]}"` : '';

  let out = html;

  // Round 1: Replace outdated square [门] logo with canonical DharmaGate archway SVG mark.
  out = out.replace(
    /<a\s+class="brand"\s+href="\/"[^>]*>\s*<span\s+class="mark"[^>]*>[\s\S]*?<\/span>\s*达摩之门\s*<\/a>/i,
    BRAND_HEADER_REPLACEMENT,
  );

  // Rounds 2-3: Inject monastery artwork + 3 illustrated feature pillars inside .intro right before <ol class="steps">.
  if (!out.includes('class="dg-login-hero"') && out.includes('<ol class="steps">')) {
    out = out.replace('<ol class="steps">', `${HERO_AND_PILLARS_HTML}<ol class="steps">`);
  }

  // Round 4: Add subtle brand badge at top of login card.
  if (!out.includes('class="dg-card-head-badge"') && out.includes('<h2 id="login-title">')) {
    out = out.replace('<h2 id="login-title">', `${CARD_BADGE_HTML}<h2 id="login-title">`);
  }

  // Round 5: Inject nonce-matched enhancement stylesheet before </head>.
  if (!out.includes('DharmaGate Login Visual & UX Enhancement') && out.includes('</head>')) {
    out = out.replace('</head>', `<style${nonceAttr}>${ENHANCED_LOGIN_CSS}</style></head>`);
  }

  // Round 4: Inject nonce-matched step-progress observer before </body>.
  if (!out.includes('syncLoginSteps') && out.includes('</body>')) {
    out = out.replace('</body>', `<script${nonceAttr}>${STEP_SYNC_SCRIPT}</script></body>`);
  }

  return out;
}

/**
 * Enhances GET/HEAD HTML responses for /zh/login & /en/login while keeping all auth headers,
 * cookies, status codes, and CSP protections intact.
 */
export async function enhanceLoginResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!['GET', 'HEAD'].includes(request.method)) return response;
  const {pathname} = new URL(request.url);
  if (!isLoginPagePath(pathname)) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html/i.test(contentType)) return response;

  const headers = new Headers(response.headers);
  const csp = headers.get('content-security-policy');
  if (csp) headers.set('content-security-policy', updateCspForImages(csp));
  for (const key of ['content-length', 'content-encoding', 'etag']) headers.delete(key);

  if (request.method === 'HEAD') {
    return new Response(null, {status: response.status, statusText: response.statusText, headers});
  }

  const originalHtml = await response.text();
  const enhancedHtml = enhanceLoginHtml(originalHtml);
  return new Response(enhancedHtml, {status: response.status, statusText: response.statusText, headers});
}
