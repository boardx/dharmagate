import {hasMediaType} from './accepts-html.mjs';
import {landingMarkup} from './landing-markup.mjs';
// An opt-in addition to the supplied home document. CSS and artwork use the same static host.
export const brandRoot='/_dharmagate/brand/';
export const brandFiles=new Map([['entry.css','text/css'],['world.webp','image/webp'],['monastery.webp','image/webp']]);

export async function brandAsset(assets,url,method){
  const name=url.pathname.slice(brandRoot.length),type=brandFiles.get(name);
  if(!type||!['GET','HEAD'].includes(method)||url.search)return new Response(null,{status:404});
  try{
    // Avoid forwarding visitor cookies, credentials, or arbitrary paths to a static binding.
    const res=await assets.fetch(new Request(new URL(brandRoot+name,url),{method,redirect:'manual'}));
    if(res.status===200 && hasMediaType(res,type)){
      return new Response(method==='HEAD'?null:res.body,{headers:{'content-type':type,'x-content-type-options':'nosniff','cache-control':'no-cache'}});
    }
    await res.body?.cancel();
  }catch{}
  return new Response(null,{status:404});
}

export async function brandedLanding(html,url,assets,readPage){
  // Retained documents can carry their own base, CSP or shell layout. Preserve those documents.
  if(typeof html!=='string')return null;
  const {headEnd,mainStart,branded,restricted}=landingMarkup(html);
  if(branded)return html;
  if(restricted||headEnd===null||mainStart===null||mainStart<headEnd)return null;
  const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh';
  const destinations=['/world?lang='+lang,'/monastery/earth?lang='+lang];
  try{
    const [files,pages]=await Promise.all([
      Promise.all([...brandFiles.keys()].map(name=>brandAsset(assets,new URL(brandRoot+name,url),'HEAD'))),
      Promise.all(destinations.map(readPage))
    ]);
    if(files.some(r=>r.status!==200)||pages.some(r=>r?.status!==200||!hasMediaType(r,'text/html')))return null;
  }catch{return null;}
  function card(path,img,title,summary){
    return '<a class="dg-brand-card" href="'+path+'"><img src="'+brandRoot+img+'.webp" width="600" height="360" alt="" decoding="async"><span><strong>'+title+'</strong><small>'+summary+'</small></span></a>';
  }
  const cards=card(destinations[0],'world',en?'Explore the world':'进入世界',en?'Explore chapters and hosted visits.':'探索世界章节与同游活动。')+
    card(destinations[1],'monastery',en?'Visit the monasteries':'进入道场',en?'Find a monastery and follow its guide.':'在地图上寻找道场，跟随地点导览。');
  const nav='<nav data-dg-brand-entry aria-label="'+(en?'World and monasteries':'世界与道场')+'">'+cards+'</nav>';
  return html.slice(0,headEnd)+'<link rel="stylesheet" href="'+brandRoot+'entry.css">'+
    html.slice(headEnd,mainStart)+nav+html.slice(mainStart);
}
