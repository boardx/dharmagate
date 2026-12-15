import assert from 'node:assert/strict';
import test from 'node:test';
import {INVITE_UX_SCRIPT_PATH, enhanceInviteRegistrationHtml, inviteUxScriptResponse} from '../src/invite-registration-enhancement.mjs';
import {XUANZANG_SITE_CSS_PATH, injectXuanzangSiteBrand, xuanzangSiteCssResponse} from '../src/xuanzang-site-brand.mjs';
import {enhanceLoginHtml} from '../src/login-enhancement.mjs';
import {attach} from '../ops/r179-public-release/main.mjs';

const SAMPLE_CHANT_HTML = `<!doctype html><html><head><style nonce="c-nonce-9">body{margin:0}</style></head><body><div id="chant-invite-registration" class="notice"><h3>受邀加入 Dharmagate</h3><p>说明</p><form id="chant-register-form"><label>邀请链接或邀请码<input id="chant-register-invite"></label><label>注册邮箱<input id="chant-register-email" type="email"></label><button id="chant-register-submit">凭邀请申请验证邮件</button></form><p id="chant-register-status"></p></div><script type="module" src="/practice/chant/client.js"></script></body></html>`;

test('enhanceInviteRegistrationHtml upgrades invite card title, 3-step guide, nonce CSS and same-origin UX script', () => {
  const out = enhanceInviteRegistrationHtml(SAMPLE_CHANT_HTML);
  assert.ok(!out.includes('<h3>受邀加入 Dharmagate</h3>'));
  assert.ok(out.includes('<h3>受邀加入 达摩之门 · DharmaGate</h3>'));
  assert.ok(out.includes('class="dg-invite-steps"'));
  assert.ok(out.includes('<style nonce="c-nonce-9">'));
  assert.ok(out.includes(`<script src="${INVITE_UX_SCRIPT_PATH}" defer></script>`));
});

test('inviteUxScriptResponse serves valid JS supporting clipboard paste, live 43-char token check and auto-scroll', async () => {
  const res = inviteUxScriptResponse('GET');
  assert.equal(res.status, 200);
  const js = await res.text();
  assert.ok(js.includes('dg-invite-paste-btn'));
  assert.ok(js.includes('scrollIntoView'));
  assert.ok(js.includes('已有账号？返回邮箱登录'));
});

test('login page links directly to #chant-invite-registration anchor', () => {
  const html = `<!doctype html><html><head><style nonce="n1"></style></head><body><form id="login"><a href="/practice/chant?view=community">受邀注册</a></form></body></html>`;
  const out = enhanceLoginHtml(html);
  assert.ok(out.includes('href="/practice/chant?view=community#chant-invite-registration"'));
});

test('injectXuanzangSiteBrand applies site-wide Xuanzang CSS respecting CSP nonce and stylesheet modes', () => {
  const withNonce = injectXuanzangSiteBrand('<html><head><style nonce="abc"></style></head><body></body></html>', "style-src 'nonce-abc'");
  assert.ok(withNonce.includes('<style nonce="abc">') && withNonce.includes('DharmaGate Xuanzang Edition'));

  const withSelf = injectXuanzangSiteBrand('<html><head></head><body></body></html>', "default-src 'self'");
  assert.ok(withSelf.includes(`<link rel="stylesheet" href="${XUANZANG_SITE_CSS_PATH}">`));
  assert.ok(withNonce.includes('--rx-paper:#f6f1e6'));
  assert.ok(withNonce.includes('--rx-accent:#9e5232'));
  assert.ok(withNonce.includes('data-rx-theme="night"'));
});

test('r179 worker serves site-wide Xuanzang CSS, invite UX JS, and enhances public HTML pages', async () => {
  const worker = attach({
    async fetch(req) {
      const {pathname} = new URL(req.url);
      if (pathname === '/practice/chant') {
        return new Response(SAMPLE_CHANT_HTML, {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'nonce-c-nonce-9'"},
        });
      }
      if (pathname === '/explore') {
        return new Response('<!doctype html><html><head></head><body><h1>Explore</h1></body></html>', {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8'},
        });
      }
      return new Response('ok', {status: 200});
    },
  });

  assert.equal((await worker.fetch(new Request(`https://dharmagate.us${XUANZANG_SITE_CSS_PATH}`), {}, {})).status, 200);
  assert.equal((await worker.fetch(new Request(`https://dharmagate.us${INVITE_UX_SCRIPT_PATH}`), {}, {})).status, 200);

  const chantHtml = await (await worker.fetch(new Request('https://dharmagate.us/practice/chant?view=community'), {}, {})).text();
  assert.ok(chantHtml.includes('受邀加入 达摩之门 · DharmaGate'));
  assert.ok(chantHtml.includes(INVITE_UX_SCRIPT_PATH));

  const exploreHtml = await (await worker.fetch(new Request('https://dharmagate.us/explore'), {}, {})).text();
  assert.ok(exploreHtml.includes(XUANZANG_SITE_CSS_PATH));
});
