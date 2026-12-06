import {mapMarkerInfoSource} from './site-marker-kind.mjs';
import {routeStops} from './walk-text-route.mjs';
import {previousWalkControl} from './walk-interruptions.mjs';
import {sitePrimaryAction} from './entry-actions.mjs';
// Reads from the same-origin archive. Each user intent owns its response and retry.
function resourcePanel(after, name, en) {
  const panel = document.createElement('div');
  panel.dataset.resource = name;
  const status = document.createElement('span');
  status.setAttribute('role','status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = en ? 'Retry' : '重试';
  const alternate = document.createElement('a');
  retry.hidden = alternate.hidden = true;
  panel.append(status, ' ', retry, ' ', alternate);
  after.after(panel);
  let active;
  let retries = 0;
  function cancel() {
    active?.abort();
    status.textContent = '';
    retry.hidden = alternate.hidden = true;
  }
  async function load(read, commit, copy, again = false) {
    cancel();
    if (!again) retries = 0;
    const request = new AbortController();
    active = request;
    let expired = false, timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { expired = true; request.abort(); reject(Error('load timed out')); },15000);
    });
    status.textContent = copy.wait;
    try {
      const value = await Promise.race([read(request.signal), deadline]);
      if (request.signal.aborted || !panel.isConnected) return;
      commit(value);
      if (request===active) status.textContent = '';
    } catch {
      if (request !== active || (request.signal.aborted && !expired) || !panel.isConnected) return;
      status.textContent = ++retries === 1 ? copy.error : copy.again;
      alternate.href = copy.href();
      alternate.onclick = () => {alternate.href = copy.href();};
      alternate.textContent = copy.alternate;
      alternate.hidden = retry.hidden = false;
      retry.onclick = () => load(read, commit, copy, true);
    } finally {clearTimeout(timer);}
  }
  return {load, cancel, panel};
}

async function archivePage(url, signal) {
  const response = await fetch(url, {signal, redirect:'error'});
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw Error('archive unavailable');
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

/** Copy exactly the current public observation URL. Do not navigate or change the selection. */
function mountObservationCopy(root, getUrl, lang) {
  const en = lang === 'en';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = en ? 'Copy observation link' : '复制观察点链接';
  const manual = document.createElement('input');
  manual.readOnly = true;
  manual.type = 'text';
  manual.hidden = true;
  manual.setAttribute('aria-label', en ? 'Observation link for manual copying' : '手工复制观察点链接');
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  root.append(button, manual, status);
  let sequence = 0;
  button.onclick = async () => {
    const attempt = ++sequence;
    const url = getUrl();
    if (!url) return;
    manual.hidden = true;
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(url);
      if (attempt === sequence) status.textContent = en ? 'Link copied.' : '链接已复制。';
    } catch {
      if (attempt !== sequence || !root.isConnected || getUrl() !== url) return;
      manual.value = url;
      manual.hidden = false;
      status.textContent = en ? 'Select and copy this address.' : '请选择并复制此地址。';
      manual.focus();
      manual.select();
    }
  };
}

/** Enhance the native GET form. The server owns matching, link targets and locale. */
function mountSiteArchive() {
  const title = document.getElementById('site-title');
  if (!title || !/^DG-\d{2}$/.test(title.dataset.siteId)) return;
  const share = document.querySelector('[data-observation-share]');
  if (share) mountObservationCopy(share, () => share.querySelector('[data-observation-url]').href,
                                document.documentElement.lang);
  if (!location.hash || location.hash === '#site-title') (document.getElementById('observation-title') || title).focus();
  // The public archive can run without the optional globe host. Only offer a
  // map link when that host serves its real page, including on a shared URL.
  const map=new URL(title.dataset.mapTarget||'/preview/globe',location.origin);
  if(!title.dataset.mapTarget){
    // Archives from before the server supplied a canonical target.
    const url=new URL(location.href);
    map.searchParams.set('site',title.dataset.siteId);
    map.searchParams.set('lang',document.documentElement.lang==='en'?'en':'zh');
    map.searchParams.set('focus','marker');
    if(url.searchParams.get('view')==='text')map.searchParams.set('view','text');
    const point=url.searchParams.get('point');
    if(title.dataset.siteId==='DG-01'&&['baoguo','wannian','huazang'].includes(point))map.searchParams.set('point',point);
    for(const field of ['q','region','rank','walk','content']){
      const values=url.searchParams.getAll(field);
      if(values.length===1&&values[0])map.searchParams.set(field,values[0]);
    }
  }
  const en = document.documentElement.lang === 'en';
  const language = document.querySelector('[data-directory-language]');
  if(document.querySelector('[data-map-return]')) return;
  const state = resourcePanel(language, 'map', en);
  state.load(async signal => {
    const shell = await archivePage(map, signal);
    const config = shell.querySelector('#data');
    if (!shell.querySelector('#flat-map-svg') || !config ||
        !JSON.parse(config.textContent).sites?.some(site => site.id === title.dataset.siteId)) throw Error('missing site');
  }, () => {
    const link = document.createElement('a');
    link.href = map.pathname + map.search;
    link.textContent = en ? 'Show this site on the map' : '在地图上定位此道场';
    language.before(link);
  }, {
    wait:en ? 'Checking the map for this site…' : '正在查找本站地图…',
    error:en ? 'The map is unavailable.' : '暂时无法打开地图。',
    again:en ? 'The map is still unavailable. The site archive is ready.' : '地图仍不可用，可阅读本站档案。',
    alternate:en ? 'Read this site' : '阅读本站档案',
    href:() => document.getElementById('observation-title') ? '#observation-title' : '#site-title'
  });
}

