import assert from 'node:assert/strict';
import test from 'node:test';
import {BRAND_XUANZANG_GATE_WEBP_PATH, brandMonasteryResponse} from '../src/brand-monastery-art.mjs';
import {DHARMAGATE_CANONICAL_LOGO_SVG, enhanceLoginHtml, enhanceLoginResponse} from '../src/login-enhancement.mjs';
import {attach} from '../ops/r179-public-release/main.mjs';

const SAMPLE_LOGIN_HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>登录 · 达摩之门</title><style nonce="test-nonce-123">body{margin:0}</style></head><body><header><a class="brand" href="/"><span class="mark" aria-hidden="true">门</span>达摩之门</a><a class="home" href="/">返回首页</a></header><main class="layout"><section class="intro" aria-labelledby="welcome"><span class="eyebrow">从一个问题，走近经典</span><h1 id="welcome">欢迎回到<br>达摩之门</h1><p>继续你的阅读与对话</p><ol class="steps"><li>填写已开通账户的邮箱。</li><li>在收件箱中找到验证邮件。</li><li>在当前浏览器打开链接，确认后登录。</li></ol></section><section class="card" aria-labelledby="login-title"><h2 id="login-title">邮箱登录</h2><form id="login"><input id="email" type="email"><button id="submit" type="submit">获取验证链接</button></form><p class="status" id="status" data-state="idle">提示</p></section></main><script nonce="test-nonce-123">fetch('/auth-v2/request',{method:'POST'})</script></body></html>`;

test('enhanceLoginHtml replaces outdated [门] mark with canonical archway SVG and injects illustrated hero + pillars', () => {
  const out = enhanceLoginHtml(SAMPLE_LOGIN_HTML);
  assert.ok(!out.includes('<span class="mark" aria-hidden="true">门</span>'), 'outdated square mark must be removed');
  assert.ok(out.includes(DHARMAGATE_CANONICAL_LOGO_SVG), 'canonical archway logo SVG must be present');
  assert.ok(out.includes('viewBox="0 0 40 46"'));
  assert.ok(out.includes('fill="#af8c4a"'));
  assert.ok(out.includes(`src="${BRAND_XUANZANG_GATE_WEBP_PATH}"`), 'xuanzang zen gate artwork must be embedded');
  assert.ok(out.includes('class="dg-login-pillars"'), 'feature pillars must be present');
  assert.ok(out.includes('class="dg-card-head-badge"'), 'card badge must be present');
  assert.ok(out.includes('<style nonce="test-nonce-123">'), 'injected style must reuse original CSP nonce');
  assert.ok(out.includes('<script nonce="test-nonce-123">(function syncLoginSteps()'), 'injected script must reuse original CSP nonce');
  assert.ok(out.includes("fetch('/auth-v2/request'"), 'original passwordless auth script must remain intact');
  assert.ok(!out.includes('type="password"'), 'login page must remain strictly passwordless');
});

test('enhanceLoginResponse updates CSP with img-src self while keeping strict directives', async () => {
  const req = new Request('https://dharmagate.us/zh/login', {method: 'GET'});
  const baseRes = new Response(SAMPLE_LOGIN_HTML, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; script-src 'nonce-test-nonce-123'; style-src 'nonce-test-nonce-123'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  });
  const res = await enhanceLoginResponse(req, baseRes);
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy') || '';
  assert.ok(csp.includes("img-src 'self' data:"));
  assert.ok(csp.includes("default-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("form-action 'none'"));
  const body = await res.text();
  assert.ok(body.includes(BRAND_XUANZANG_GATE_WEBP_PATH));
});

test('brandMonasteryResponse serves valid WebP artwork', async () => {
  const res = brandMonasteryResponse('GET');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/webp');
  const buf = new Uint8Array(await res.arrayBuffer());
  assert.ok(buf.byteLength > 10000);
  assert.equal(String.fromCharCode(...buf.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...buf.slice(8, 12)), 'WEBP');
});

test('r179 public worker serves monastery artwork and enhances /zh/login without touching other routes', async () => {
  const worker = attach({
    async fetch(req) {
      const {pathname} = new URL(req.url);
      if (pathname === '/zh/login') {
        return new Response(SAMPLE_LOGIN_HTML, {
          status: 200,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'content-security-policy': "default-src 'none'; style-src 'nonce-test-nonce-123'; script-src 'nonce-test-nonce-123'",
          },
        });
      }
      return new Response('ok', {status: 200, headers: {'content-type': 'text/plain'}});
    },
  });

  const artRes = await worker.fetch(new Request(`https://dharmagate.us${BRAND_XUANZANG_GATE_WEBP_PATH}`), {}, {});
  assert.equal(artRes.status, 200);
  assert.equal(artRes.headers.get('content-type'), 'image/webp');

  const loginRes = await worker.fetch(new Request('https://dharmagate.us/zh/login'), {}, {});
  assert.equal(loginRes.status, 200);
  const html = await loginRes.text();
  assert.ok(html.includes('dg-brand-canonical'));
  assert.ok(html.includes('dg-login-hero'));

  const otherRes = await worker.fetch(new Request('https://dharmagate.us/other'), {}, {});
  assert.equal(await otherRes.text(), 'ok');
});
