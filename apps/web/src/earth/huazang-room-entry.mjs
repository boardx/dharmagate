export const huazangRoomPath='/monastery/earth/sites/DG-01/room/huazang';
export const huazangGuidePath='/monastery/earth/sites/DG-01/guide/huazang';
export function huazangRoomHref(lang){
 return huazangRoomPath+'?'+new URLSearchParams({site:'DG-01',point:'huazang',lang,scene:'gate',stop:'inside',room:'huazang-preview',view:'text'});
}
export function huazangRoomLinks(en){
 const lang=en?'en':'zh',t=(zh,english)=>en?english:zh;
 return '<nav aria-label="'+t('文字导览与回站','Text guide and return')+'"><a data-room-guide href="'+huazangGuidePath+'?lang='+lang+'&amp;view=text#guide-sources">'+t('无图导览与出处','Text guide and sources')+'</a> <a data-world-return href="/world?lang='+lang+'">'+t('返回世界入口','Return to the world entrance')+'</a> <a data-main-return href="/?lang='+lang+'">'+t('返回主站首页','Return to the main site')+'</a></nav>';
}
export function huazangRoomResponse(request,render){
 const url=new URL(request.url),langs=url.searchParams.getAll('lang'),en=langs.length===1&&langs[0]==='en',lang=en?'en':'zh';
 const headers={'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'same-origin','x-content-type-options':'nosniff','vary':'Cookie'};
 const event=url.searchParams.getAll('event');
 const wrongTarget=Object.entries({site:'DG-01',point:'huazang',room:'huazang-preview'}).some(([key,value])=>{
  const supplied=url.searchParams.getAll(key);
  return supplied.length>0&&(supplied.length!==1||supplied[0]!==value);
 });
 const validEvent=event.length===1&&/^event-[0-9]{10}$/.test(event[0]);
 if(wrongTarget||event.length&&!validEvent){
  const title=en?'Invalid room invitation':'房间邀请无效';
  const html='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><title>'+title+'</title><main><h1>'+title+'</h1><a href="/world/events?lang='+lang+'">'+(en?'Open the event calendar':'打开活动日历')+'</a>'+huazangRoomLinks(en)+'</main></html>';
  return new Response(request.method==='HEAD'?null:html,{status:400,headers});
 }
 if(validEvent)return new Response(null,{status:302,headers:{...headers,location:'/world/events/'+event[0]+'?lang='+lang}});
 if(render){
  const href=huazangRoomHref(lang);
  if(url.pathname+url.search!==href)return new Response(null,{status:302,headers:{...headers,location:href}});
  return render(request,en);
 }
 const title=en?'Golden Summit · Huazang room':'金顶华藏寺共修房';
 const html='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main><h1>'+title+'</h1><p>'+
  (en?'Live room access is unavailable. You can read the text guide and its sources.':'当前无法连接实时房间，可继续阅读文字导览与出处。')+'</p>'+huazangRoomLinks(en)+'</main></html>';
 return new Response(request.method==='HEAD'?null:html,{status:503,headers});
}