function mountDirectory() {
  const form = document.querySelector('form[data-earth-filters]');
  if (!form) return mountSiteArchive();
  const results = document.getElementById('directory-results');
  const status = document.getElementById('directory-status');
  const language = document.querySelector('[data-directory-language]');
  const en = document.documentElement.lang === 'en';
  const directory = resourcePanel(status,'directory',en);
  results.tabIndex = -1;
  let timer;
  let draft = false;
  let countText = status.textContent;
  const selected = () => /^#DG-\d{2}$/.test(location.hash) ? location.hash.slice(1) : '';
  function showSelection(moveFocus = false) {
    language.hash = location.hash;
    for (const previous of results.querySelectorAll('[aria-current]')) previous.removeAttribute('aria-current');
    status.textContent = countText;
    const id = selected();
    if (!id) return;
    const card = document.getElementById(id)?.querySelector('a');
    if (card) {
      card.setAttribute('aria-current', 'location');
      if (moveFocus) card.focus();
    }
    else {
      const en = document.documentElement.lang === 'en';
      status.textContent += en ? ' ' + id + ' is outside the current filters.' : ' ' + id + ' 已被当前筛选隐藏。';
    }
  }
  async function render(url) {
    await directory.load(async signal => {
      const page = await archivePage(url, signal);
      if (!page.getElementById('directory-results') || !page.getElementById('directory-status') ||
          !page.querySelector('[data-directory-language]')) throw Error('invalid directory');
      return page;
    }, page => {
      results.replaceChildren(...page.getElementById('directory-results').childNodes);
      countText = page.getElementById('directory-status').textContent;
      language.href = page.querySelector('[data-directory-language]').getAttribute('href') + location.hash;
      showSelection();
    }, {
      wait:en ? 'Updating directory…' : '正在更新目录…',
      error:en ? 'Update failed. Previous results are still shown.' : '更新失败，保留上次结果。',
      again:en ? 'Update failed again. Browse the previous results.' : '再次更新失败，可浏览上次结果。',
      alternate:en ? 'Browse previous results' : '浏览上次结果',
      href:() => '#' + (document.getElementById(selected()) ? selected() : 'directory-results')
    });
  }
  function update() {
    clearTimeout(timer);
    directory.cancel();
    const url = new URL(form.action);
    for (const [key, value] of new FormData(form)) if (value) url.searchParams.set(key, value);
    url.hash = location.hash;
    if (url.href !== location.href) {
      if (draft) history.replaceState(null, '', url);
      else history.pushState(null, '', url);
      draft = true;
    }
    timer = setTimeout(() => render(url), 70);
  }
  form.addEventListener('input', update);
  form.addEventListener('submit', event => {
    event.preventDefault();
    update();
    draft = false;
  });
  results.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || link.hash !== '#q' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    for (const control of form.querySelectorAll('[type=search],select')) control.value = '';
    draft = false;
    update();
    draft = false;
    form.querySelector('[type=search]').focus();
  });
  window.addEventListener('popstate', () => {
    clearTimeout(timer);
    draft = false;
    const current = new URL(location.href);
    for (const control of form.querySelectorAll('[type=search],select')) {
      const values = current.searchParams.getAll(control.name);
      control.value = values.length === 1 ? values[0].trim() : '';
      if (control.tagName === 'SELECT' && control.selectedIndex < 0) control.value = '';
    }
    render(current);
  });
  window.addEventListener('hashchange', () => showSelection(true));
  showSelection(true);
  window.addEventListener('pageshow', () => requestAnimationFrame(() => {
    if (document.activeElement === document.body || document.activeElement?.id === selected()) showSelection(true);
  }));
}


