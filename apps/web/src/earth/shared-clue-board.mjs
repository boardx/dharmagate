import {loadPinnedCitation} from '../evidence-search/citation-locations.mjs';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=s=>typeof s==='string'&&/^[a-z0-9:_-]{1,128}$/i.test(s);
const headers={'cache-control':'private, no-store','content-type':'text/html;charset=utf-8','referrer-policy':'same-origin',
  'content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'x-content-type-options':'nosniff'};

export function sqliteClueBoard(db){
  db.exec('CREATE TABLE IF NOT EXISTS dg_room_clue_pins(room TEXT NOT NULL, actor TEXT NOT NULL, fragment TEXT NOT NULL, PRIMARY KEY(room,actor,fragment))');
  return {
    list(room){return db.prepare('SELECT actor,fragment FROM dg_room_clue_pins WHERE room=? ORDER BY rowid').all(room);},
    add(room,actor,fragment){db.prepare('INSERT OR IGNORE INTO dg_room_clue_pins VALUES(?,?,?)').run(room,actor,fragment);}
  };
}

function observeBoard(){
  const board=document.querySelector('[data-board]');
  if(!board)return;
  const identity=board.dataset.board;
  let busy=false;
  async function sync(){
    if(document.hidden||busy)return;
    busy=true;
    try{
      const response=await fetch(location.href,{cache:'no-store'});
      if(!response.ok){board.replaceChildren();if([401,403].includes(response.status))location.reload();return;}
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');
      const update=doc.querySelector('[data-board]');
      if(update?.dataset.board!==identity){location.reload();return;}
      if(update.innerHTML!==board.innerHTML)board.replaceChildren(...update.childNodes);
    }catch{/* Keep the last view while reconnecting. */}
    finally{busy=false;}
  }
  setInterval(sync,5000);window.addEventListener('online',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}

async function shortBody(request){
  const reader=request.body?.getReader();
  if(!reader)return null;
  const chunks=[];let bytes=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)return new URLSearchParams(await new Blob(chunks).text());
      bytes+=value.length;if(bytes>1024){await reader.cancel();return null;}chunks.push(value);
    }
  }finally{reader.releaseLock();}
}

// resolveMember must derive membership from the authenticated session; form fields only guard stale tabs.
export function createSharedClueBoard({path,pairs,stops,store,service,resolveMember,pins,origin='https://dharmagate.us',roomEntry}){
  if(typeof resolveMember!=='function'||typeof pins?.list!=='function'||typeof pins.add!=='function')throw Error('ROOM_BOARD_BINDINGS_REQUIRED');
  const boardPath=path+'/room-board';
  return {path:boardPath,async fetch(request){
    const url=new URL(request.url),en=url.searchParams.get('lang')==='en',lang=en?'en':'zh';
    const tr=(zh,english)=>en?english:zh;
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:body,{status,headers});
    if(url.origin!==origin)return reply(404,'');
    if(url.pathname===boardPath+'/sync.js'&&['GET','HEAD'].includes(request.method))
      return new Response(request.method==='HEAD'?null:'('+observeBoard.toString()+')();',{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});
    if(url.pathname!==boardPath)return reply(404,'');
    const write=request.method==='POST';
    if(!write&&!['GET','HEAD'].includes(request.method))return reply(405,'');
    if(write&&(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')!=='same-origin'||
      !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||'')))return reply(403,'');
    const solo='<a href="'+path+'?lang='+lang+'">'+tr('独自查看完整出处','Read the sources independently')+'</a>';
    const page=content=>'<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+tr('同房线索整理台','Shared room clues')+'</title><main><h1>'+tr('同房线索整理台','Shared room clues')+'</h1>'+solo+content+'</main></html>';
    try{
      const who=await resolveMember(request);
      const retry='<p><a href="'+boardPath+'?lang='+lang+'">'+tr('重新载入整理台','Reload the board')+'</a></p>';
      const join=roomEntry?'<p><a href="'+esc(roomEntry(lang))+'" target="_blank" rel="noopener">'+tr('在新标签页打开房间入口','Open the room entrance in a new tab')+'</a></p>':'';
      if(!id(who?.subject)||!id(who.room))return reply(403,page('<p>'+tr('请先加入房间。','Join a room first.')+'</p>'+join+retry));
      const bound=who.membershipKey!==undefined;
      if(bound&&!id(who.membershipKey))return reply(403,page(join+retry));
      const sameMember=async()=>{const current=await resolveMember(request);return current?.subject===who.subject&&current?.room===who.room&&current?.membershipKey===who.membershipKey;};
      async function readable(pair){
        const ref=await loadPinnedCitation(store,pair.key);
        if(!ref)return false;
        const live=await service.validateCitation({request,citation:ref});
        return live.ok&&Object.keys(ref).every(key=>live.citation?.[key]===ref[key]);
      }
      if(write){
        const body=await shortBody(request);
        if(!body||[...body.keys()].length!==(bound?3:2)||body.get('room')!==who.room||
          bound&&body.get('membership')!==who.membershipKey)
          return reply(409,page('<p>'+tr('入房状态已改变，请重新载入后再选择线索。','Room membership changed. Reload the board and choose a clue again.')+'</p>'+retry));
        const pair=pairs.find(p=>p.fragment===body.get('fragment'));
        if(!pair||!await readable(pair)||!await sameMember())return reply(403,page(''));
        await pins.add(who.room,who.subject,pair.fragment);
        return new Response(null,{status:303,headers:{...headers,location:boardPath+'?lang='+lang}});
      }
      const available=new Map();
      for(const pair of pairs)if(await readable(pair))available.set(pair.fragment,pair);
      const entries=await pins.list(who.room);
      if(!await sameMember())return reply(403,page(''));
      const label=p=>esc(stops.get(p.stop).name[en?1:0]);
      const rows=entries.filter(x=>available.has(x.fragment)).map(x=>'<li>'+tr(x.actor===who.subject?'我':'同房成员',x.actor===who.subject?'You':'Room member')+
        ' · <a href="'+path+'?lang='+lang+'#'+x.fragment+'">'+label(available.get(x.fragment))+'</a></li>').join('');
      const choices=[...available.values()].map(p=>'<option value="'+p.fragment+'">'+label(p)+'</option>').join('');
      return reply(200,page('<div data-board="'+esc(bound?who.membershipKey:who.room)+'"><ul>'+rows+'</ul></div>'+
        (choices?'<form method="post"><input type="hidden" name="room" value="'+esc(who.room)+'">'+(bound?'<input type="hidden" name="membership" value="'+esc(who.membershipKey)+'">':'')+'<label>'+tr('线索','Clue')+' <select name="fragment">'+choices+'</select></label> <button>'+tr('分享到同房整理台','Share with the room')+'</button></form>':'')+
        '<p><a href="'+boardPath+'?lang='+lang+'">'+tr('刷新整理台','Refresh board')+'</a></p><script defer src="'+boardPath+'/sync.js"></script>'));
    }catch{return reply(503,page('<p>'+tr('整理台暂不可用。','The board is temporarily unavailable.')+'</p>'));}
  }};
}
