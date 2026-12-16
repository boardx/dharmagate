import assert from 'node:assert/strict';
import test from 'node:test';
import {attach} from '../ops/r179-public-release/main.mjs';

function createSyntheticWorker() {
  return attach({
    async fetch(request) {
      const {pathname} = new URL(request.url);
      if (pathname === '/zh/library') {
        return new Response(
          '<!doctype html><html><head><style nonce="m2-nonce">body{margin:0}</style></head><body><main><h1>资料库</h1></main></body></html>',
          {
            status: 200,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'content-security-policy': "default-src 'none'; style-src 'nonce-m2-nonce'; script-src 'none'",
            },
          },
        );
      }
      if (pathname === '/admin') {
        return new Response('<!doctype html><html><head></head><body><main>Admin</main></body></html>', {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8'},
        });
      }
      return new Response('ok', {status: 200, headers: {'content-type': 'text/plain'}});
    },
  });
}

test('main.mjs M2 wiring serves /api/capabilities and /api/model-routing/resolve with zero-exfil invariants', async () => {
  const worker = createSyntheticWorker();

  const capRes = await worker.fetch(new Request('https://dharmagate.us/api/capabilities'), {}, {});
  assert.equal(capRes.status, 200);
  const capJson = await capRes.json();
  assert.equal(capJson.ok, true);
  assert.equal(capJson.catalogCount, 8);

  const routeRes = await worker.fetch(
    new Request('https://dharmagate.us/api/model-routing/resolve', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        slot: 'tts',
        installedModels: [],
        policy: {is_offline: true, privacy_lock: true, allow_cloud_fallback: false},
      }),
    }),
    {},
    {},
  );
  assert.equal(routeRes.status, 200);
  const routeJson = await routeRes.json();
  assert.equal(routeJson.ok, true);
  assert.equal(routeJson.decision.exfiltrates_to_cloud, false);
  assert.equal(routeJson.decision.target, 'blocked_install_required');
  assert.equal(routeJson.decision.required_model_id, 'qwen3-tts-0.6b-customvoice');
});

test('main.mjs M2 wiring injects Wen-Si-Xiu strip on /zh/library with CSP nonce and skips /admin', async () => {
  const worker = createSyntheticWorker();

  const libRes = await worker.fetch(new Request('https://dharmagate.us/zh/library'), {}, {});
  assert.equal(libRes.status, 200);
  const libHtml = await libRes.text();
  assert.ok(libHtml.includes('data-dg-wsx'));
  assert.ok(libHtml.includes('<style nonce="m2-nonce">'));

  const cssRes = await worker.fetch(new Request('https://dharmagate.us/_dharmagate/ux/wen-si-xiu.css'), {}, {});
  assert.equal(cssRes.status, 200);
  assert.match(cssRes.headers.get('content-type') || '', /text\/css/i);

  const adminRes = await worker.fetch(new Request('https://dharmagate.us/admin'), {}, {});
  assert.equal(adminRes.status, 200);
  const adminHtml = await adminRes.text();
  assert.ok(!adminHtml.includes('data-dg-wsx'), '/admin must never be injected');
});
