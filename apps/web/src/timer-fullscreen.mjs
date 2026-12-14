export const TIMER_FULLSCREEN_SCRIPT_PATH = '/_dharmagate/practice/timer-fullscreen.js';

const TIMER_PATHS = new Set(['/practice', '/practice/', '/practice/timer', '/practice/timer/']);

export const TIMER_FULLSCREEN_CSS = `
html[data-dg-timer-fullscreen="true"] body{overflow:auto}
html[data-dg-timer-fullscreen="true"] header,
html[data-dg-timer-fullscreen="true"] nav[aria-label],
html[data-dg-timer-fullscreen="true"] #app-heading,
html[data-dg-timer-fullscreen="true"] #intro-description,
html[data-dg-timer-fullscreen="true"] footer{display:none!important}
html[data-dg-timer-fullscreen="true"] #main,
html[data-dg-timer-fullscreen="true"] #practice-layout,
html[data-dg-timer-fullscreen="true"] #timer-panel{min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center}
#dg-fs-exit-btn{position:fixed;top:16px;right:18px;z-index:9999;display:none;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;border:1px solid rgba(52,87,69,.28);background:rgba(246,244,237,.9);color:#233c33;font:500 13px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;cursor:pointer;backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.08)}
#dg-fs-exit-btn:hover{background:#e7ede2}
html[data-dg-timer-fullscreen="true"] #dg-fs-exit-btn{display:inline-flex}
`;

export const TIMER_FULLSCREEN_JS = `(function mountTimerFullscreen(){
  if(window.__dgTimerFullscreenMounted)return;
  window.__dgTimerFullscreenMounted=true;
  var root=document.documentElement;
  var inIframe=false;
  try{inIframe=window.self!==window.top;}catch{inIframe=true;}

  var exitBtn=document.createElement('button');
  exitBtn.id='dg-fs-exit-btn';
  exitBtn.type='button';
  exitBtn.textContent='退出全屏 (Esc)';
  exitBtn.setAttribute('aria-label','退出全屏模式');
  if(document.body)document.body.appendChild(exitBtn);

  function notifyParent(active){
    if(!inIframe)return;
    try{window.parent.postMessage({type:'dg-timer-fullscreen',active:Boolean(active)},'*');}catch{}
  }

  function enterFullscreen(){
    root.setAttribute('data-dg-timer-fullscreen','true');
    notifyParent(true);
    if(!inIframe&&!document.fullscreenElement){
      var fn=root.requestFullscreen||root.webkitRequestFullscreen;
      if(typeof fn==='function'){try{var p=fn.call(root);if(p&&typeof p.catch==='function')p.catch(function(){});}catch{}}
    }
  }

  function exitFullscreen(){
    root.removeAttribute('data-dg-timer-fullscreen');
    notifyParent(false);
    if(document.fullscreenElement){
      var fn=document.exitFullscreen||document.webkitExitFullscreen;
      if(typeof fn==='function'){try{var p=fn.call(document);if(p&&typeof p.catch==='function')p.catch(function(){});}catch{}}
    }
  }

  exitBtn.addEventListener('click',exitFullscreen);

  document.addEventListener('click',function(e){
    var target=e.target&&e.target.closest?e.target.closest('button'):null;
    if(!target)return;
    if(target.id==='start'||target.id==='restore-session'){
      enterFullscreen();
    }else if(target.id==='end'||target.id==='context-end'||target.id==='discard-session'){
      exitFullscreen();
    }
  },true);

  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&root.getAttribute('data-dg-timer-fullscreen')==='true'){
      exitFullscreen();
    }
  });

  document.addEventListener('fullscreenchange',function(){
    if(!inIframe&&!document.fullscreenElement&&root.getAttribute('data-dg-timer-fullscreen')==='true'){
      root.removeAttribute('data-dg-timer-fullscreen');
    }
  });

  window.addEventListener('message',function(e){
    if(e.data&&e.data.type==='dg-timer-fullscreen-sync'&&!e.data.active){
      root.removeAttribute('data-dg-timer-fullscreen');
    }
  });

  var startBtn=document.getElementById('start');
  if(startBtn&&typeof MutationObserver==='function'){
    var wasHidden=startBtn.hidden;
    new MutationObserver(function(){
      if(wasHidden&&!startBtn.hidden&&root.getAttribute('data-dg-timer-fullscreen')==='true'){
        exitFullscreen();
      }
      wasHidden=startBtn.hidden;
    }).observe(startBtn,{attributes:true,attributeFilter:['hidden']});
  }
})();`;

export function isTimerPagePath(pathname = '') {
  return TIMER_PATHS.has(pathname);
}

export function timerFullscreenScriptResponse(method = 'GET') {
  return new Response(method === 'HEAD' ? null : TIMER_FULLSCREEN_JS, {
    status: 200,
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}

export function enhanceTimerHtml(html) {
  if (typeof html !== 'string' || !html.includes('id="start"')) return html;
  const nonceMatch = html.match(/<style\s+nonce="([^"]+)"/i);
  const nonceAttr = nonceMatch ? ` nonce="${nonceMatch[1]}"` : '';
  let out = html;
  if (!out.includes('#dg-fs-exit-btn') && out.includes('</head>')) {
    out = out.replace('</head>', `<style${nonceAttr}>${TIMER_FULLSCREEN_CSS}</style></head>`);
  }
  if (!out.includes(TIMER_FULLSCREEN_SCRIPT_PATH) && out.includes('</body>')) {
    out = out.replace('</body>', `<script src="${TIMER_FULLSCREEN_SCRIPT_PATH}" defer></script></body>`);
  }
  return out;
}

export async function enhanceTimerResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!['GET', 'HEAD'].includes(request.method)) return response;
  const {pathname} = new URL(request.url);
  if (!isTimerPagePath(pathname)) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html/i.test(contentType)) return response;

  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'etag']) headers.delete(key);
  if (request.method === 'HEAD') {
    return new Response(null, {status: response.status, statusText: response.statusText, headers});
  }
  const originalHtml = await response.text();
  return new Response(enhanceTimerHtml(originalHtml), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
