// Keep the geometry request independent of the directory and optional map host.
export function walkScripts(src) {
  return '<script defer src="/monastery/earth/walk-loader.js"></script>' +
    '<script type="module" id="walk-geometry" src="' + src + '"></script>';
}

function watchWalkGeometry() {
  const script = document.getElementById('walk-geometry');
  const start = document.getElementById('campus-start');
  const textLink = document.getElementById('route-text-link');
  if (!script || !start || !textLink || script.dataset.ready) return;
  const en = document.documentElement.lang === 'en';
  const panel = document.createElement('p');
  panel.dataset.resource = 'walk-geometry';
  const status = document.createElement('span');
  status.setAttribute('role','status');
  const retry = document.createElement('button');
  retry.type='button';
  retry.textContent = en ? 'Retry 3D walk' : '重试三维步行';
  const notes = document.createElement('a');
  const offlineNotes=document.createElement('a');
  offlineNotes.id='walk-offline-stop';
  offlineNotes.textContent=en?'Read the stop on this page':'查看本页已载入的观察点';
  textLink.after(' ',offlineNotes);
  function localStop(){
    const rows=Array.from(document.querySelectorAll('#campus-stops li'));
    return rows.find(row=>row.getAttribute('aria-current')==='location') ||
      rows.find(row=>'#'+row.id===location.hash) || rows.find(row=>row.id===textLink.dataset.destinationStop) || rows[0];
  }
  function updateOffline(){
    const row=localStop();
    offlineNotes.hidden=navigator.onLine||!row;
    if(row)offlineNotes.href='#'+row.id;
  }
  function focusStop(){
    const row=localStop();
    if(row){row.tabIndex=-1;row.focus();return '#'+row.id;}
  }
  offlineNotes.addEventListener('click',()=>{const hash=focusStop();if(hash)offlineNotes.href=hash;});
  notes.addEventListener('click',()=>{if(!navigator.onLine){const hash=focusStop();if(hash)notes.href=hash;}});
  window.addEventListener('online',updateOffline);
  window.addEventListener('offline',updateOffline);
  window.addEventListener('hashchange',updateOffline);
  updateOffline();
  function restoreLink() {
    const stops = Array.from(document.querySelectorAll('#campus-stops li'));
    const index = stops.findIndex(stop => '#' + stop.id === location.hash);
    const row=localStop();
    const direct=row?.querySelector('a[data-direct-observation]');
    const url=new URL(direct?.href || textLink.href);
    if (!direct && index >= 0) url.searchParams.set('stop',String(index+1));
    notes.href=!navigator.onLine&&row?'#'+row.id:url.href;
    notes.textContent=!navigator.onLine&&row?offlineNotes.textContent:(en?'Read this stop in text':'阅读本站文字资料');
  }
  retry.hidden=true;
  restoreLink();
  window.addEventListener('hashchange',restoreLink);
  window.addEventListener('online',restoreLink);
  window.addEventListener('offline',restoreLink);
  panel.append(status, ' ',retry,' ',notes);
  start.before(panel);
  let pending=null, failures=0, revision=0, away=false;
  function releaseAttempt(){
    if(!pending)return;
    const {asset,failed,timer}=pending;
    clearTimeout(timer);
    asset.removeEventListener('error',failed);
    if(asset!==script)asset.remove();
    pending=null;
  }
  function waitFor(asset) {
    const current=++revision;
    script.dataset.revision=String(current);
    retry.hidden=!failures;
    retry.setAttribute('aria-disabled','true');
    status.textContent=en ? 'Loading the walk and its ground model…' : '正在载入步道和地面模型…';
    function failed() {
      if (current!==revision || script.dataset.ready || away) return;
      releaseAttempt();
      script.dataset.revision=String(++revision);
      failures++;
      status.textContent=failures===1 ? (en?'The walk model failed to load.':'步道模型加载失败。') :
        (en?'The walk model is still unavailable. This stop is available in text.':'步道模型仍不可用，可阅读当前观察点的文字资料。');
      retry.hidden=false;
      retry.removeAttribute('aria-disabled');
    }
    asset.addEventListener('error',failed,{once:true});
    pending={asset,failed,timer:setTimeout(failed,15000)};
    return current;
  }
  function retryLoad() {
    if(pending||away||script.dataset.ready)return;
    const asset=document.createElement('script');
    asset.type='module';
    const url=new URL(script.src);
    url.searchParams.set('walkAttempt', String(waitFor(asset)));
    asset.src=url.href;
    document.head.append(asset);
  }
  function hide(){
    away=true;
    releaseAttempt();
    script.dataset.revision=String(++revision);
  }
  function show(event){
    if(event.persisted&&away){away=false;retryLoad();}
  }
  script.addEventListener('walk-ready',()=>{
    releaseAttempt();
    window.removeEventListener('pagehide',hide);
    window.removeEventListener('pageshow',show);
    const refocus=document.activeElement===retry;
    panel.remove();
    if(refocus)start.focus();
    window.removeEventListener('online',restoreLink);
    window.removeEventListener('offline',restoreLink);
    window.removeEventListener('hashchange',restoreLink);
  },{once:true});
  window.addEventListener('hashchange',restoreLink);
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',show);
  retry.onclick=retryLoad;
  waitFor(script);
}
export const walkLoaderSource='('+watchWalkGeometry.toString()+')();';
