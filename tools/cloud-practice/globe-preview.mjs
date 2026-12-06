// Standalone loopback host for the recovered map client and Earth routes.
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {extname,join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

import {baoguoLightPoint} from '../../apps/web/src/earth/baoguo-guide.mjs';
import {wannianLightPoint} from '../../apps/web/src/earth/wannian-guide.mjs';

const clientURL=new URL('../../apps/web/src/earth/globe-preview-client.mjs',import.meta.url);
const sdkPath='/local-cesium/';
const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.ktx2':'image/ktx2','.woff2':'font/woff2'};
export function globePreviewPage(en,{samples=[],roomControls=null,base=sdkPath}={}){
  const tr=(zh,english)=>en?english:zh,lang=en?'en':'zh';
  const names=sites.map(s=>({...s,name:en?s.english:s.name}));
  const config=JSON.stringify({sites:names,samples,lightPoints:[baoguoLightPoint,wannianLightPoint],cesiumBase:base,cesiumScript:base+'Cesium.js'}).replaceAll('<','\\u003c');
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+tr('地球独立预览','Earth preview')+'</title>'+
    '<style>*{box-sizing:border-box}body{margin:0;background:#f5f2e9;color:#203a30;font:1rem/1.6 system-ui,sans-serif}main{max-width:65rem;margin:auto;padding:1.2rem}h1,h2{font-family:serif}a{color:#264d3d}button,input,select{font:inherit;min-height:40px}nav,.actions{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}svg{max-width:100%}#globe{height:clamp(17rem,43vh,28rem)}#flat-map-svg{display:block;width:100%;background:#e0e8db}#sites{max-height:19rem;overflow:auto;padding-left:1.6rem}#selection{padding:.7rem;border:1px solid #acbba8}#selection a{display:inline-block;margin:.3rem .8rem .3rem 0}[hidden]{display:none!important}</style>'+
    '<main><nav><a href="/monastery/earth?lang='+lang+'">'+tr('道场文字目录','Site directory')+'</a> <a href="?lang='+(en?'zh':'en')+'">'+tr('English','中文')+'</a></nav><h1>'+tr('地球预览','Earth preview')+'</h1>'+
    '<div class="actions"><label>'+tr('搜索地点','Find a site')+' <input id="search" type="search"></label><button id="enable">'+tr('启用三维','Enable 3D')+'</button><button id="flat">'+tr('使用二维','Use 2D')+'</button></div><p role="status" id="status"></p><div id="globe" hidden></div><div id="flat-map"><svg id="flat-map-svg" aria-label="'+tr('地点参考图','Site reference map')+'" viewBox="0 0 720 360"></svg></div><p id="count"></p><section id="selection" hidden></section><ul id="sites"></ul>'+
    '<p data-map-credit>'+tr('地球引擎','Globe engine')+' · <a href="https://cesium.com/platform/cesiumjs/" rel="noreferrer">CesiumJS</a> · <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© OpenStreetMap contributors</a> ('+tr('仅限引用该资料的地点参考点','for site reference points citing those data')+')</p>'+
    (roomControls??'<div hidden><input id="room-name">'+['avatar-preset','avatar-wave','my-practice-dashboard','my-practice-open','room-host','room-host-mute','room-join','room-leave','room-peers','room-space','room-status','room-voice','sample','sample-location','sample-notice','sample-practice','sample-sources','sample-state','sample-title','sample-enter','sample-exit','sample-return','shared-practice','single-player','social'].map(id=>'<div id="'+id+'"></div>').join('')+'</div>')+
    '<script type="application/json" id="data">'+config+'</script><script src="/preview/globe/local-map.js"></script></main></html>';
}
export async function startGlobePreview({build,port=0}){
  if(!build||!Number.isInteger(port)||port<0||port>65535)throw Error('Expected a local Cesium Build/Cesium directory and port');
  const root=await realpath(build);
  if(!(await stat(join(root,'Cesium.js'))).isFile())throw Error('Cesium.js is required');
  const js=await readFile(clientURL);
  const earth=createMonasteryEntry({async fetch(req){
    const u=new URL(req.url);
    if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405});
    if(u.pathname==='/preview/globe')return new Response(req.method==='HEAD'?null:globePreviewPage(u.searchParams.get('lang')==='en'),{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
    if(u.pathname==='/preview/globe/local-map.js')return new Response(req.method==='HEAD'?null:js,{headers:{'content-type':'text/javascript;charset=utf-8'}});
    return new Response(null,{status:404});
  }},{enabled:true});
  let origin;
  const server=createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(origin).host||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end();return;}
      const url=new URL(req.url,origin);
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{allow:'GET, HEAD'}).end();return;}
      if(url.pathname.startsWith(sdkPath)){
        const relative=decodeURIComponent(url.pathname.slice(sdkPath.length));
        if(relative.split('/').some(segment=>!segment||segment==='.'||segment==='..')||!/^(?:Cesium\.js|(?:Widgets|Workers|Assets|ThirdParty)\/[A-Za-z0-9_./-]+)$/.test(relative)){res.writeHead(404).end();return;}
        const file=await realpath(join(root,relative));
        if(!file.startsWith(root+sep)||!(await stat(file)).isFile()){res.writeHead(404).end();return;}
        res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(req.method==='HEAD'?null:await readFile(file));return;
      }
      const r=await earth.fetch(new Request(url,{method:req.method,headers:req.headers}));
      res.writeHead(r.status,Object.fromEntries(r.headers)).end(req.method==='HEAD'?null:Buffer.from(await r.arrayBuffer()));
    }catch(e){if(!res.headersSent)res.writeHead(e.code==='ENOENT'?404:500);res.end();}
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  origin='http://127.0.0.1:'+server.address().port;
  return {origin,close:()=>new Promise(ok=>{server.close(ok);server.closeAllConnections();})};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const instance=await startGlobePreview({build:process.argv[2],port:Number(process.argv[3]||8789)});
  console.log(instance.origin+'/preview/globe?lang=zh');
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>instance.close());
}
