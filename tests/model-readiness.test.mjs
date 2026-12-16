import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const shell = readFileSync(new URL('../crates/dharmagate-core/src/zen_shell.html', import.meta.url), 'utf8');
const start = shell.indexOf('let modelPollTimer = null');
const end = shell.indexOf('async function installLocalModel', start);
assert.ok(start >= 0 && end > start);

async function render(item) {
  const elements = {};
  const catalog = {items: [{id: 'test', ...item}], ready_count: 1, total_count: 1};
  const context = {
    document: {getElementById: id => elements[id] ??= {}},
    fetch: async () => ({json: async () => ({catalog})}),
    esc: String,
  };
  await vm.runInNewContext(shell.slice(start, end) + '\nloadLocalModels()', context);
  assert.equal(elements['nav-models-btn'].textContent, `本地模型 (${item.ready === true ? 1 : 0}/1)`);
  return elements['models-list'].innerHTML;
}

test('a legacy installed flag or a downloaded weight alone cannot imply readiness', async () => {
  for (const ready of [undefined, false]) {
    const html = await render({installed: true, ready});
    assert.doesNotMatch(html, /已就绪/);
    assert.match(html, /仅有权重/);
  }
});

test('a metadata-only URL does not offer a working installer', async () => {
  const html = await render({installed: false, ready: false, can_install: false});
  assert.match(html, /需完整模型包/);
  assert.doesNotMatch(html, /installLocalModel|已就绪/);
});

test('the badge reflects explicit readiness and supported installers remain available', async () => {
  assert.match(await render({installed: true, ready: true}), /已就绪/);
  assert.match(await render({installed: false, ready: false, can_install: true}), /installLocalModel/);
});

test('a cached voice list does not preserve stale readiness when files disappear', async () => {
  const select = {options: [{value: 'existing-voice'}]};
  let status;
  let ready = true;
  const context = vm.createContext({
    document: {getElementById: () => select},
    fetch: async () => ({json: async () => ({ready, voices: [{id: 'test'}]})}),
    setTtsStatus: message => { status = message; },
  });
  vm.runInContext(shell.slice(shell.indexOf('async function loadOfflineTtsVoices()'), shell.indexOf('function setTtsStatus(')), context);
  await context.loadOfflineTtsVoices();
  assert.match(status, /已就绪/);
  ready = false;
  await context.loadOfflineTtsVoices();
  assert.doesNotMatch(status, /已就绪/);
  assert.match(status, /检查/);
  assert.equal(select.options.length, 1);
});
