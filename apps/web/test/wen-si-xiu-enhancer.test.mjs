import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WEN_SI_XIU_STYLE_PATH,
  shouldEnhanceWenSiXiuPath,
  wenSiXiuCssResponse,
  enhanceWenSiXiuHtml,
  enhanceWenSiXiuResponse,
} from '../src/wen-si-xiu-enhancer.mjs';

const SAMPLE_HTML = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>Test</title></head><body><header>Nav</header><main id="content" class="page"><h1>Title</h1></main></body></html>`;

test('wenSiXiuCssResponse serves CSS for GET and empty body for HEAD', async () => {
  assert.equal(WEN_SI_XIU_STYLE_PATH, '/_dharmagate/ux/wen-si-xiu.css');

  const getRes = wenSiXiuCssResponse('GET');
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
  assert.match(getRes.headers.get('cache-control') || '', /max-age=86400/);
  const css = await getRes.text();
  assert.match(css, /section\[data-dg-wsx\]/);

  const headRes = wenSiXiuCssResponse('HEAD');
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.equal(await headRes.text(), '');
});

test('shouldEnhanceWenSiXiuPath matches public spine routes and skips excluded paths', () => {
  const included = [
    '/zh/library',
    '/zh/library/',
    '/zh/practice',
    '/zh/practice/',
    '/explore',
    '/explore/',
    '/canon/zh',
    '/canon/zh/T08n0235',
    '/films',
    '/videos',
    '/zh/articles',
    '/zh/articles/xuanzang',
    '/whitepaper',
    '/whitepaper/',
    '/whitepaper.html',
    '/monastery',
    '/monastery/',
    '/monastery/earth',
  ];
  for (const p of included) {
    assert.equal(shouldEnhanceWenSiXiuPath(p), true, `expected included: ${p}`);
  }

  const excluded = [
    '/',
    '/admin',
    '/admin/dashboard',
    '/api/capabilities',
    '/auth-v2/session',
    '/zh/login',
    '/en/login',
    '/login',
    '/practice/timer',
    '/practice/chant',
    '/zh/practice/timer',
    '/zh/practice/chant',
    '/_next/static/chunk.js',
    '/_dharmagate/ux/wen-si-xiu.css',
  ];
  for (const p of excluded) {
    assert.equal(shouldEnhanceWenSiXiuPath(p), false, `expected excluded: ${p}`);
  }
});

test('enhanceWenSiXiuHtml injects strip right after <main...> with correct pillar', () => {
  const enhanced = enhanceWenSiXiuHtml(SAMPLE_HTML, {
    pathname: '/explore',
    search: '?kind=school',
    csp: "default-src 'self'",
  });

  assert.match(enhanced, /<link rel="stylesheet" href="\/_dharmagate\/ux\/wen-si-xiu\.css"><\/head>/);
  assert.match(enhanced, /<main id="content" class="page"><section class="dg-wsx" data-dg-wsx data-dg-wsx-pillar="wen"/);
  assert.match(enhanced, /闻 · 宗派导览/);
  assert.match(enhanced, /<h1>Title<\/h1><\/main>/);
});

test('enhanceWenSiXiuHtml respects CSP modes: nonce, self, unsafe-inline, and strict skip', () => {
  // 1. Nonce from CSP header
  const nonceFromCsp = enhanceWenSiXiuHtml(SAMPLE_HTML, {
    pathname: '/zh/library',
    csp: "default-src 'none'; style-src 'nonce-abc123XYZ'",
  });
  assert.match(nonceFromCsp, /<style nonce="abc123XYZ">[\s\S]*section\[data-dg-wsx\][\s\S]*<\/style><\/head>/);
  assert.doesNotMatch(nonceFromCsp, /<link rel="stylesheet"/);

  // 2. Nonce from existing HTML <style nonce="...">
  const htmlWithNonce = SAMPLE_HTML.replace('</head>', '<style nonce="htmlNonce99">.x{}</style></head>');
  const nonceFromHtml = enhanceWenSiXiuHtml(htmlWithNonce, {
    pathname: '/zh/practice',
    csp: "default-src 'none'; style-src 'strict-dynamic'",
  });
  assert.match(nonceFromHtml, /<style nonce="htmlNonce99">[\s\S]*section\[data-dg-wsx\][\s\S]*<\/style><\/head>/);

  // 3. 'self' or no CSP -> external link
  const noCsp = enhanceWenSiXiuHtml(SAMPLE_HTML, { pathname: '/monastery', csp: '' });
  assert.match(noCsp, /<link rel="stylesheet" href="\/_dharmagate\/ux\/wen-si-xiu\.css"><\/head>/);

  // 4. 'unsafe-inline' only -> inline <style>
  const unsafeInline = enhanceWenSiXiuHtml(SAMPLE_HTML, {
    pathname: '/whitepaper',
    csp: "default-src 'none'; style-src 'unsafe-inline'",
  });
  assert.match(unsafeInline, /<style>[\s\S]*section\[data-dg-wsx\][\s\S]*<\/style><\/head>/);
  assert.doesNotMatch(unsafeInline, /<link rel="stylesheet"/);

  // 5. Strict CSP forbidding all styles -> skips CSS tag safely, strip still has no inline styles
  const strictSkip = enhanceWenSiXiuHtml(SAMPLE_HTML, {
    pathname: '/films',
    csp: "default-src 'none'; style-src 'none'",
  });
  assert.doesNotMatch(strictSkip, /<style/i);
  assert.doesNotMatch(strictSkip, /<link rel="stylesheet"/i);
  assert.match(strictSkip, /data-dg-wsx-pillar="wen"/);
  assert.doesNotMatch(strictSkip, /\sstyle=/i);
});

test('enhanceWenSiXiuHtml is idempotent and skips HTML without <main>', () => {
  const once = enhanceWenSiXiuHtml(SAMPLE_HTML, { pathname: '/zh/library' });
  const twice = enhanceWenSiXiuHtml(once, { pathname: '/zh/library' });
  assert.equal(twice, once);
  assert.equal((twice.match(/data-dg-wsx-pillar=/g) || []).length, 1);
  assert.equal((twice.match(/\/_dharmagate\/ux\/wen-si-xiu\.css/g) || []).length, 1);

  const noMain = '<!doctype html><html><head></head><body><div>No main tag</div></body></html>';
  assert.equal(enhanceWenSiXiuHtml(noMain, { pathname: '/zh/library' }), noMain);
});

test('enhanceWenSiXiuResponse enhances eligible responses and skips excluded/internal/non-HTML', async () => {
  // Eligible target
  const req = new Request('https://dharmagate.us/zh/library/', { method: 'GET' });
  const res = new Response(SAMPLE_HTML, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-length': '123',
      etag: '"abc"',
    },
  });
  const out = await enhanceWenSiXiuResponse(req, res);
  assert.equal(out.status, 200);
  assert.equal(out.headers.get('content-length'), null);
  assert.equal(out.headers.get('etag'), null);
  const body = await out.text();
  assert.match(body, /data-dg-wsx-pillar="wen"/);

  // HEAD request
  const headReq = new Request('https://dharmagate.us/zh/practice', { method: 'HEAD' });
  const headRes = new Response(null, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', etag: '"h1"' },
  });
  const headOut = await enhanceWenSiXiuResponse(headReq, headRes);
  assert.equal(headOut.status, 200);
  assert.equal(headOut.headers.get('etag'), null);
  assert.equal(await headOut.text(), '');

  // Skipped paths
  for (const path of ['/admin', '/zh/login', '/en/login', '/practice/timer', '/practice/chant', '/api/capabilities']) {
    const r = new Request(`https://dharmagate.us${path}`);
    const orig = new Response(SAMPLE_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
    const skipped = await enhanceWenSiXiuResponse(r, orig);
    assert.equal(skipped, orig, `should skip ${path}`);
  }

  // Skipped RSC / Next internal headers
  for (const hdr of ['rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-action']) {
    const r = new Request('https://dharmagate.us/zh/library', { headers: { [hdr]: '1' } });
    const orig = new Response(SAMPLE_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
    const skipped = await enhanceWenSiXiuResponse(r, orig);
    assert.equal(skipped, orig, `should skip header ${hdr}`);
  }

  // Skipped non-200, non-HTML, POST
  const notFound = new Response(SAMPLE_HTML, { status: 404, headers: { 'content-type': 'text/html' } });
  assert.equal(await enhanceWenSiXiuResponse(new Request('https://dharmagate.us/zh/library'), notFound), notFound);

  const jsonRes = new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  assert.equal(await enhanceWenSiXiuResponse(new Request('https://dharmagate.us/zh/library'), jsonRes), jsonRes);

  const postReq = new Request('https://dharmagate.us/zh/library', { method: 'POST' });
  const postRes = new Response(SAMPLE_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
  assert.equal(await enhanceWenSiXiuResponse(postReq, postRes), postRes);
});

test('enhanceWenSiXiuHtml prevents XSS from untrusted query/status/nonce inputs', () => {
  const xss = `"><script>alert(1)</script><img src=x onerror="alert(2)">`;
  const enhanced = enhanceWenSiXiuHtml(SAMPLE_HTML, {
    pathname: '/explore',
    search: `?kind=school&q=${encodeURIComponent(xss)}`,
    csp: `style-src 'nonce-${xss}'`,
    status: { degraded: true, degradedReason: xss },
  });

  assert.doesNotMatch(enhanced, /<script/i);
  assert.doesNotMatch(enhanced, /<img/i);
  assert.doesNotMatch(enhanced, /<[^>]*\son[a-z]+\s*=/i);
  assert.match(enhanced, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});
