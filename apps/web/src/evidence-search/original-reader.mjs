import {convertPublisherXml, sha256} from '../tei-browser-reader.mjs';

const labels = {
  zh: {title:'按原句阅读', language:'English', input:'中文原句或经名', find:'检索', waiting:'正在核对来源…', empty:'当前可读版本中没有匹配原句。', read:'阅读原行', back:'返回检索结果', full:'打开完整阅读页', source:'下载原版 XML 与出版声明', unavailable:'版本、位置或当前许可无法核对。请重新检索。', scope:'本页以中文原句检索 CBETA《般若波羅蜜多心經》T08n0251，唐玄奘译。保留原文，限非商业使用。', hits:'匹配行数',original:'CBETA 原文',answer:'这条原文可以用于 AI 问答吗？',boundary:'本版获准用于原文检索和阅读，未接入生成式问答与机器翻译。可打开完整阅读页，按此行定位查阅原件中直接关联的校注。'},
  en: {title:'Read a source line', language:'中文', input:'Chinese phrase or title', find:'Search', waiting:'Checking the source…', empty:'No matching line in the available edition.', read:'Read source line', back:'Back to results', full:'Open full Chinese reader', source:'Download publisher XML and notices', unavailable:'The edition, location or current permission could not be verified. Search again.', scope:'Search the original Chinese of the CBETA Heart Sutra, T08n0251, translated by Xuanzang. The publisher’s text is preserved for noncommercial use.', hits:'Matching lines',original:'CBETA source text',answer:'Can AI answer questions about this line?',boundary:'This edition is available for source lookup and reading. It is outside the scope of AI answers and machine translation. Open the full reader for publisher annotations linked to this line.'}
};

function mount(convert, digest, messages) {
  const text = messages[document.documentElement.lang];
  const get = id => document.getElementById(id);
  const search = get('search'), query = get('phrase'), results = get('hits'), reader = get('line-reader'), status = get('lookup-status');
  const encode = value => new TextEncoder().encode(value);
  let activeButton;
  async function post(operation, body) {
    const response = await fetch('/api/evidence-search/' + operation, {method:'POST', cache:'no-store',
      headers:{'content-type':'application/json','x-dg-evidence-request':'1'}, body:JSON.stringify(body)});
    if (!response.ok) throw Error('unavailable');
    return response.json();
  }
  async function read(citation, button) {
    activeButton = button;
    search.inert = true;
    status.textContent = text.waiting;
    try {
      await post('citation', {citation});
      const sourcePath = '/canon/zh/api/source/' + encodeURIComponent(citation.editionId);
      if (new URL(citation.sourceURL).href !== location.origin + sourcePath ||
          citation.version !== citation.sourceCommit + ':' + citation.sourceSha256) throw Error('unknown edition');
      const response = await fetch(sourcePath, {cache:'no-store',redirect:'error'});
      if (!response.ok) throw Error('source unavailable');
      const bytes = await response.arrayBuffer();
      if (await digest(bytes) !== citation.sourceSha256) throw Error('source changed');
      const doc = convert(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const lines = doc.lines.filter(line => line.id === citation.segmentId);
      if (doc.id !== citation.editionId || lines.length !== 1 || await digest(encode(lines[0].text)) !== citation.segmentSha256) throw Error('line changed');
      await post('citation', {citation});
      const nativeURL = new URL(citation.readURL, location.href);
      if (nativeURL.origin !== location.origin || nativeURL.pathname !== '/canon/zh') throw Error('reader unavailable');
      get('source-text').textContent = lines[0].text;
      get('edition').textContent = doc.id + ' · ' + lines[0].locator + ' · ' + citation.sourceCommit;
      get('native-reader').href = nativeURL.href;
      get('publisher').href = sourcePath;
      search.hidden = true;
      reader.hidden = false;
      status.textContent = '';
      get('source-text').focus();
    } catch {
      results.replaceChildren();
      status.textContent = text.unavailable;
      search.inert = false;
      query.focus();
    } finally { search.inert = false; }
  }
  get('return').onclick = () => {
    reader.hidden = true;
    get('source-text').textContent = '';
    get('answer-scope').open = false;
    search.hidden = false;
    activeButton?.focus();
  };
  get('lookup').onsubmit = async event => {
    event.preventDefault();
    search.inert = true;
    results.replaceChildren();
    status.textContent = text.waiting;
    try {
      const data = await post('search',{mode:'phrase',query:query.value,limit:10,filters:{editionId:'T08n0251'}});
      for (const item of data.items) {
        const li = document.createElement('li'), button = document.createElement('button');
        button.textContent = text.read + ' · ' + item.citation.locator;
        button.onclick = () => read(item.citation,button);
        li.append(button,document.createTextNode(' ' + item.snippet));
        results.append(li);
      }
      status.textContent = data.items.length ? text.hits + ' · ' + data.items.length : text.empty;
    } catch { status.textContent = text.unavailable; }
    finally { search.inert = false; }
  };
}

const base = '/resources/search/original/';
export function originalReaderRoute(request) {
  const url = new URL(request.url);
  const name = url.pathname.slice(base.length);
  if (!url.pathname.startsWith(base) || !['zh','en','lookup.js'].includes(name)) return null;
  const headers = {'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
    'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"};
  if (url.origin !== 'https://dharmagate.us' || url.search) return new Response(null,{status:400,headers});
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
  const script = name === 'lookup.js';
  headers['content-type'] = script ? 'text/javascript;charset=utf-8' : 'text/html;charset=utf-8';
  if (request.method === 'HEAD') return new Response(null,{headers});
  if (script) return new Response('('+mount.toString()+')('+convertPublisherXml.toString()+','+sha256.toString()+','+JSON.stringify(labels)+');',{headers});
  const t = labels[name], other = name === 'zh' ? 'en' : 'zh';
  return new Response(`<!doctype html><html lang="${name}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title><link rel="stylesheet" href="/_evidence-search/style.css"><main>
<nav><a href="${base}${other}" hreflang="${other}">${t.language}</a></nav><h1>${t.title}</h1><p>${t.scope} <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a></p>
<section id="search"><form id="lookup" method="post"><label for="phrase">${t.input}</label><input id="phrase" type="search" minlength="2" maxlength="160" autocomplete="off" required><button>${t.find}</button></form><ol id="hits"></ol></section>
<p role="status" id="lookup-status"></p><section id="line-reader" hidden><h2>${t.original}</h2><p class="citation" id="edition"></p><blockquote id="source-text" lang="zh-Hant" tabindex="-1"></blockquote><details id="answer-scope"><summary>${t.answer}</summary><p>${t.boundary}</p></details><p><a id="native-reader">${t.full}</a></p><p><a id="publisher">${t.source}</a></p><button id="return">${t.back}</button></section>
</main><script defer src="${base}lookup.js"></script></html>`,{headers});
}
