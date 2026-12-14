import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createDesktopHandler, isExternalUrl, isLocalUrl, origin} from '../src/server.mjs';

const desktop = dirname(dirname(fileURLToPath(import.meta.url)));
const executable = process.platform === 'win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const helper = join(desktop, 'native-bin', executable);
const request = (path,init={}) => new Request(origin+path,{
  ...init,headers:{accept:'text/html',...init.headers},
});
const handle = createDesktopHandler(helper);

test('local app dispatches shared offline practice and Earth routes', async()=>{
  const paths = ['/','/practice/timer','/practice/history','/practice/chant','/practice/sounds',
    '/monastery/earth','/monastery/earth/sites/DG-28/campus?destination=m9','/zh/library'];
  for(const path of paths){
    const response = await handle(request(path));
    assert.equal(response.status,200,path);
    assert.match(response.headers.get('content-type'),/^text\/html/);
    assert.ok((await response.text()).length>100,path);
  }
  const canvasPage = await (await handle(request(paths[6]))).text();
  assert.match(canvasPage,/campus-canvas/);
  const geometry = await handle(request('/monastery/earth/sites/DG-28/campus/walk.js?destination=m9'));
  assert.equal(geometry.status,200);
  assert.match(geometry.headers.get('content-type'),/javascript/);
  assert.ok((await geometry.text()).includes("campus-canvas"), "Shared walk script targets its canvas");
  assert.equal((await handle(request('/desktop/workspace.css',{method:'HEAD'}))).body,null);
});

test('unavailable online routes keep navigation local and have no live fallback request', async()=>{
  const response = await handle(request('/zh/login'));
  assert.equal(response.status,404);
  const body = await response.text();
  assert.match(body,/在浏览器打开在线对应页/);
  assert.match(body,/https:\/\/dharmagate\.us\/zh\/login/);
  assert.equal((await handle(request('/practice/timer',{method:'POST'}))).status,405);
  assert.equal((await handle(new Request('dharmagate://other/'))).status,403);
  for(const external of ['https://dharmagate.us','https://whc.unesco.org/'])assert.ok(isExternalUrl(external));
  for(const invalid of ['file:///tmp/secret','http://localhost','https://a:b@dharmagate.us','javascript:alert(1)']){
    assert.equal(isLocalUrl(invalid),false);
    assert.equal(isExternalUrl(invalid),false);
  }
  assert.equal(isLocalUrl('dharmagate://app@other/'),false);
  assert.equal(isLocalUrl('dharmagate://user@app/'),false);
});

test('Round 1 regressions: shell CSS, SVG size, films, videos, /zh redirect, steward fallback', async()=>{
  const navCss = await handle(request('/_dharmagate/navigation/style.css'));
  assert.equal(navCss.status, 200);
  assert.match(navCss.headers.get('content-type'), /^text\/css/);

  const zhPractice = await (await handle(request('/zh/practice'))).text();
  assert.match(zhPractice, /<svg class="logo" width="28" height="32"/);

  for (const r of ['/zh', '/zh/', '/en', '/en/']) {
    const res = await handle(request(r));
    assert.equal(res.status, 302, r);
    assert.equal(res.headers.get('location'), origin + '/');
  }

  for (const r of ['/films', '/videos', '/monastery/earth/sites/DG-01/steward?lang=zh']) {
    const res = await handle(request(r));
    assert.equal(res.status, 200, r);
    assert.match(res.headers.get('content-type'), /^text\/html/);
  }
});

test('Rust search finds the matching bilingual catalogue record without HTML injection', async()=>{
  assert.ok(existsSync(helper),'Build the Rust helper with npm run build:native');
  const found = await handle(request('/?q='+encodeURIComponent('峨眉山')));
  assert.match(await found.text(),/<li><a href="\/monastery\/earth\/sites\/DG-01"/);
  const english = await handle(request('/?q=Nalanda'));
  assert.match(await english.text(),/<li><a href="\/monastery\/earth\/sites\/DG-28"/);
  const escaped = await handle(request('/?q='+encodeURIComponent('<script>')));
  const html = await escaped.text();
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>/);
});
