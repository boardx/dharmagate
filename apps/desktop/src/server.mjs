import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {createWebRuntime, sites} from '../runtime/web.mjs';

export const origin = 'dharmagate://app';
export const online = 'https://dharmagate.us';
const runtime = fileURLToPath(new URL('../runtime/', import.meta.url));
const run = promisify(execFile);
const byId = new Map(sites.map(site => [site.id, site]));
const research = JSON.parse(await readFile(join(runtime, 'practice-research.json'), 'utf8'));
const web = createWebRuntime(research);
const styles = await readFile(new URL('./workspace.css', import.meta.url), 'utf8');
const text = value => String(value).replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
const pageHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function page(request, status, title, content) {
  const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+text(title)+
    ' · DharmaGate</title><link rel="stylesheet" href="/desktop/workspace.css"></head><body>'+
    '<header><a class="brand" href="/">DharmaGate</a><nav aria-label="客户端导航"><a href="/practice/timer">修学</a>'+
    '<a href="/monastery/earth">道场</a><a href="'+online+'">打开在线站点</a></nav></header>'+
    '<main id="main">'+content+'</main></body></html>';
  return new Response(request.method==='HEAD'?null:html,{status,headers:pageHeaders});
}

function home(request, query, results, unavailable) {
  const search = '<form action="/" method="get" role="search"><label for="q">查找道场</label><div class="search">'+
    '<input id="q" name="q" type="search" maxlength="80" value="'+text(query)+'" placeholder="例如：峨眉山、Nalanda 或 DG-28">'+
    '<button type="submit">搜索</button></div></form>';
  const matches = query ? '<section class="matches" aria-labelledby="matches"><h2 id="matches">搜索结果</h2>'+
    (unavailable ? '<p>本地搜索暂不可用。可<a href="/monastery/earth?q='+encodeURIComponent(query)+'">在道场目录查找</a>。</p>' :
      (results.length ? '<ul>'+results.map(site=>'<li><a href="/monastery/earth/sites/'+site.id+'">'+text(site.name)+'</a>'+
        '<small>'+text(site.english)+'</small></li>').join('')+'</ul>' : '<p>没有找到符合条件的道场。</p>'))+'</section>' : '';
  return page(request, 200, '本地工作台',
    '<section class="hero"><div><h1>达摩之门</h1>'+
    '<p>在本机静坐、诵持和查阅道场。登录、同步与多人活动可在线访问。</p>'+search+'</div></section>'+matches+
    '<section class="workspace" aria-label="本地工具"><article><h2>修学</h2><p>使用计时、诵持与已随客户端提供的声音，查看本地练习记录。</p>'+
    '<a href="/practice/timer">打坐计时</a><a href="/practice/chant">诵持</a><a href="/practice/history">练习记录</a>'+
    '<a href="/practice/sounds">声音体验</a></article><article><h2>道场</h2><p>查阅双语道场档案、观察文字，并进入可用的三维步道。</p>'+
    '<a href="/monastery/earth">道场目录</a><a href="/monastery/earth/sites/DG-28/campus?destination=m9#stop-m9-court">那烂陀 M9</a>'+
    '</article></section>');
}

export function isLocalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol==='dharmagate:' && url.host==='app' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isExternalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol==='https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function createDesktopHandler(executable, catalogue=join(runtime,'places.tsv')) {
  return async request => {
    if (!isLocalUrl(request.url)) return new Response(null, {status: 403});
    if (!['GET','HEAD'].includes(request.method)) {
      return new Response(null, {status:405,headers:{allow:'GET, HEAD'}});
    }
    const url = new URL(request.url);
    if (url.pathname==='/desktop/workspace.css') {
      return new Response(request.method==='HEAD'?null:styles,{headers:{'content-type':'text/css; charset=utf-8'}});
    }
    if (url.pathname==='/') {
      const query = (url.searchParams.get('q') ?? '').trim().slice(0,80);
      if (!query || request.method==='HEAD') return home(request, query, [], false);
      try {
        const {stdout} = await run(executable, [catalogue,query],{
          timeout:1500,maxBuffer:4096,windowsHide:true,encoding:'utf8',
        });
        const results = stdout.split(/\r?\n/).map(id=>byId.get(id)).filter(Boolean);
        return home(request, query, results, false);
      } catch {
        return home(request, query, [], true);
      }
    }
    const response = await web.fetch(request, {}, {});
    if (response.status!==404 || !request.headers.get('accept')?.includes('text/html')) return response;
    if (response.body) await response.body.cancel();
    return page(request,404,'页面需在线访问','<h1>本地客户端没有此页面</h1><p><a href="/">返回工作台</a> · '+
      '<a href="'+online+'">在浏览器打开达摩之门</a></p>');
  };
}
