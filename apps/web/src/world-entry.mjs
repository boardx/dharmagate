import {acceptsHtml,hasMediaType} from './accepts-html.mjs';
import {landingMarkup} from './landing-markup.mjs';
// Only the world landing belongs to this adapter. Chapter and event owners keep their routes and assets.
const internal = ['rsc','next-router-state-tree','next-router-prefetch','next-router-segment-prefetch','next-action','next-url','purpose','sec-purpose','upgrade'];
export const worldDocument = request => ['GET','HEAD'].includes(request.method) && !internal.some(name=>request.headers.has(name)) && acceptsHtml(request);

export async function landingWorldLink(html,url,request,env,ctx,legacy) {
  const {mainStart,branded}=landingMarkup(html);
  if(branded)return html;
  const en=url.searchParams.get('lang')==='en';
  const directory='/monastery/earth?lang='+(en?'en':'zh');
  const monastery=await available(legacy,directory,request,env,ctx)?' <a data-monastery-entry href="'+directory+'">'+(en?'Visit the monasteries':'进入道场')+'</a>':'';
  const nav='<nav aria-label="'+(en?'Main entrances':'主入口')+'"><a data-world-entry href="/world?lang='+(en?'en':'zh')+'">'+(en?'Enter the world':'进入世界')+'</a>'+monastery+'</nav>';
  if(mainStart===null)return html+nav;
  return html.slice(0,mainStart)+nav+html.slice(mainStart);
}

async function available(handler,path,request,env,ctx) {
  if(!handler?.fetch)return false;
  const forwarded=new Headers({accept:'text/html'});
  for(const name of ['cookie','authorization'])if(request.headers.has(name))forwarded.set(name,request.headers.get(name));
  try {
    const reply=await handler.fetch(new Request(new URL(path,request.url),{method:'HEAD',headers:forwarded}),env,ctx);
    return reply?.status===200 && hasMediaType(reply,'text/html');
  } catch {return false;}
}

export async function worldLanding(request,env,ctx,legacy,operations) {
  const base=await legacy.fetch(request,env,ctx);
  if(base && (base.status!==404 || base.headers.has('set-cookie') || base.headers.has('www-authenticate')))return base;
  if(base?.body)void base.body.cancel().catch(()=>{});
  const url=new URL(request.url),en=url.searchParams.get('lang')==='en',lang=en?'en':'zh';
  const headers={'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','vary':'Cookie, Authorization',
    'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'x-content-type-options':'nosniff','referrer-policy':'same-origin'};
  if(request.method==='HEAD')return new Response(null,{headers});
  const chapters='/monastery/earth/chapters?lang='+lang,calendar='/world/events?lang='+lang;
  const [hasMap,hasCalendar]=await Promise.all([available(legacy,chapters,request,env,ctx),available(operations,calendar,request,env,ctx)]);
  const links=[hasMap&&'<li><a data-world-chapters href="'+chapters+'">'+(en?'World chapter map':'世界章节地图')+'</a></li>',
    hasCalendar&&'<li><a data-world-calendar href="'+calendar+'">'+(en?'Event calendar':'活动日历')+'</a></li>'].filter(Boolean);
  const title=en?'World':'世界';
  const body='<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main><nav><a data-main-return href="/?lang='+lang+'">'+
    (en?'Return to the main site':'返回主站')+'</a> · <a lang="'+(en?'zh':'en')+'" href="/world?lang='+(en?'zh':'en')+'">'+(en?'中文':'English')+'</a></nav><h1>'+title+'</h1>'+
    (links.length?'<ul>'+links.join('')+'</ul>':'<p>'+(en?'The chapter map and event calendar are currently unavailable.':'章节地图和活动日历暂不可用。')+'</p>')+'</main></html>';
  return new Response(body,{headers});
}