/** Use the directory's existing filter options and matched IDs on the optional map. */
async function mountGlobeFilters(search, apply) {
  const endpoint = new URL('/monastery/earth', location.href);
  const lang = new URL(location.href).searchParams.get('lang') === 'en' ? 'en' : 'zh';
  endpoint.searchParams.set('lang', lang);
  const en = lang === 'en';
  function archiveAtSite() {
    const here = new URL(location.href);
    const site = here.searchParams.get('site');
    const path = /^DG-\d{2}$/.test(site) ? '/monastery/earth/sites/' + site : endpoint.pathname;
    const target = new URL(path, location.href);
    target.searchParams.set('lang',lang);
    target.searchParams.set('view','text');
    if (site === 'DG-01' && ['baoguo','wannian','huazang'].includes(here.searchParams.get('point')))
      target.searchParams.set('point', here.searchParams.get('point'));
    if (path !== endpoint.pathname) target.hash = 'site-title';
    return target.href;
  }
  const state = resourcePanel(search,'map-directory',en);
  const copy = {
    wait:en ? 'Loading directory filters…' : '正在加载目录筛选…',
    error:en ? 'Directory filters could not be loaded.' : '目录筛选加载失败。',
    again:en ? 'Directory filters are still unavailable. Use the site list or text archive.' : '目录筛选仍不可用，可使用地点列表或文字档案。',
    alternate:en ? 'Open the text archive' : '打开文字档案', href:archiveAtSite
  };
  await state.load(async signal => {
    const initial=new URL(endpoint);
    const current=new URL(location.href);
    for(const key of ['q','region','content','walk','rank']) {
      const values=current.searchParams.getAll(key);
      if(values.length===1 && values[0])initial.searchParams.set(key,values[0]);
    }
    const page=await archivePage(initial,signal);
    if(!page.querySelector('form[data-earth-filters]') || !page.getElementById('directory-results'))throw Error('missing filters');
    return page;
  }, page => mountControls(page), copy);
  function mountControls(page) {
    const form=page.querySelector('form[data-earth-filters]');
    const initialQuery=form.querySelector('[name=q]').value;
    const typedBeforeLoad=Boolean(search.value && search.value!==initialQuery);
    if(!search.value)search.value=initialQuery;
    const controls = document.createElement('div');
    controls.className = 'earth-map-filters';
    for (const select of form.querySelectorAll('select')) controls.append(select.closest('label'));
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = lang === 'en' ? 'Clear filters' : '清除筛选';
    controls.append(clear);
    search.after(controls);
    async function update() {
      const url = new URL(endpoint);
      if (search.value.trim()) url.searchParams.set('q', search.value.trim());
      for (const item of controls.querySelectorAll('select')) if (item.value) url.searchParams.set(item.name, item.value);
      const here=new URL(location.href);
      for(const key of ['q','region','content','walk','rank']){
        const value=url.searchParams.get(key);
        if(value)here.searchParams.set(key,value);
        else here.searchParams.delete(key);
      }
      if(here.href!==location.href)history.replaceState(history.state,'',here);
      await state.load(async signal => {
        const list = (await archivePage(url,signal)).getElementById('directory-results');
        if (!list) throw Error('missing results');
        return new Set([...list.querySelectorAll('li[id]')].map(item => item.id));
      }, apply, {...copy, wait:en ? 'Updating map results…' : '正在更新地图结果…',
        error:en ? 'Map update failed. Previous results are still shown.' : '地图更新失败，保留上次结果。',
        again:en ? 'Map update failed again. Previous sites and the text archive remain available.' : '地图再次更新失败，可使用上次地点或文字档案。'});
    }
    search.oninput = update;
    controls.addEventListener('change', update);
    clear.onclick = () => {
      search.value = '';
      for (const select of controls.querySelectorAll('select')) select.value = '';
      search.focus();
      update();
    };
    // The initial directory is unfiltered. Preserve quick input entered during setup.
    if(typedBeforeLoad)void update();
    else if(initialQuery || [...controls.querySelectorAll('select')].some(item=>item.value))
      apply(new Set([...page.querySelectorAll('#directory-results li[id]')].map(item=>item.id)));
  }
}

