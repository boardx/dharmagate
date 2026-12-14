import assert from 'node:assert/strict';
import test from 'node:test';
import {TIMER_FULLSCREEN_SCRIPT_PATH, enhanceTimerHtml, timerFullscreenScriptResponse} from '../src/timer-fullscreen.mjs';
import {attach} from '../ops/r179-public-release/main.mjs';

const SAMPLE_TIMER_HTML = `<!doctype html><html><head><style nonce="t-nonce-1">body{margin:0}</style></head><body><main><button id="start">开始静坐</button><button id="end" hidden>结束本次</button></main><script type="module" src="/practice/client.js"></script></body></html>`;

test('enhanceTimerHtml injects nonce-matched fullscreen CSS and same-origin fullscreen script', () => {
  const out = enhanceTimerHtml(SAMPLE_TIMER_HTML);
  assert.ok(out.includes('<style nonce="t-nonce-1">'), 'must preserve CSP nonce');
  assert.ok(out.includes('#dg-fs-exit-btn'));
  assert.ok(out.includes(`<script src="${TIMER_FULLSCREEN_SCRIPT_PATH}" defer></script>`));
});

test('timerFullscreenScriptResponse serves valid JS with start/end fullscreen handlers', async () => {
  const res = timerFullscreenScriptResponse('GET');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8');
  const code = await res.text();
  assert.ok(code.includes('requestFullscreen'));
  assert.ok(code.includes('dg-timer-fullscreen'));
});

test('r179 worker serves timer-fullscreen.js and enhances /practice/timer', async () => {
  const worker = attach({
    async fetch(req) {
      const {pathname} = new URL(req.url);
      if (pathname === '/practice/timer') {
        return new Response(SAMPLE_TIMER_HTML, {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8'},
        });
      }
      return new Response('ok', {status: 200});
    },
  });

  const jsRes = await worker.fetch(new Request(`https://dharmagate.us${TIMER_FULLSCREEN_SCRIPT_PATH}`), {}, {});
  assert.equal(jsRes.status, 200);
  const pageRes = await worker.fetch(new Request('https://dharmagate.us/practice/timer'), {}, {});
  assert.equal(pageRes.status, 200);
  const html = await pageRes.text();
  assert.ok(html.includes(TIMER_FULLSCREEN_SCRIPT_PATH));
});
