import assert from 'node:assert/strict';
import test from 'node:test';
import {createHuazangGuide} from '../src/earth/huazang-guide.mjs';

const app = createHuazangGuide();
const guide = 'https://local.invalid/monastery/earth/sites/DG-01/guide/huazang';
const baseReturn = '/preview/globe?site=DG-01&point=huazang&lang=en&scene=gate&stop=';
async function render(suffix) {
  const url = new URL(guide);
  url.searchParams.set('lang','en');
  url.searchParams.set('globeReturn',baseReturn + suffix);
  return (await app.fetch(new Request(url))).text();
}

test('guide return preserves the single public inside invitation', async () => {
  const html = await render('inside&room=huazang-preview');
  assert.match(html,/stop=inside&amp;room=huazang-preview"/);
  assert.match(html,/← Return to Huazang preview/);
});

test('unknown, duplicated and misplaced room ids fall back to the archive', async () => {
  for (const suffix of [
    'inside&room=other','inside&room=huazang-preview&room=huazang-preview',
    'outside&room=huazang-preview','inside&room=huazang-preview&redirect=elsewhere',
  ]) {
    const html = await render(suffix);
    assert.match(html,/← Return to Mount Emei/);
    assert.doesNotMatch(html,/← Return to Huazang preview/);
  }
});