// Look up institutional records on demand, preserving the map selection throughout.
function mountMapSources(button, archiveLink, en) {
  const state = resourcePanel(button,'sources',en);
  const notes = document.createElement('section');
  state.panel.after(notes);
  button.onclick = () => {
    const target = new URL(archiveLink.href);
    target.hash = 'evidence';
    state.load(async signal => {
      const page = await archivePage(target, signal);
      const sourceList = page.querySelector('section[aria-labelledby=evidence]');
      if (!sourceList) throw Error('source record unavailable');
      return sourceList;
    }, section => {
      // Build local nodes from citation text and HTTPS links only.
      const records = Array.from(section.querySelectorAll('li')).map(item => {
        const row = document.createElement('li');
        const original = item.querySelector('a');
        row.append(item.textContent);
        if (original && new URL(original.href).protocol === 'https:') {
          const link = document.createElement('a');
          link.href = original.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = en ? 'Open original source' : '打开来源原文';
          row.append(' ',link);
        }
        return row;
      });
      const list = document.createElement('ul');
      list.append(...records);
      notes.replaceChildren(records.length ? list : document.createTextNode(en ? 'No institutional source is recorded for this site.' : '本站尚未登记机构来源。'));
    }, {
      wait:en ? 'Loading site sources…' : '正在加载本站来源…',
      error:en ? 'The sources could not be loaded.' : '来源加载失败。',
      again:en ? 'Sources are still unavailable here. Open the site archive.' : '仍无法载入来源，可打开本站文字档案。',
      alternate:en ? 'Read sources in the site archive' : '到本站档案查看来源',
      href:() => {const url = new URL(archiveLink.href); url.hash='evidence'; return url.href;}
    });
  };
}

// Ship only the names and fragment IDs of stops that actually have walk geometry.
const mapWalkStops=Object.fromEntries(['DG-01','DG-23','DG-24','DG-25','DG-28','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71'].map(id=>[id,routeStops(id).map(({area,name,anchor,building})=>({area,name,anchor,building}))]));
// Directory pages never mount the globe. Keep the public map module and its exports intact.
const archiveSupport='('+previousWalkControl.toString()+')();\n'+resourcePanel.toString()+'\n'+
  archivePage.toString()+'\nexport '+mountObservationCopy.toString()+'\n'+mountSiteArchive.toString();
export const siteArchiveSource=archiveSupport+'\nmountSiteArchive();';
export const directoryPageSource=archiveSupport+'\n('+mountDirectory.toString()+')();';
export const directoryInteractionSource=mapMarkerInfoSource+'\nexport const mapWalkStops='+JSON.stringify(mapWalkStops)+
  ';\nexport '+sitePrimaryAction.toString()+'\n'+directoryPageSource+'\nexport '+mountGlobeFilters.toString()+
  '\nexport '+mountMapSources.toString();

export const globeInteractionCss = `
#unlocated-sites select{max-width:100%}
#selection{overflow-wrap:anywhere;min-width:0}
#selection [data-site-primary]{font-weight:700;text-decoration-thickness:2px}
#selection svg{display:block;width:100%;max-width:100%;height:auto}
#selection button,#selection a,#sample button,#gate-invite-arrival button{display:inline-flex;align-items:center;min-height:44px;max-width:100%;white-space:normal}
#selection a[hidden],#selection [data-resource] [hidden]{display:none}
#flat-map-svg{display:block;width:100%;max-width:100%;height:auto}
#flat-map-svg [data-origin-site]{cursor:pointer}
#flat-map-svg [data-origin-site] circle{fill:#305440;stroke:#f5f2e9;stroke-width:1;vector-effect:non-scaling-stroke}
#flat-map-svg [aria-current=location] circle{fill:#855412}
#flat-map-svg [data-origin-site]:focus circle{stroke:#c37e18;stroke-width:4}
.earth-map-filters,#earth-cluster-sites:not([hidden]){display:flex;flex-wrap:wrap;align-items:end;gap:.5rem;max-width:100%}
.earth-map-filters label{display:grid;min-width:0;max-width:100%}
.earth-map-filters select,.earth-map-filters button,#earth-cluster-sites button{min-height:44px;max-width:100%;white-space:normal;overflow-wrap:anywhere}
@media(max-width:480px){.earth-map-filters label{flex:1 1 8rem}.earth-map-filters select{width:100%}}
`;
