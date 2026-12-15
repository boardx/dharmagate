/**
 * Site-wide Xuanzang Edition Branding (盛唐敦煌五正色 · 大慈恩翻经院审美)
 * Applies harmoniously across all public DharmaGate HTML pages while respecting night themes and strict CSPs.
 */
export const XUANZANG_SITE_CSS_PATH = '/_dharmagate/brand/xuanzang-site.css';

const EXCLUDED_PREFIXES = ['/admin', '/api/', '/auth-v2/', '/_next/', '/_dharmagate/', '/zh/login', '/en/login', '/login'];
const INTERNAL_HEADERS = ['rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-action'];

export const XUANZANG_SITE_CSS = `
/* DharmaGate Xuanzang Edition · Site-Wide Branding */
:root{
  --dg-xz-paper:#f6f1e6;
  --dg-xz-surface:#fffdf8;
  --dg-xz-ink:#1f302b;
  --dg-xz-muted:#5f6961;
  --dg-xz-line:#dad3c4;
  --dg-xz-green:#2e4e42;
  --dg-xz-cinnabar:#9e5232;
  --dg-xz-gold:#b2813f;
  --paper:#f6f1e6;
  --ink:#1f302b;
  --line:#dad3c4;
  --green:#2e4e42;
  --gold:#b2813f;
}
html:not([data-theme="night"]):not([data-rx-theme="night"]) body:not([data-theme="night"]):not([data-rx-theme="night"]){
  background-color:var(--dg-xz-paper);
  color:var(--dg-xz-ink);
}
/* Reading experience (/explore, /canon) · Xuanzang Five-Color Day & Night */
body[data-reading-experience]:not([data-rx-theme="white"]):not([data-rx-theme="night"]){
  --rx-paper:#f6f1e6;
  --rx-surface:#fffdf8;
  --rx-ink:#1f302b;
  --rx-muted:#5f6961;
  --rx-line:#dad3c4;
  --rx-wash:#eee7d8;
  --rx-accent:#9e5232;
  background:var(--rx-paper);
  color:var(--rx-ink);
}
body[data-reading-experience][data-rx-theme="white"]{
  --rx-ink:#1f302b;
  --rx-muted:#5f6961;
  --rx-line:#e2ddd2;
  --rx-wash:#f4f0e6;
  --rx-accent:#9e5232;
}
body[data-reading-experience][data-rx-theme="night"]{
  --rx-paper:#16221d;
  --rx-surface:#1e2d27;
  --rx-ink:#f1ece0;
  --rx-muted:#b8c2b7;
  --rx-line:#3d4f46;
  --rx-wash:#273931;
  --rx-accent:#d8a65c;
  --paper:#16221d;
  --surface:#1e2d27;
  --card:#1e2d27;
  --ink:#f1ece0;
  --muted:#b8c2b7;
  --line:#3d4f46;
  --wash:#273931;
  --accent:#d8a65c;
  background:var(--rx-paper);
  color:var(--rx-ink);
}
body[data-reading-experience] :focus-visible{
  outline:3px solid #9e5232;
  outline-offset:4px;
}
body[data-reading-experience][data-rx-theme="night"] :focus-visible{
  outline-color:#d8a65c;
}
header[data-dg-unified-nav]{
  --dg-nav-paper:#f6f1e6;
  --dg-nav-ink:#1f302b;
  --dg-nav-muted:#5a635b;
  --dg-nav-line:#dad3c4;
  --dg-nav-active:#2e4e42;
  --dg-nav-focus:#9e5232;
  border-top:3px solid #2e4e42;
}
header[data-dg-unified-nav] .dg-brand small{
  color:#9e5232;
  letter-spacing:.16em;
}
header[data-dg-unified-nav] .dg-explore{
  border-color:#c6bead;
  background:rgba(255,253,248,.76);
}
header[data-dg-unified-nav] .dg-explore:hover{
  border-color:#2e4e42;
  background:#ece5d6;
}
html:not([data-theme="night"]):not([data-rx-theme="night"]) :is(a,button,input,textarea,select,summary):focus-visible{
  outline-color:#9e5232;
}
`;

export function xuanzangSiteCssResponse(method = 'GET') {
  return new Response(method === 'HEAD' ? null : XUANZANG_SITE_CSS, {
    status: 200,
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}

function shouldEnhancePath(pathname) {
  for (const prefix of EXCLUDED_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix)) return false;
  }
  return true;
}

export function injectXuanzangSiteBrand(html, csp = '') {
  if (typeof html !== 'string' || !html.includes('</head>')) return html;
  if (html.includes('DharmaGate Xuanzang Edition') || html.includes(XUANZANG_SITE_CSS_PATH)) return html;

  const nonceMatch = html.match(/<style\s+[^>]*nonce="([^"]+)"/i) || csp.match(/style-src[^;]*'nonce-([^']+)'/i);
  if (nonceMatch) {
    return html.replace('</head>', `<style nonce="${nonceMatch[1]}">${XUANZANG_SITE_CSS}</style></head>`);
  }

  const allowsSelfStyle = !csp || /style-src[^;]*(?:'self'|https:|\*)/i.test(csp) || (!/style-src/i.test(csp) && /default-src[^;]*(?:'self'|\*)/i.test(csp));
  if (allowsSelfStyle) {
    return html.replace('</head>', `<link rel="stylesheet" href="${XUANZANG_SITE_CSS_PATH}"></head>`);
  }

  if (/style-src[^;]*'unsafe-inline'/i.test(csp)) {
    return html.replace('</head>', `<style>${XUANZANG_SITE_CSS}</style></head>`);
  }

  return html;
}

export async function enhanceSiteWideBrandResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!['GET', 'HEAD'].includes(request.method)) return response;
  if (INTERNAL_HEADERS.some(h => request.headers.has(h))) return response;
  const {pathname} = new URL(request.url);
  if (!shouldEnhancePath(pathname)) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html/i.test(contentType)) return response;

  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'etag']) headers.delete(key);
  if (request.method === 'HEAD') {
    return new Response(null, {status: response.status, statusText: response.statusText, headers});
  }

  const original = await response.text();
  const csp = response.headers.get('content-security-policy') || '';
  const updated = injectXuanzangSiteBrand(original, csp);
  if (updated === original) {
    return new Response(original, {status: response.status, statusText: response.statusText, headers});
  }
  return new Response(updated, {status: response.status, statusText: response.statusText, headers});
}
