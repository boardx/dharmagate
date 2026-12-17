import test from 'node:test';
import assert from 'node:assert/strict';
import { isZenSocialPath, renderZenSocialPage } from '../src/zen-social-page.mjs';

test('zen-social page matches /social and /zen-social routes with room code', async () => {
  assert.equal(isZenSocialPath('/social'), true);
  assert.equal(isZenSocialPath('/zen-social'), true);
  assert.equal(isZenSocialPath('/canon/zh'), false);

  const req = new Request('https://dharmagate.us/social?room=DG-12-9478');
  const resp = renderZenSocialPage(req);
  assert.equal(resp.status, 200);
  const html = await resp.text();
  assert.ok(html.includes('DG-12-9478'));
  assert.ok(html.includes('一起上香'));
  assert.ok(html.includes('同步打坐'));
  assert.ok(html.includes('玄奘小沙弥'));
});
