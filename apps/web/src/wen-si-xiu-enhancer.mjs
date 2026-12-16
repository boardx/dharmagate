/**
 * DharmaGate M2 CSP-Safe Wen-Si-Xiu HTML & CSS Response Enhancer
 * Zero-dependency, idempotent enhancer ready to wire into apps/web/src/main.mjs.
 */
import {
  WEN_SI_XIU_CSS,
  WEN_SI_XIU_STYLE_PATH,
  escapeHtml,
  renderWenSiXiuStrip,
} from './wen-si-xiu-ux.mjs';

export { WEN_SI_XIU_STYLE_PATH };

const EXCLUDED_PREFIXES = Object.freeze([
  '/admin',
  '/api/',
  '/auth-v2/',
  '/_next/',
  '/_dharmagate/',
  '/zh/login',
  '/en/login',
  '/login',
  '/practice/timer',
  '/practice/chant',
  '/zh/practice/timer',
  '/zh/practice/chant',
  '/en/practice/timer',
  '/en/practice/chant',
]);

const TARGET_PREFIXES = Object.freeze([
  '/zh/library',
  '/zh/practice',
  '/explore',
  '/canon/zh',
  '/films',
  '/videos',
  '/zh/articles',
  '/whitepaper',
  '/monastery',
]);

const INTERNAL_HEADERS = Object.freeze([
  'rsc',
  'next-router-state-tree',
  'next-router-prefetch',
  'next-router-segment-prefetch',
  'next-action',
]);

/**
 * Determine whether a pathname belongs to the public Wen-Si-Xiu HTML enhancement surface.
 */
export function shouldEnhanceWenSiXiuPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return false;
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const lower = normalized.toLowerCase();

  for (const prefix of EXCLUDED_PREFIXES) {
    const cleanPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
    if (lower === prefix || lower.startsWith(cleanPrefix)) {
      return false;
    }
  }

  for (const target of TARGET_PREFIXES) {
    if (lower === target || lower.startsWith(`${target}/`)) {
      return true;
    }
  }
  if (lower === '/whitepaper.html') return true;
  return false;
}

/**
 * Serve the scoped Wen-Si-Xiu stylesheet for GET/HEAD requests.
 */
export function wenSiXiuCssResponse(method = 'GET') {
  return new Response(method === 'HEAD' ? null : WEN_SI_XIU_CSS, {
    status: 200,
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}

function injectWenSiXiuStyle(html, csp = '') {
  if (!html.includes('</head>')) return html;
  if (html.includes(WEN_SI_XIU_STYLE_PATH) || html.includes('DharmaGate Wen-Si-Xiu UX Strip')) {
    return html;
  }

  const nonceMatch =
    html.match(/<style\s+[^>]*nonce="([A-Za-z0-9+/=_-]+)"/i) ||
    csp.match(/style-src[^;]*'nonce-([A-Za-z0-9+/=_-]+)'/i);
  if (nonceMatch) {
    const safeNonce = escapeHtml(nonceMatch[1]);
    return html.replace('</head>', () => `<style nonce="${safeNonce}">${WEN_SI_XIU_CSS}</style></head>`);
  }

  const allowsSelfStyle =
    !csp ||
    /style-src[^;]*(?:'self'|https:|\*)/i.test(csp) ||
    (!/style-src/i.test(csp) && /default-src[^;]*(?:'self'|\*)/i.test(csp));
  if (allowsSelfStyle) {
    return html.replace('</head>', () => `<link rel="stylesheet" href="${WEN_SI_XIU_STYLE_PATH}"></head>`);
  }

  if (/style-src[^;]*'unsafe-inline'/i.test(csp)) {
    return html.replace('</head>', () => `<style>${WEN_SI_XIU_CSS}</style></head>`);
  }

  return html;
}

/**
 * Idempotently inject CSP-compliant Wen-Si-Xiu CSS and the「闻 · 思 · 修」strip right after `<main...>`.
 */
export function enhanceWenSiXiuHtml(
  html,
  { pathname = '/', search = '', csp = '', status = { online: true, degraded: false } } = {},
) {
  if (typeof html !== 'string' || !html) return html;
  if (html.includes('data-dg-wsx')) return html;

  const mainTagPattern = /<main(?:\s[^>]*)?>/i;
  if (!mainTagPattern.test(html)) return html;

  const activeRoute = `${typeof pathname === 'string' ? pathname : '/'}${typeof search === 'string' ? search : ''}`;
  const strip = renderWenSiXiuStrip({
    activeRoute,
    surface: 'web',
    status,
  });

  let updated = injectWenSiXiuStyle(html, typeof csp === 'string' ? csp : '');
  updated = updated.replace(mainTagPattern, (openTag) => `${openTag}${strip}`);
  return updated;
}

/**
 * Enhance an HTTP Response for eligible public Wen-Si-Xiu HTML routes.
 */
export async function enhanceWenSiXiuResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!request || !['GET', 'HEAD'].includes(request.method)) return response;
  if (INTERNAL_HEADERS.some((h) => request.headers?.has?.(h))) return response;

  let parsedUrl;
  try {
    parsedUrl = new URL(request.url);
  } catch {
    return response;
  }

  if (!shouldEnhanceWenSiXiuPath(parsedUrl.pathname)) return response;

  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html/i.test(contentType)) return response;

  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'etag']) {
    headers.delete(key);
  }

  if (request.method === 'HEAD') {
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const original = await response.text();
  const csp = response.headers.get('content-security-policy') || '';
  const updated = enhanceWenSiXiuHtml(original, {
    pathname: parsedUrl.pathname,
    search: parsedUrl.search,
    csp,
  });

  return new Response(updated, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
