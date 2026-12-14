import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {createWebRuntime, firstBatch, localCatalogueEntries, sites} from '../runtime/web.mjs';

export const origin = 'dharmagate://app';
export const online = 'https://dharmagate.us';
const internalOrigin = 'https://dharmagate.local';
const runtime = fileURLToPath(new URL('../runtime/', import.meta.url));
const run = promisify(execFile);
const byId = new Map(sites.map(site => [site.id, site]));
const research = JSON.parse(await readFile(join(runtime, 'practice-research.json'), 'utf8'));
let researchArchive = {masters: [], records: []};
try {
  researchArchive = JSON.parse(await readFile(join(runtime, 'research-archive.json'), 'utf8'));
} catch {}
const allCatalogueEntries = [
  ...localCatalogueEntries,
  ...researchArchive.masters.map(m => ({
    id: `master:${m.id}`,
    kind: 'master',
    title: m.name,
    subtitle: `${m.tradition} · 文献 ${m.catalogueCount} · 影音 ${m.mediaCount}`,
    url: `/research/global20?person=${encodeURIComponent(m.id)}`,
    tags: [m.id, m.tradition, m.status].filter(Boolean).join(' '),
    summary: `近现代 20 人研究总目：${m.name}（${m.tradition}），收录文献 ${m.catalogueCount} 条、影音元数据 ${m.mediaCount} 条。`,
  })),
  ...researchArchive.records.map(r => ({
    id: r.id,
    kind: 'research',
    title: r.title,
    subtitle: [r.person, r.type, r.date, r.lang].filter(Boolean).join(' · '),
    url: `/research/global20?person=${encodeURIComponent(r.personId)}`,
    tags: [r.personId, r.person, r.type, r.lang].filter(Boolean).join(' '),
    summary: [r.person, r.type, r.rights].filter(Boolean).join(' · '),
  })),
];
const web = createWebRuntime(research);
const styles = await readFile(new URL('./workspace.css', import.meta.url), 'utf8');
const clientJs = await readFile(new URL('./desktop-client.js', import.meta.url), 'utf8');
const text = value => String(value).replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
const pageHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function page(request, status, title, content) {
  const currentPath = new URL(request.url).pathname;
  const navItems = [
    ['/search', '本地检索'],
    ['/zh/practice', '修学'],
    ['/monastery/earth', '道场'],
    ['/canon/zh', '典藏'],
    ['/films', '影视'],
    ['/videos', '视频100'],
    ['/local/records', '本机数据'],
    ['/local/notes', '笔记收藏'],
  ];
  const navHtml = navItems.map(([href, label]) => {
    const active = currentPath === href || (href !== '/' && currentPath.startsWith(href + '/'));
    return `<a href="${href}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('') + `<a href="${online}">在线站点</a>`;
  const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+text(title)+
    ' · DharmaGate</title><link rel="stylesheet" href="/desktop/workspace.css"></head><body>'+
    '<header><a class="brand" href="/">DharmaGate</a><nav aria-label="客户端导航">'+navHtml+'</nav></header>'+
    '<main id="main">'+content+'</main></body></html>';
  return new Response(request.method==='HEAD'?null:html,{status,headers:pageHeaders});
}

function home(request, query, results, unavailable, extraResults = [], summary = null) {
  const search = '<form action="/" method="get" role="search"><label for="q">全站本地检索（覆盖 81 道场 · 100 影视 · 100 视频 · 12 典藏，离线毫秒响应）</label><div class="search">'+
    '<input id="q" name="q" type="search" maxlength="80" value="'+text(query)+'" placeholder="例如：峨眉山、Nalanda、心经、一轮明月、DG-28">'+
    '<button type="submit">搜索</button></div></form>';
  const statsBar = summary ? `<section class="matches" aria-label="本机 SQLite 概览"><div class="stat-grid">`+
    `<div class="stat-card"><strong>${summary.sessions}</strong><span>本机修学记录（${summary.totalMinutes} 分钟）</span></div>`+
    `<div class="stat-card"><strong>${summary.visitedSites} / 81</strong><span>已参访道场</span></div>`+
    `<div class="stat-card"><strong>${summary.bookmarks}</strong><span>本地收藏</span></div>`+
    `<div class="stat-card"><strong>${summary.notes}</strong><span>修学笔记</span></div>`+
    `<div class="stat-card"><strong>${Object.values(summary.catalogueCounts || {}).reduce((a, b) => a + b, 0)}</strong><span>SQLite 本地索引</span></div>`+
    `</div></section>` : '';
  const kindLabels = {site: '道场', film: '影视', video: '视频', canon: '典藏'};
  const extraHtml = extraResults.length
    ? '<h3>影视、视频与典藏匹配（SQLite 本地索引）</h3><ul>' + extraResults.map(item =>
      `<li><span class="badge">${text(kindLabels[item.kind] || item.kind)}</span> <a href="${text(item.url)}">${text(item.title)}</a>`+
      `<small>${text(item.subtitle || item.summary)}</small></li>`).join('') + '</ul>'
    : '';
  const matches = query ? '<section class="matches" aria-labelledby="matches"><h2 id="matches">搜索结果</h2>'+
    (unavailable ? '<p>本地 Rust 道场搜索暂不可用。可<a href="/monastery/earth?q='+encodeURIComponent(query)+'">在道场目录查找</a>。</p>' :
      (results.length ? '<ul>'+results.map(site=>'<li><a href="/monastery/earth/sites/'+site.id+'">'+text(site.name)+'</a>'+
        '<small>'+text(site.english)+' · '+text(site.id)+'</small></li>').join('')+'</ul>' :
        (!extraResults.length ? '<p>没有找到符合条件的本地记录。</p>' : '')))+extraHtml+
    `<p><a href="/search?q=${encodeURIComponent(query)}">在高级本地检索页按分类筛选 →</a></p></section>` : '';
  return page(request, 200, '本地工作台',
    '<section class="hero"><div><h1>达摩之门</h1>'+
    '<p>离线优先的本地修学、典藏、影音与三维道场工作台。已本地化 293 条索引与本机 SQLite 持久化存储。</p>'+search+'</div></section>'+matches+statsBar+
    '<section class="workspace" aria-label="本地工具">'+
    '<article><h2>修学与静坐</h2><p>使用打坐计时、诵持计数、声音体验与本机 SQLite 练习记录，无需联网即可修学。</p>'+
    '<a href="/zh/practice">修学总览</a><a href="/practice/timer">打坐计时</a><a href="/practice/chant">诵持</a><a href="/local/records">本机数据中心</a><a href="/practice/sounds">声音体验</a></article>'+
    '<article><h2>三维道场与档案</h2><p>查阅 81 处双语道场档案、历史观察文字，并进入可用的三维步道。</p>'+
    '<a href="/monastery/earth">道场目录</a><a href="/monastery/visits">我的参访足迹</a><a href="/monastery/earth/sites/DG-28/campus?destination=m9#stop-m9-court">那烂陀 M9</a><a href="/monastery/earth/sites/DG-01/guide/baoguo">峨眉报国寺</a></article>'+
    '<article><h2>典藏、笔记与收藏</h2><p>离线浏览大正藏首批核对目录、近现代 20 人总目（909 条）与研究书库，随时记录修学笔记与收藏。</p>'+
    '<a href="/canon/zh">典藏目录</a><a href="/research/global20">近现代20人总目</a><a href="/zh/library">研究书库</a><a href="/local/notes">本机笔记与收藏</a><a href="/explore">传统与探索</a></article>'+
    '<article><h2>佛教影视与视频课</h2><p>离线检索 100 部佛教长片目录与 100 节精选佛学学习视频目录。</p>'+
    '<a href="/films">佛教影视 100</a><a href="/videos">视频精选 100</a><a href="/search">全站本地检索</a></article>'+
    '</section>');
}

function renderSearchPage(request, localDb, query, kind) {
  const kinds = [
    ['', '全部'], ['site', '道场 (81)'], ['film', '影视 (100)'], ['video', '视频 (100)'], ['canon', '典藏 (12)'], ['master', '近现代20人 (20)'], ['research', '研究文献 (889)'],
  ];
  const items = localDb
    ? localDb.searchCatalogue(query, kind, 50)
    : allCatalogueEntries.filter(e => (!kind || e.kind === kind) && (!query || (e.title + e.subtitle + e.tags + e.summary).toLowerCase().includes(query.toLowerCase()))).slice(0, 50);
  const tabs = kinds.map(([k, label]) =>
    `<a href="/search?q=${encodeURIComponent(query)}&kind=${encodeURIComponent(k)}"${k === kind ? ' aria-current="page"' : ''}>${label}</a>`).join(' ');
  const list = items.length
    ? '<ul>' + items.map(item =>
      `<li><a href="${text(item.url)}">${text(item.title)}</a> <small>${text(item.subtitle)}</small><p>${text(item.summary)}</p></li>`).join('') + '</ul>'
    : '<p>未找到匹配的本地记录，请尝试更换关键词。</p>';
  return page(request, 200, '本地全站检索',
    `<h1>本地全站检索</h1>`+
    `<form action="/search" method="get" role="search"><label for="sq">检索本地 SQLite 数据库（道场 / 影视 / 视频 / 典藏）</label>`+
    `<div class="search"><input id="sq" name="q" type="search" value="${text(query)}" placeholder="输入关键词，如：那烂陀、禅宗、心经、般若">`+
    `<input type="hidden" name="kind" value="${text(kind)}"><button type="submit">检索</button></div></form>`+
    `<nav aria-label="分类筛选" class="matches">${tabs}</nav>`+
    `<section class="matches"><h2>共 ${items.length} 条本地结果</h2>${list}</section>`);
}

function renderGlobal20Page(request, personId) {
  const masters = researchArchive.masters || [];
  const selected = personId ? masters.find(m => m.id === personId) : null;
  if (selected) {
    const recs = (researchArchive.records || []).filter(r => r.personId === selected.id);
    const list = recs.map(r =>
      `<li><span class="badge">${text(r.type)}</span> <strong>${text(r.title)}</strong>`+
      `<small>${text([r.date, r.lang, r.rights].filter(Boolean).join(' · '))}</small></li>`).join('');
    return page(request, 200, `${selected.name} · 近现代20人总目`,
      `<h1>${text(selected.name)}（${text(selected.id)}）</h1>`+
      `<p>传统与地区：${text(selected.tradition)} · 收录本地记录 ${recs.length} 条 · <a href="/research/global20">返回 20 人总览</a> · <a href="/local/notes">写研读笔记</a></p>`+
      `<section class="matches"><h2>文献与影音目录（离线 SQLite 已索引）</h2><ul>${list}</ul></section>`);
  }
  const cards = masters.map(m =>
    `<article><h2><a href="/research/global20?person=${encodeURIComponent(m.id)}">${text(m.name)}</a></h2>`+
    `<p>${text(m.tradition)}</p>`+
    `<small>${text(m.id)} · 文献 ${m.catalogueCount} 条 · 影音元数据 ${m.mediaCount} 条</small></article>`).join('');
  return page(request, 200, '近现代20人总目（本地离线库）',
    `<h1>近现代 20 人佛教研究总目录（本地离线库）</h1>`+
    `<p>共本地化 ${masters.length} 位近现代大德学者及 ${researchArchive.records.length} 条文献与影音目录，全部已写入本机 SQLite 支持毫秒级离线检索。</p>`+
    `<section class="workspace">${cards}</section>`);
}

function renderCanonPage(request, unit) {
  const selected = unit ? firstBatch.find(item => item.id === unit) : null;
  const detail = selected
    ? `<section class="matches"><h2>${text(selected.title)}（${text(selected.id)}）</h2>`+
      `<p>分类：${text(selected.category)} · 译者/作者：${text(selected.author)} · 卷数：${text(selected.extent)}</p>`+
      `<p>来源核验日期：${text(selected.sourceDate)} · 原始字节：${text(selected.sourceBytes)} · SHA-256：<code>${text(selected.rawSha256.slice(0, 16))}…</code></p>`+
      `<p><a href="${online}/canon/zh?unit=${encodeURIComponent(selected.id)}">在浏览器打开在线全文精读</a> · <a href="/canon/zh">返回目录</a></p></section>`
    : '';
  const rows = firstBatch.map(item =>
    `<li><a href="/canon/zh?unit=${encodeURIComponent(item.id)}">${text(item.title)}</a>`+
    `<small>${text(item.id)} · ${text(item.category)} · ${text(item.author)} · ${text(item.extent)}</small></li>`).join('');
  return page(request, 200, '本地典藏目录',
    `<h1>典藏与核对经目（本地离线索引）</h1>`+
    `<p>以下为已核对的大正藏首批本地索引记录（共 ${firstBatch.length} 部）。点击可查看来源元数据，或跳转在线站点精读全文。</p>`+
    detail + `<section class="matches"><h2>首批已核对经目</h2><ul>${rows}</ul></section>`);
}

function renderExplorePage(request) {
  return page(request, 200, '探索达摩之门',
    `<h1>探索与本地索引</h1>`+
    `<p>无需联网即可在本地探索佛教传统、81 处全球道场档案、200 部精选影视/视频与核对典藏目录。</p>`+
    `<section class="workspace">`+
    `<article><h2>全球道场与 3D 步道</h2><p>按地区与宗派探索 81 处双语道场。</p><a href="/monastery/earth">进入道场目录</a><a href="/monastery/earth/sites/DG-28/campus?destination=m9">那烂陀 M9 3D</a></article>`+
    `<article><h2>修学实践</h2><p>静坐计时、诵持、声音体验与本地练习记录。</p><a href="/zh/practice">修学总览</a><a href="/practice/timer">打坐计时</a></article>`+
    `<article><h2>典藏与研究书库</h2><p>已核对大正藏首批经目与研究档案入口。</p><a href="/canon/zh">典藏目录</a><a href="/zh/library">研究书库</a></article>`+
    `<article><h2>影视与视频课程</h2><p>100 部佛教长片 + 100 节佛学精选视频。</p><a href="/films">佛教影视 100</a><a href="/videos">视频精选 100</a></article>`+
    `</section>`);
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

function renderLocalRecordsPage(request) {
  return page(request, 200, '本机修学与数据库中心',
    `<div id="dg-local-records"><h1>本机修学记录与 SQLite 数据中心</h1>`+
    `<p>所有记录直接存储在您本机的 SQLite 数据库中，支持随时导出完整 JSON 备份或导入恢复。</p>`+
    `<div id="dg-records-summary" class="matches">正在加载本机数据库统计…</div>`+
    `<section class="matches"><h2>快速登记一次修学</h2>`+
    `<form id="dg-session-form" class="local-form">`+
    `<div class="form-row"><label>类型<select name="mode"><option value="timer">静坐</option><option value="chant">诵持</option><option value="sound">聆听</option><option value="reading">研读</option></select></label>`+
    `<label>主题<input name="title" placeholder="例如：早课静坐 / 心经七遍" maxlength="120"></label>`+
    `<label>时长（分钟）<input name="minutes" type="number" min="0" max="1440" value="20"></label>`+
    `<label>诵持遍数<input name="count" type="number" min="0" max="100000" value="0"></label></div>`+
    `<label>心得备注<textarea name="note" rows="2" placeholder="可选：记录今日观照或要点"></textarea></label>`+
    `<div class="form-actions"><button type="submit">保存到本机 SQLite</button>`+
    `<a class="btn-link" href="/api/local/export">导出完整 JSON 备份</a>`+
    `<label class="btn-link">导入恢复备份<input id="dg-import-file" type="file" accept="application/json" hidden></label></div>`+
    `<p id="dg-records-status" role="status" aria-live="polite"></p></form></section>`+
    `<section class="matches"><h2>最近本机记录</h2><div id="dg-records-list">加载中…</div></section>`+
    `</div><script src="/desktop/client.js" defer></script>`);
}

function renderLocalNotesPage(request) {
  return page(request, 200, '本机笔记与收藏',
    `<div id="dg-local-notes"><h1>本机修学笔记与收藏（SQLite）</h1>`+
    `<p id="dg-notes-status" role="status" aria-live="polite"></p>`+
    `<section class="workspace">`+
    `<article><h2>新建笔记</h2><form id="dg-note-form" class="local-form">`+
    `<label>关联类型<select name="refType"><option value="general">通用</option><option value="site">道场</option><option value="canon">典藏</option><option value="film">影视</option><option value="video">视频</option></select></label>`+
    `<label>标题 / 关联对象<input name="refTitle" placeholder="例如：那烂陀 M9 / 心经" maxlength="120"></label>`+
    `<label>编号（可选）<input name="refId" placeholder="例如：DG-28 或 T01n0008" maxlength="60"></label>`+
    `<label>笔记内容<textarea name="content" rows="4" required placeholder="输入您的阅读或参访笔记…"></textarea></label>`+
    `<button type="submit">保存笔记</button></form></article>`+
    `<article><h2>添加本地收藏</h2><form id="dg-bookmark-form" class="local-form">`+
    `<label>分类<select name="kind"><option value="site">道场</option><option value="canon">典藏</option><option value="film">影视</option><option value="video">视频</option><option value="page">页面</option></select></label>`+
    `<label>标题<input name="title" required placeholder="例如：峨眉山报国寺" maxlength="120"></label>`+
    `<label>本地路径<input name="url" required value="/monastery/earth/sites/DG-01" maxlength="300"></label>`+
    `<label>标签（空格分隔）<input name="tags" placeholder="例如：峨眉 3D 常用" maxlength="120"></label>`+
    `<button type="submit">加入收藏</button></form></article></section>`+
    `<section class="matches"><h2>我的笔记</h2><div id="dg-notes-list">加载中…</div></section>`+
    `<section class="matches"><h2>我的收藏</h2><div id="dg-bookmarks-list">加载中…</div></section>`+
    `</div><script src="/desktop/client.js" defer></script>`);
}

function renderVisitsPage(request, localDb) {
  const visits = localDb ? localDb.listVisits(100) : [];
  const rows = visits.length
    ? '<ul>' + visits.map(v => {
      const target = v.last_route || `/monastery/earth/sites/${v.site_id}`;
      return `<li><a href="${text(target)}">${text(v.site_name || v.site_id)}</a>`+
        `<small>${text(v.site_id)} · 参访 ${v.visit_count} 次 · 最近访问：${text(v.last_visited_at)}</small></li>`;
    }).join('') + '</ul>'
    : '<p>尚无本机参访记录。去<a href="/monastery/earth">道场目录</a>逛逛，系统会自动将您的足迹记录在本机 SQLite 中。</p>';
  return page(request, 200, '我的道场参访足迹',
    `<h1>我的道场参访足迹（本机 SQLite）</h1>`+
    `<p>共记录 ${visits.length} 处参访道场，仅保存在您的本机数据库中。</p>`+
    `<section class="matches">${rows}</section>`+
    `<p><a href="/monastery/earth">前往道场目录</a> · <a href="/">返回工作台</a></p>`);
}

async function fetchWebRuntime(request, url) {
  const internalUrl = internalOrigin + url.pathname + url.search;
  const headers = new Headers(request.headers);
  const proxied = new Request(internalUrl, {
    method: request.method,
    headers,
  });
  const response = await web.fetch(proxied, {}, {});
  const loc = response.headers.get('location');
  if (loc && loc.startsWith(internalOrigin)) {
    const fixedHeaders = new Headers(response.headers);
    fixedHeaders.set('location', origin + loc.slice(internalOrigin.length));
    return new Response(response.body, {status: response.status, headers: fixedHeaders});
  }
  return response;
}

const stewardRoute = /^\/monastery\/earth\/sites\/(DG-\d{2})\/steward\/?$/i;
const siteVisitRoute = /^\/monastery\/earth\/sites\/(DG-\d{2})(?:\/|$)/i;

export function createDesktopHandler(executable, catalogue=join(runtime,'places.tsv'), options={}) {
  const localApi = options.localApi;
  const localDb = options.localDb;
  if (localDb) {
    try {
      const counts = localDb.getSummary().catalogueCounts;
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      if (total < allCatalogueEntries.length) {
        localDb.seedCatalogue(allCatalogueEntries);
      }
    } catch {}
  }
  return async request => {
    if (!isLocalUrl(request.url)) return new Response(null, {status: 403});
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/local/')) {
      if (!localApi) {
        return new Response(JSON.stringify({ok: false, error: 'Local SQLite database unavailable'}), {
          status: 503,
          headers: {'content-type': 'application/json; charset=utf-8'},
        });
      }
      return localApi.fetch(request);
    }
    if (!['GET','HEAD'].includes(request.method)) {
      return new Response(null, {status:405,headers:{allow:'GET, HEAD'}});
    }
    if (localDb && request.method === 'GET') {
      const visitMatch = siteVisitRoute.exec(url.pathname);
      if (visitMatch) {
        const canonicalId = visitMatch[1].toUpperCase();
        if (visitMatch[1] !== canonicalId) {
          return new Response(null, {status: 302, headers: {location: origin + url.pathname.replace(visitMatch[1], canonicalId) + url.search}});
        }
        const site = byId.get(canonicalId);
        try { localDb.recordVisit(canonicalId, site?.name || canonicalId, url.pathname + url.search); } catch {}
      }
    }
    if (url.pathname==='/desktop/workspace.css') {
      return new Response(request.method==='HEAD'?null:styles,{headers:{'content-type':'text/css; charset=utf-8'}});
    }
    if (url.pathname==='/desktop/client.js') {
      return new Response(request.method==='HEAD'?null:clientJs,{headers:{'content-type':'text/javascript; charset=utf-8'}});
    }
    if (['/zh','/zh/','/en','/en/'].includes(url.pathname)) {
      return new Response(null, {status: 302, headers: {location: origin + '/'}});
    }
    if (url.pathname === '/local/records') return renderLocalRecordsPage(request);
    if (url.pathname === '/local/notes') return renderLocalNotesPage(request);
    if (['/canon/originals', '/canon/originals/'].includes(url.pathname)) {
      return new Response(null, {status: 302, headers: {location: origin + '/canon/zh'}});
    }
    if (['/zh/articles', '/zh/articles/', '/explore/research', '/explore/research/'].includes(url.pathname)) {
      return page(request, 200, '研究与文章导览',
        `<h1>研究档案与文章导览（本地入口）</h1>`+
        `<p>达摩之门本地客户端已内置大正藏首批核对经目、81 处全球道场档案与 200 项影音目录，完整长文研究报告可在在线站点查阅。</p>`+
        `<p><a href="/canon/zh">本地典藏目录</a> · <a href="/zh/library">典藏与书库</a> · <a href="/search">全站本地检索</a> · <a href="${online}${text(url.pathname)}">在浏览器打开在线文章页</a></p>`);
    }
    if (['/whitepaper', '/whitepaper/'].includes(url.pathname)) {
      return page(request, 200, '项目白皮书与许可说明',
        `<h1>达摩之门 · 本地优先与可核来源原则</h1>`+
        `<p>本客户端遵循「离线优先、本机数据自主、来源可核验」原则：修学记录、笔记与收藏保存在您的本机 SQLite 数据库中，不强制联网或上传云端。</p>`+
        `<p><a href="/local/records">查看本机 SQLite 数据中心</a> · <a href="${online}/whitepaper">在浏览器阅读完整白皮书</a></p>`);
    }
    if (['/chatrooms', '/chatrooms/'].includes(url.pathname)) {
      return page(request, 200, '共修讨论室（在线功能）',
        `<h1>多人共修与讨论室需要在线访问</h1>`+
        `<p>实时多人活动与讨论室依赖在线服务；离线状态下您可以继续使用本地修学计时、诵持与本机笔记。</p>`+
        `<p><a href="/local/notes">打开本机修学笔记</a> · <a href="/practice/timer">静坐计时</a> · <a href="${online}/chatrooms">在浏览器打开在线讨论室</a></p>`);
    }
    if (['/monastery', '/monastery/', '/monastery/earth/sites', '/monastery/earth/sites/'].includes(url.pathname)) {
      return new Response(null, {status: 302, headers: {location: origin + '/monastery/earth'}});
    }
    if (url.pathname === '/monastery/visits') {
      return renderVisitsPage(request, localDb);
    }
    if (url.pathname === '/preview/globe') {
      const siteId = (url.searchParams.get('site') ?? '').toUpperCase();
      const point = (url.searchParams.get('point') ?? '').toLowerCase();
      if (siteId === 'DG-01' && ['huazang', 'baoguo', 'wannian'].includes(point)) {
        return new Response(null, {status: 302, headers: {location: `${origin}/monastery/earth/sites/DG-01/guide/${point}`}});
      }
      if (/^DG-\d{2}$/.test(siteId) && byId.has(siteId)) {
        return new Response(null, {status: 302, headers: {location: `${origin}/monastery/earth/sites/${siteId}`}});
      }
      return new Response(null, {status: 302, headers: {location: `${origin}/monastery/earth`}});
    }
    if (url.pathname === '/search') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
      const kind = (url.searchParams.get('kind') ?? '').trim();
      return renderSearchPage(request, localDb, q, ['site','film','video','canon','master','research'].includes(kind) ? kind : '');
    }
    if (['/research/global20', '/research/global20/'].includes(url.pathname)) {
      return renderGlobal20Page(request, (url.searchParams.get('person') ?? '').trim());
    }
    if (['/canon', '/canon/', '/canon/zh', '/canon/zh/'].includes(url.pathname)) {
      return renderCanonPage(request, (url.searchParams.get('unit') ?? '').trim());
    }
    if (['/explore', '/explore/'].includes(url.pathname)) {
      return renderExplorePage(request);
    }
    const stewardMatch = stewardRoute.exec(url.pathname);
    if (stewardMatch) {
      const site = byId.get(stewardMatch[1]);
      const siteName = site ? `${site.name} (${site.english})` : stewardMatch[1];
      return page(request, 200, `道场维护 · ${siteName}`,
        `<h1>${text(siteName)} · 维护入口</h1>`+
        `<p>道场条目审核与在线维护需要连接主站账号；本地客户端可离线浏览该道场的完整档案与导览。</p>`+
        `<p><a href="/monastery/earth/sites/${text(stewardMatch[1])}">返回道场档案</a> · `+
        `<a href="/monastery/earth">道场目录</a> · `+
        `<a href="${online}${text(url.pathname + url.search)}">在浏览器打开在线维护页</a></p>`);
    }
    if (url.pathname==='/') {
      const query = (url.searchParams.get('q') ?? '').trim().slice(0,80);
      const summary = localDb ? localDb.getSummary() : null;
      if (!query || request.method==='HEAD') return home(request, query, [], false, [], summary);
      const extra = localDb
        ? localDb.searchCatalogue(query, '', 20).filter(item => item.kind !== 'site').slice(0, 10)
        : [];
      try {
        const {stdout} = await run(executable, [catalogue,query],{
          timeout:1500,maxBuffer:4096,windowsHide:true,encoding:'utf8',
        });
        const results = stdout.split(/\r?\n/).map(id=>byId.get(id)).filter(Boolean);
        return home(request, query, results, false, extra, summary);
      } catch {
        return home(request, query, [], true, extra, summary);
      }
    }
    let response;
    try {
      response = await fetchWebRuntime(request, url);
    } catch (error) {
      return page(request, 500, '页面加载异常',
        `<h1>本地页面渲染时发生异常</h1><p>路径：<code>${text(url.pathname + url.search)}</code></p>`+
        `<p>原因：${text(error?.message || '未知错误')}</p>`+
        `<p><a href="/">返回工作台</a> · <a href="/monastery/earth">道场目录</a></p>`);
    }
    if (response.status!==404 || !request.headers.get('accept')?.includes('text/html')) return response;
    if (response.body) await response.body.cancel();
    const onlineTarget = online + url.pathname + url.search;
    return page(request,404,'页面需在线访问',
      `<h1>本地客户端暂未包含此页面</h1>`+
      `<p>请求路径：<code>${text(url.pathname + url.search)}</code></p>`+
      `<p><a href="/">返回本地工作台</a> · <a href="${text(onlineTarget)}">在浏览器打开在线对应页</a></p>`+
      `<p>本地可用入口：<a href="/zh/practice">修学</a> · <a href="/monastery/earth">道场</a> · <a href="/zh/library">典藏</a> · <a href="/films">影视</a> · <a href="/videos">视频100</a></p>`);
  };
}
