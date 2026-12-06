// The trusted reader maps its own saved numeric coordinate to a Unicode
// code-point offset. An older record alone never establishes that mapping.
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function watchResume(){
  const reading=document.querySelector('[data-reading-revision]'),notice=document.getElementById('reading-status');
  const retry=document.getElementById('reading-retry');
  let sequence=0,closed=false;
  function conceal(){
    ++sequence;reading.hidden=true;
  }
  function stop(){
    closed=true;conceal();reading.replaceChildren();document.getElementById('study-return').href='/study';clearInterval(timer);channel?.close();
  }
  async function check(){
    if(closed||document.hidden)return;
    const ticket=++sequence;
    try{
      const response=await fetch(location.href,{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
      if(closed||ticket!==sequence||document.hidden)return;
      if([401,403,404].includes(response.status)){
        stop();notice.textContent='此私人阅读位置当前不可用。请返回书房重新读取。';retry.hidden=true;return;
      }
      if(!response.ok)throw Error('UNAVAILABLE');
      if(response.headers.get('x-dg-reading-revision')!==reading.dataset.readingRevision){
        stop();location.reload();return;
      }
      reading.hidden=false;notice.textContent='';retry.hidden=true;
    }catch{
      if(closed||ticket!==sequence||document.hidden)return;
      conceal();notice.textContent='连接中断，已隐藏私人阅读位置。';retry.hidden=false;
    }
  }
  function recheck(){conceal();check();}
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
  const timer=setInterval(check,15000);
  channel?.addEventListener('message',recheck);
  retry.addEventListener('click',check);
  document.addEventListener('visibilitychange',recheck);
  window.addEventListener('dg:session-changed',recheck);
  window.addEventListener('focus',recheck);
  window.addEventListener('online',check);
  window.addEventListener('offline',recheck);
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  if(document.hidden)conceal();
}
export async function resumePrivateReading({request,id,correction=false,db,tenantId,principal,citation,readStudySegment,headers,noteUnavailable}){
  const nonce=crypto.randomUUID();
  const reply=(status,body,revision)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>继续私人阅读</title><main>'+body+'</main>'+(revision===undefined?'':'<script nonce="'+nonce+'">('+watchResume.toString()+')()</script>')+'</html>',{
    status,headers:{...headers,...(revision===undefined?{}:{'x-dg-reading-revision':String(revision)}),'content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
  const missing=()=>reply(404,'<p>此阅读位置当前不可用。</p><a href="/study">返回书房</a>');
  const unavailable=()=>{noteUnavailable();return missing();};
  try{
    const actor=await principal(request);
    const query=correction?db.prepare(`SELECT json_extract(h.payload,'$.replacement.versionId') AS version,
      json_extract(h.payload,'$.replacement.locator') AS segment, json_extract(h.payload,'$.replacement.contentSha256') AS source_hash,
      0 AS position, r.revision FROM study_reports r JOIN study_report_history h
      ON h.tenant=r.tenant AND h.owner=r.owner AND h.report_id=r.id AND h.revision=r.revision
      WHERE r.tenant=? AND r.owner=? AND r.id=? AND r.status='corrected' AND json_extract(h.payload,'$.status')='corrected'`):
      db.prepare('SELECT version,segment,position,source_hash,revision FROM study_items WHERE tenant=? AND owner=? AND id=?');
    const args=[tenantId,actor.subjectId,id],row=query.get(...args);
    if(!row||correction&&!/^[a-f0-9]{64}$/.test(row.source_hash||''))return missing();
    if(!await citation(request,actor,row.version,row.segment,row.source_hash))return unavailable();
    const context={request,principal:actor,versionId:row.version,segmentKey:row.segment,savedPosition:row.position,sourceSha256:row.source_hash};
    const allowed=r=>r?.display===true && r.versionId===row.version && r.segmentKey===row.segment && r.sourceSha256===row.source_hash &&
      r.savedPosition===row.position && Number.isSafeInteger(r.codePointOffset) && r.codePointOffset>=0 &&
      typeof r.text==='string' && r.text.length>0 && r.text.length<=32000;
    const first=await readStudySegment(context);
    if(!allowed(first))return unavailable();
    const {text,codePointOffset:offset}=first,chars=Array.from(text);
    if(offset>chars.length)return missing();
    const current=await readStudySegment(context);
    if(!allowed(current)||current.text!==text||current.codePointOffset!==offset ||
      !await citation(request,actor,row.version,row.segment,row.source_hash))return unavailable();
    if((await principal(request)).subjectId!==actor.subjectId || query.get(...args)?.revision!==row.revision)return missing();
    const content=correction?'<article id="corrected-segment">'+esc(text)+'</article>':
      '<article>'+esc(chars.slice(0,offset).join(''))+'<mark id="saved-position" tabindex="-1" aria-label="上次阅读位置">'+esc(chars[offset]??'段末')+'</mark>'+
      esc(chars.slice(offset+1).join(''))+'</article>';
    const title=correction?'审核采纳的更正段落':'继续私人阅读';
    return reply(200,'<h1>'+title+'</h1><section data-reading-revision="'+row.revision+'"><p>'+esc(row.version)+' · '+esc(row.segment)+(correction?'':' · 已保存位置 '+row.position)+'</p>'+content+'</section><p id="reading-status" role="status"></p><button type="button" id="reading-retry" hidden>重新核对</button><p><a id="study-return" href="/study#'+(correction?'report=':'item=')+encodeURIComponent(id)+'">返回书房</a></p>',row.revision);
  }catch(error){return error.studyStatus===401?reply(401,'<p>请重新登录后打开已保存位置。</p><a href="/study">返回书房</a>'):missing();}
}
