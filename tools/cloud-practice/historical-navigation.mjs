// Destination names come from the recovered Mac learning hubs and shared navigation.
// The original article index alias was observed in the 2026-11-08 readiness record.
const destinations=new Map([
  ['/canon',['巴利原文目录','Pāli texts by collection and edition']],
  ['/chatrooms',['私人文字书房','Private text rooms']],
  ['/explore',['祖师大德','Buddhist teachers']],
  ['/explore?kind=school',['宗派导览','Buddhist schools']],
  ['/explore/research',['研究目录','Research index']],
  ['/whitepaper',['白皮书','Whitepaper']],
  ['/zh/articles',['文章目录','Articles']],
  ['/en/articles',['文章目录','Articles']],
]);

export function recoverHistoricalNavigation(request,response){
  if(response.status!==404||!['GET','HEAD'].includes(request.method)||
    ['rsc','next-router-state-tree','upgrade'].some(key=>request.headers.has(key)))return response;
  const url=new URL(request.url);
  const headers={'cache-control':'no-store','referrer-policy':'no-referrer'};
  if(url.pathname==='/articles'){
    return new Response(null,{status:307,headers:{...headers,location:'/en/articles'+url.search}});
  }
  const accept=request.headers.get('accept');
  if(accept&&!accept.includes('text/html')&&!accept.includes('*/*'))return response;
  let target=url.pathname;
  if(target==='/explore'&&url.searchParams.get('kind')==='school')target+='?kind=school';
  const labels=destinations.get(target);
  if(!labels)return response;
  const en=target==='/en/articles'||(target!=='/zh/articles'&&url.searchParams.get('lang')==='en');
  const title=labels[en?1:0];
  const home=en?'/?lang=en':'/';
  const hub=target==='/chatrooms'?'/zh/practice':'/zh/library';
  const hubLabel=target==='/chatrooms'?(en?'Practice tools (Chinese)':'修学应用'):(en?'Library (Chinese)':'资料库');
  const body='<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main><h1>'+title+'</h1><p>'+
    (en?'This historical page is unavailable in this development version.':'此开发版本尚缺该历史页面。')+
    '</p><nav><a href="'+hub+'">'+hubLabel+'</a> · <a href="'+home+'">'+(en?'Home':'首页')+'</a></nav></main></html>';
  return new Response(request.method==='HEAD'?null:body,{status:404,headers:{...headers,
    'content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
}
