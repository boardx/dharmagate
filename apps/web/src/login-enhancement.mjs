import {BRAND_XUANZANG_GATE_WEBP_PATH} from './brand-monastery-art.mjs';

const LOGIN_PATHS = new Set(['/zh/login', '/zh/login/', '/en/login', '/en/login/', '/login', '/login/']);

/** Canonical DharmaGate archway + sutra-gold/ochre dot SVG mark (Xuanzang Edition). */
export const DHARMAGATE_CANONICAL_LOGO_SVG =
  '<svg class="dg-logo-mark" width="32" height="36" viewBox="0 0 40 46" fill="none" aria-hidden="true">' +
  '<path d="M5 40V21C5 11 12 5 20 2c8 3 15 9 15 19v19M12 40V23c0-7 3-12 8-15 5 3 8 8 8 15v17M20 16v24M2 40h36" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="20" cy="28" r="3.1" fill="#af8c4a"/>' +
  '</svg>';

const BRAND_HEADER_REPLACEMENT =
  `<a class="brand dg-brand-canonical" href="/" aria-label="达摩之门 DharmaGate 首页">${DHARMAGATE_CANONICAL_LOGO_SVG}<span class="dg-brand-text"><strong>达摩之门</strong><small>DHARMAGATE · 翻经求真</small></span></a>`;

const HERO_AND_PILLARS_HTML =
  `<figure class="dg-login-hero">` +
    `<img src="${BRAND_XUANZANG_GATE_WEBP_PATH}" alt="玄奘意境极简抽象盛唐石青水墨禅门与西域流沙插画" width="880" height="550" decoding="async">` +
    `<figcaption><span class="dg-hero-seal">西行渡门</span><span>远涉流沙，只为一句真义 · 今日入门，处处皆有卷页可征</span></figcaption>` +
  `</figure>` +
  `<div class="dg-login-pillars" aria-label="闻思修三慧修学空间">` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-seal dg-seal-wen" aria-hidden="true">闻</span>` +
      `<div><strong>经藏对勘</strong><span>大正藏原文与原句证据核验</span></div>` +
    `</div>` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-seal dg-seal-si" aria-hidden="true">思</span>` +
      `<div><strong>止观修持</strong><span>原版静坐计时、禅音与诵持</span></div>` +
    `</div>` +
    `<div class="dg-pillar">` +
      `<span class="dg-pillar-seal dg-seal-xiu" aria-hidden="true">修</span>` +
      `<div><strong>八十一道场</strong><span>3D 禅境建院与十方共修</span></div>` +
    `</div>` +
  `</div>`;

const CARD_BADGE_HTML =
  `<div class="dg-card-head-badge" aria-hidden="true">${DHARMAGATE_CANONICAL_LOGO_SVG.replace('width="32" height="36"', 'width="22" height="25"')}<span>大慈恩翻经验明 · 无密码直达</span></div>`;

const CARD_COLOPHON_HTML =
  `<p class="dg-card-colophon">不立繁密，凭信而入；一灯能破千年暗。</p>`;

const ENHANCED_LOGIN_CSS = `
/* DharmaGate Xuanzang Edition (盛唐敦煌五正色 · 大慈恩翻经院审美) */
:root{--paper:#f6f1e6;--ink:#1f302b;--muted:#636d65;--line:#dad3c4;--green:#2e4e42;--gold:#b2813f;--cinnabar:#9e5232}
body{background:radial-gradient(circle at 16% 8%,#fbf8f0 0%,#f6f1e6 52%,#ede5d5 100%);min-height:100vh;color:var(--ink)}
header{max-width:1180px;padding:18px 32px;border-bottom:1px solid var(--line)}
.brand.dg-brand-canonical{display:inline-flex;align-items:center;gap:12px;text-decoration:none;color:var(--ink)}
.brand.dg-brand-canonical .dg-logo-mark{display:block;flex:none;width:32px;height:36px;color:var(--ink)}
.brand.dg-brand-canonical .dg-brand-text{display:flex;flex-direction:column;line-height:1.15}
.brand.dg-brand-canonical .dg-brand-text strong{font:600 22px/1.15 "Songti SC","Noto Serif CJK SC",Georgia,serif;letter-spacing:.1em;color:var(--ink)}
.brand.dg-brand-canonical .dg-brand-text small{margin-top:3px;font:500 10px/1 system-ui,sans-serif;letter-spacing:.18em;color:var(--cinnabar)}
.home{display:inline-flex;align-items:center;gap:6px;padding:7px 15px;border:1px solid #c9c1b1;border-radius:999px;text-decoration:none;font-size:13.5px;color:var(--ink);background:rgba(255,253,247,.8);transition:background-color .16s ease,border-color .16s ease}
.home:hover{background:#ece6d8;border-color:var(--green)}
.layout{max-width:1160px;margin:32px auto 38px;padding:0 32px;display:grid;grid-template-columns:minmax(0,1.16fr) minmax(0,.88fr);gap:44px;align-items:start}
.intro{padding:4px 0}
.eyebrow{display:inline-flex;align-items:center;gap:9px;color:var(--cinnabar);font-size:12px;font-weight:600;letter-spacing:.22em}
.eyebrow::before{content:"";width:20px;height:1px;background:var(--cinnabar);display:inline-block}
h1{font-size:38px;line-height:1.28;letter-spacing:.05em;margin:10px 0 10px;color:var(--ink)}
h1 br{display:none}
.intro>p{max-width:520px;margin:0 0 18px;font-size:15px;color:var(--muted)}
.dg-login-hero{margin:0 0 16px;border-radius:14px;overflow:hidden;border:1px solid #d5cebe;background:#f5f0e4;box-shadow:0 12px 32px rgba(31,48,43,.07);position:relative}
.dg-login-hero img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:center center}
.dg-login-hero figcaption{padding:10px 16px;background:rgba(250,247,239,.94);border-top:1px solid #e1dacb;color:#3d4e46;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;letter-spacing:.04em}
.dg-hero-seal{display:inline-flex;align-items:center;padding:2px 9px;border-radius:4px;background:rgba(158,82,50,.09);border:1px solid rgba(158,82,50,.36);color:var(--cinnabar);font-family:"Songti SC",serif;font-size:11.5px;letter-spacing:.14em}
.dg-login-pillars{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 16px}
.dg-pillar{display:flex;align-items:flex-start;gap:10px;padding:11px 12px;border-radius:10px;background:rgba(255,253,247,.84);border:1px solid #ddd6c7;box-shadow:0 3px 12px rgba(31,48,43,.035)}
.dg-pillar-seal{flex:none;width:28px;height:28px;border-radius:6px;display:grid;place-items:center;font:600 14px/1 "Songti SC","Noto Serif CJK SC",serif;border:1px solid transparent}
.dg-seal-wen{background:rgba(158,82,50,.1);border-color:rgba(158,82,50,.34);color:var(--cinnabar)}
.dg-seal-si{background:rgba(46,78,66,.1);border-color:rgba(46,78,66,.32);color:var(--green)}
.dg-seal-xiu{background:rgba(178,129,63,.12);border-color:rgba(178,129,63,.38);color:#8d6228}
.dg-pillar strong{display:block;font-size:13px;font-weight:600;color:var(--ink);line-height:1.3}
.dg-pillar span{display:block;font-size:11.5px;color:var(--muted);line-height:1.45;margin-top:2px}
.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0 0;padding:0}
.steps li{margin:0;padding:11px 12px;border-radius:10px;background:rgba(255,253,247,.7);border:1px solid #dfd8c9;font-size:12.5px;line-height:1.5;gap:9px;align-items:center;transition:border-color .2s ease,background-color .2s ease}
.steps li:before{flex:0 0 24px;height:24px;line-height:22px;font-size:12px;font-weight:600;background:#fffdf8;border-color:#c2bba9;color:var(--green)}
.steps li[data-active="true"]{background:#eff3ec;border-color:var(--green);color:var(--ink)}
.steps li[data-active="true"]:before{background:var(--green);border-color:var(--green);color:#fff}
.steps li[data-done="true"]{background:#f8f0ea;border-color:rgba(158,82,50,.4)}
.steps li[data-done="true"]:before{background:var(--cinnabar);border-color:var(--cinnabar);color:#fff}
.card{background:#fffdf8;border:1px solid #d7cfbf;border-radius:16px;padding:30px 32px 26px;box-shadow:0 18px 46px rgba(31,48,43,.085),0 2px 6px rgba(31,48,43,.035);position:relative;overflow:hidden}
.card::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:linear-gradient(90deg,var(--green) 0%,var(--gold) 52%,var(--cinnabar) 100%)}
.card::after{content:"";position:absolute;inset:6px 0 auto 0;height:1px;background:rgba(178,129,63,.26)}
.dg-card-head-badge{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:6px;background:#f4efe2;border:1px solid #ddd4c2;color:var(--green);font-size:12px;font-weight:550;margin-bottom:14px}
.dg-card-head-badge .dg-logo-mark{width:18px;height:20px;color:var(--green)}
h2{font-size:28px;margin:0 0 6px;color:var(--ink)}
.subtle{margin:0;font-size:14px;color:var(--muted)}
label{margin:20px 0 7px;color:var(--ink)}
input{border:1px solid #bdb5a4;border-radius:9px;padding:13px 15px;background:#fff;transition:border-color .16s ease,box-shadow .16s ease}
input:focus{border-color:var(--green);box-shadow:0 0 0 3px rgba(46,78,66,.14)}
button{border-radius:9px;margin-top:16px;min-height:48px;font-size:15px;letter-spacing:.05em;background:var(--green);border-color:var(--green);box-shadow:0 6px 18px rgba(46,78,66,.18);transition:background-color .16s ease,transform .12s ease}
button:hover:not(:disabled){background:#1f3b31;transform:translateY(-1px)}
.status{border-radius:9px;margin:16px 0;font-size:13.5px;background:#f4f1e8;border-color:#dcd5c6}
.dg-card-colophon{margin:14px 0 0;padding-top:12px;border-top:1px dashed #dfd7c6;font:12.5px/1.6 "Songti SC","Noto Serif CJK SC",serif;letter-spacing:.08em;color:#7a6a55;text-align:center}
footer{padding:18px 32px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-top-color:var(--line)}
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
 * Pure HTML transform for /zh/login and /en/login (Xuanzang Edition).
 * Preserves the original passwordless /auth-v2/request script, form markup, and CSP nonce.
 */
export function enhanceLoginHtml(html) {
  if (typeof html !== 'string' || !html.includes('id="login"')) return html;
  const nonceMatch = html.match(/<style\s+nonce="([^"]+)"/i);
  const nonceAttr = nonceMatch ? ` nonce="${nonceMatch[1]}"` : '';

  let out = html;

  out = out.replace(
    /<a\s+class="brand"\s+href="\/"[^>]*>\s*<span\s+class="mark"[^>]*>[\s\S]*?<\/span>\s*达摩之门\s*<\/a>/i,
    BRAND_HEADER_REPLACEMENT,
  );

  // Direct jump to #chant-invite-registration card on /practice/chant?view=community
  out = out.replace(
    'href="/practice/chant?view=community"',
    'href="/practice/chant?view=community#chant-invite-registration"',
  );

  if (!out.includes('class="dg-login-hero"') && out.includes('<ol class="steps">')) {
    out = out.replace('<ol class="steps">', `${HERO_AND_PILLARS_HTML}<ol class="steps">`);
  }

  if (!out.includes('class="dg-card-head-badge"') && out.includes('<h2 id="login-title">')) {
    out = out.replace('<h2 id="login-title">', `${CARD_BADGE_HTML}<h2 id="login-title">`);
  }

  if (!out.includes('class="dg-card-colophon"') && out.includes('</section></main>')) {
    out = out.replace('</section></main>', `${CARD_COLOPHON_HTML}</section></main>`);
  }

  if (!out.includes('DharmaGate Xuanzang Edition') && out.includes('</head>')) {
    out = out.replace('</head>', `<style${nonceAttr}>${ENHANCED_LOGIN_CSS}</style></head>`);
  }

  if (!out.includes('syncLoginSteps') && out.includes('</body>')) {
    out = out.replace('</body>', `<script${nonceAttr}>${STEP_SYNC_SCRIPT}</script></body>`);
  }

  return out;
}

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
