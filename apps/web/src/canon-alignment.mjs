// Catalogue work references describe a possible relation only. A displayed pair
// needs two explicitly admitted textual editions and a human record for exact segments.
import {witnessCatalog} from './heart-sutra-witnesses.mjs';
import {diamondEditions,renderDiamondComparison} from './diamond-sutra-comparison.mjs';
import {canReviewWitnessRows,renderWitnessComparison} from './heart-sutra-comparison.mjs';
const hearts=witnessCatalog();
const fixedPairs={
  'diamond-sutra':diamondEditions,
  'heart-sutra':hearts.editions.map(e=>({...e,source:hearts.sources.find(s=>s.id===e.sourceId).sourceUrl}))
};
const root='/canon/originals/compare';
const headers={'cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer','x-content-type-options':'nosniff',
  'content-security-policy':"default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value);
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const string=(value,max)=>typeof value==='string'&&value.trim()&&value.length<=max;
const fail=(status,message)=>{throw Object.assign(new Error(message),{alignmentStatus:status});};
const url=(params={},edit=false)=>root+(edit?'/edit':'')+'?'+new URLSearchParams(params);
const link=(href,label)=>`<a href="${esc(href)}">${esc(label)}</a>`;
const hidden=(key,value)=>`<input type="hidden" name="${esc(key)}" value="${esc(value)}">`;
const sha256=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
const html=(title,body)=>`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · 达摩之门</title><link rel="stylesheet" href="/canon/originals/style.css">
<body><header><a href="/canon/originals">原本影像馆藏</a> · <a href="/canon/zh">中文藏经</a></header><main><h1>${esc(title)}</h1>${body}</main></body></html>`;

function catalogue(books){
  return '<section><h2>馆藏与作品关系</h2>'+books.map(book=>`<article><h3>${link('/canon/originals/'+encodeURIComponent(book.id),book.title)}</h3>
    <p>${esc(book.institution)} · ${esc(book.versionLabel)}</p><p>作品参考 ${esc(book.workReference)} · 段落待校</p><p>${esc(book.versionNote)}</p>
    ${link(book.sourceUrl,'回到典藏机构记录')}${id(book.workReference)?' · '+link('/canon/zh?q='+encodeURIComponent(book.workReference),'按作品参考号查经'):''}</article>`).join('')+'</section>';
}
function editionSelect(name,editions,value){
  return '<select required name="'+name+'"><option value="">选择版本</option>'+editions.map(e=>`<option value="${esc(e.id)}" ${e.id===value?'selected':''}>${esc(e.workId)} · ${esc(e.label)} · ${esc(e.institution)} · ${esc(e.revision)}</option>`).join('')+'</select>';
}
function renderSegment(edition,segment){
  return `<article><h3>${esc(edition.label)}</h3><p>${esc(edition.attribution)} · ${esc(edition.institution)} · 版本 ${esc(edition.revision)} · ${esc(segment.locator)}</p>
    <blockquote>${esc(segment.text)}</blockquote>${link(segment.readURL,'回读此段来源')} · ${esc(edition.licenseLabel)}</article>`;
}
async function posted(request){
  if(!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''))fail(415,'需要表单请求');
  const reader=request.body?.getReader();if(!reader)fail(400,'表单为空');
  const decoder=new TextDecoder('utf-8',{fatal:true}),chunks=[];let n=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>8192){await reader.cancel();fail(413,'表单过长');}chunks.push(decoder.decode(value,{stream:true}));}
    return new URLSearchParams(chunks.join('')+decoder.decode());
  }catch(e){if(e.alignmentStatus)throw e;fail(400,'表单编码无效');}finally{reader.releaseLock();}
}

// The injected catalogue contains explicitly public edition metadata only.
// resolveSegment must check current display AND comparison permission for the
// requested work, edition, revision, and segment on every invocation. The
// resolver owns source routing and per-segment attribution, never the browser.
export function createCanonAlignment({books,editions=[],db,authorizeEditor,resolveSegment,machineSuggestions,origin='https://dharmagate.us'}){
  const byId=new Map();
  for(const input of editions){
    if(!id(input.id)||!id(input.workId)||!id(input.revision)||!string(input.label,250)||!string(input.institution,250)||!string(input.attribution,500)||!string(input.licenseLabel,250)||!id(input.readerId??input.id)||byId.has(input.id))throw Error('INVALID_ALIGNMENT_EDITION');
    const {id:editionId,workId,revision,label,institution,attribution,licenseLabel,readerId=editionId}=input;
    byId.set(editionId,Object.freeze({id:editionId,workId,revision,label,institution,attribution,licenseLabel,readerId}));
  }
  if(byId.size&&(!db?.prepare||!db?.exec||typeof resolveSegment!=='function'))throw Error('ALIGNMENT_SERVICE_REQUIRED');
  if(db)db.exec(`CREATE TABLE IF NOT EXISTS dg_canon_alignment (
    id TEXT NOT NULL, revision INTEGER NOT NULL, edition_a TEXT NOT NULL, edition_b TEXT NOT NULL,
    state TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(id,revision));
    CREATE TABLE IF NOT EXISTS dg_canon_work_reviews (
      a TEXT NOT NULL,b TEXT NOT NULL,revision INTEGER NOT NULL,same_work INTEGER NOT NULL,
      reason TEXT NOT NULL,actor TEXT NOT NULL,scope TEXT NOT NULL,PRIMARY KEY(a,b,revision));
    CREATE INDEX IF NOT EXISTS dg_canon_alignment_pair ON dg_canon_alignment(edition_a,edition_b,id,revision);`);
  async function segment(request,edition,segmentId){
    if(!id(segmentId))return null;
    const r=await resolveSegment({request,workId:edition.workId,editionId:edition.id,editionRevision:edition.revision,segmentId});
    if(!r||r.display!==true||r.compare!==true||r.workId!==edition.workId||r.editionId!==edition.id||r.editionRevision!==edition.revision||
      r.segmentId!==segmentId||!string(r.text,8000)||!string(r.locator,250)||!sha(r.sha256)||!string(r.readURL,1000))return null;
    const target=new URL(r.readURL,origin);
    if(!r.readURL.startsWith('/')||target.origin!==origin||!(/^\/canon\/(?:zh|originals)(?:\/|$)/.test(target.pathname))||target.pathname.startsWith(root))return null;
    const page=target.searchParams.get('page');
    if(!Number.isSafeInteger(r.readerPage)||r.readerPage<1||page!==String(r.readerPage)||target.searchParams.getAll('page').length!==1)return null;
    if(target.pathname==='/canon/zh'){
      if(target.searchParams.getAll('unit').length!==1||target.searchParams.get('unit')!==edition.readerId||
          decodeURIComponent(target.hash.slice(1))!==segmentId)return null;
    }else if(target.pathname!=='/canon/originals/'+encodeURIComponent(edition.readerId))return null;
    const result={id:segmentId,text:r.text,locator:r.locator,sha256:r.sha256,readURL:target.pathname+target.search+target.hash};
    if(await sha256(result.text)!==result.sha256)return null;
    return result;
  }
  async function editor(request){
    if(typeof authorizeEditor!=='function')fail(403,'尚未配置编校授权');
    const g=await authorizeEditor(request,{action:'canon.align'});
    if(!g?.allowed||g.action!=='canon.align'||!id(g.subject)||!id(g.sessionRevision)||!Number.isFinite(g.expiresAt)||g.expiresAt<=Date.now())fail(403,'需要有效的编校授权');
    return {subject:g.subject,sessionRevision:g.sessionRevision};
  }
  async function confirmEditor(request,actor){
    const fresh=await editor(request);
    if(fresh.subject!==actor.subject||fresh.sessionRevision!==actor.sessionRevision)fail(403,'编校授权已变化');
  }
  const latest=key=>{const row=db.prepare('SELECT payload FROM dg_canon_alignment WHERE id=? ORDER BY revision DESC LIMIT 1').get(key);return row&&JSON.parse(row.payload);};
  const list=(a,b,offset)=>db.prepare(`SELECT t.payload FROM dg_canon_alignment t
    WHERE t.edition_a=? AND t.edition_b=? AND NOT EXISTS
    (SELECT 1 FROM dg_canon_alignment n WHERE n.id=t.id AND n.revision>t.revision) ORDER BY t.id LIMIT 26 OFFSET ?`).all(a,b,offset).map(r=>JSON.parse(r.payload));
  const workReview=(a,b)=>db.prepare('SELECT * FROM dg_canon_work_reviews WHERE a=? AND b=? ORDER BY revision DESC LIMIT 1').get(a,b);
  const workForm=(left,right,review)=>`<section><h2>校正作品关系</h2><p>${esc(left.label)}（${esc(left.workId)}） · ${esc(right.label)}（${esc(right.workId)}）</p>
    <form method="post" action="${root}/edit">${hidden('left',left.id)}${hidden('right',right.id)}${hidden('revision',review?.revision||0)}
    <label>作品关系依据<input name="reason" required maxlength="500"></label>
    <button name="action" value="work-same">确认为同作异本</button>
    <button name="action" value="work-apart">解除同作关系</button></form></section>`;
  function checkParams(params,allowed){
    for(const name of params.keys())if(!allowed.includes(name)||params.getAll(name).length!==1)fail(400,'对读参数无效');
  }
  return async function handle(request){
    const u=new URL(request.url),edit=u.pathname===root+'/edit',write=request.method==='POST';
    if(u.pathname!==root&&!edit)return null;
    const respond=(title,body,status=200)=>new Response(request.method==='HEAD'?null:html(title,body),{status,headers:{...headers,...(edit?{'referrer-policy':'same-origin'}:{}),'content-type':'text/html;charset=utf-8'}});
    try{
      if(!['GET','HEAD','POST'].includes(request.method)||write&&!edit)fail(405,'请求方法无效');
      if(!edit && u.searchParams.has('witnesses')){
        checkParams(u.searchParams,['witnesses','order']);
        if(!['heart-sutra','diamond-sutra'].includes(u.searchParams.get('witnesses')) ||
            (u.searchParams.has('order') && u.searchParams.get('order')!=='reverse'))fail(400,'对读参数无效');
        const witnesses=fixedPairs[u.searchParams.get('witnesses')];
        const ids=witnesses.map(e=>e.id).sort();
        const review=db&&workReview(...ids);
        const scope=JSON.stringify(ids.map(k=>[byId.get(k)?.workId,byId.get(k)?.revision]));
        const pinned=witnesses.every(e=>byId.get(e.id)?.revision===e.contentVersion);
        if(review&&(!review.same_work||review.scope!==scope||!pinned)){
          const ordered=u.searchParams.get('order')==='reverse'?[...witnesses].reverse():witnesses;
          const sources=ordered.map(e=>'<li>'+link(e.source,e.label+' · '+e.id)+'</li>').join('');
          const revisit=typeof authorizeEditor==='function'&&ids.every(k=>byId.has(k))
            ?' · '+link(url({left:ordered[0].id,right:ordered[1].id},true),'复核作品关系'):'';
          const message=review.scope===scope&&pinned&&!review.same_work?'编校已解除这两版的同作关系。':'作品关系或版本已变化，段落对应待重新核对。';
          return respond('两版独立来源','<p>'+message+'</p><h2>独立版本来源</h2><ul>'+sources+'</ul><p>'+link(root,'返回对读目录')+revisit+'</p>');
        }
        if(u.searchParams.get('witnesses')==='diamond-sutra')return respond('《金刚经》两部汉译对读',renderDiamondComparison(u.searchParams.get('order')==='reverse',byId,typeof authorizeEditor==='function'));
        const available=canReviewWitnessRows(byId),reverse=u.searchParams.get('order')==='reverse';
        const [left,right]=reverse?[...witnesses].reverse():witnesses;
        const readerLink=available?'<p>'+link(url({left:left.id,right:right.id}),'查看当前人工对照')+'</p>':'';
        return respond('《心经》两部短本对读',renderWitnessComparison(reverse,available&&typeof authorizeEditor==='function')+readerLink);
      }
      if(edit&&(u.origin!==origin||write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')))fail(403,'来源未通过核对');
      const actor=edit?await editor(request):null,p=write?await posted(request):u.searchParams;
      if(write&&u.search)fail(400,'表单地址无效');
      const keys=['left','right',...(!write?['offset',...(!edit?['record','version','segment','hash','peerVersion','peerSegment','peerHash']:[])]:[]),...(edit?['id','a','b']:[])];
      checkParams(p,write?[...keys,'revision','leftHash','rightHash','reason','action','requestId','workRevision']:keys);
      const target=['record','version','segment','hash'].some(k=>p.has(k));
      if(target&&(!['record','segment','left','right'].every(k=>id(p.get(k)))||!string(p.get('version'),160)||!sha(p.get('hash'))||p.has('offset')))fail(400,'段落对读定位无效');
      const peerTarget=['peerVersion','peerSegment','peerHash'].some(k=>p.has(k));
      if(peerTarget&&(!target||!id(p.get('peerSegment'))||!string(p.get('peerVersion'),160)||!sha(p.get('peerHash'))))fail(400,'对读的另一版本段落定位无效');
      const offset=Number(p.get('offset')||0);
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)fail(400,'页码无效');
      const left=byId.get(p.get('left')),right=byId.get(p.get('right')),pair={left:left?.id,right:right?.id};
      if((p.has('left')||p.has('right')||write||p.has('id'))&&(!left||!right||left.id===right.id))fail(400,'请选择同一作品的两个不同版本');
      const ascending=left&&left.id<right.id,order=(a,b)=>ascending?[a,b]:[b,a];
      const pairIds=left&&right?order(left.id,right.id):null;
      const review=pairIds?workReview(...pairIds):null;
      const scope=pairIds&&JSON.stringify(pairIds.map(k=>[byId.get(k).workId,byId.get(k).revision]));
      const relationAllowed=review?Boolean(review.same_work)&&review.scope===scope:left?.workId===right?.workId;
      if(edit&&pairIds&&write&&['work-same','work-apart'].includes(p.get('action'))){
        const same=p.get('action')==='work-same',reason=p.get('reason'),expected=p.get('revision');
        if(!string(reason,500)||!/^\d+$/.test(expected||''))fail(400,'请填写作品关系依据');
        await confirmEditor(request,actor);
        db.exec('BEGIN IMMEDIATE');
        try{
          const current=workReview(...pairIds);
          if(Number(expected)!==(current?.revision||0))fail(409,'作品关系已更新，请重新核对');
          db.prepare('INSERT INTO dg_canon_work_reviews VALUES (?,?,?,?,?,?,?)')
            .run(...pairIds,Number(expected)+1,Number(same),reason.trim(),actor.subject,scope);
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        return new Response(null,{status:303,headers:{...headers,location:url(pair,true)}});
      }
      const relationHistory=edit&&pairIds?workForm(left,right,review)+'<ol>'+db.prepare(
        'SELECT * FROM dg_canon_work_reviews WHERE a=? AND b=? ORDER BY revision').all(...pairIds).map(r=>
        '<li>作品关系修订 '+r.revision+' · '+(r.same_work?'同作':'解除同作')+' · '+esc(r.actor)+' · '+esc(r.reason)+'</li>').join('')+'</ol>':'';
      if(pairIds&&!relationAllowed){
        if(edit&&!write)return respond('校正作品关系',relationHistory);
        fail(400,'此版本对未经确认为同一作品');
      }
      const key=p.get('id'),existing=key&&db&&id(key)?latest(key):null;
      if(key&&(!existing||!left||existing.editions.join('|')!==order(left.id,right.id).join('|')))fail(404,'未找到此对照记录');
      const refs=existing?(ascending?existing.segments:[...existing.segments].reverse()):[];
      const ids=[p.get('a')??refs[0]?.id,p.get('b')??refs[1]?.id];
      const resolve=()=>Promise.all([segment(request,left,ids[0]),segment(request,right,ids[1])]);
      if(write){
        const expected=Number(p.get('revision')),action=p.get('action'),reason=p.get('reason'),requestId=p.get('requestId');
        if(!id(requestId)||!p.has('revision')||!Number.isSafeInteger(expected)||expected<0||!['confirm','gap-left','gap-right','withdraw'].includes(action)||!string(reason,500)||!left||!right)fail(400,'请填写有效的修订和校勘依据');
        const alignmentId=key||requestId;
        const prior=latest(alignmentId);
        const [a,b]=action==='withdraw'?[]:await resolve();
        const gap=action==='gap-left'?0:action==='gap-right'?1:null;
        if(gap!==null){
          const present=gap===0?b:a,missingId=ids[gap];
          if(missingId||!present||present.sha256!==p.get(gap===0?'rightHash':'leftHash'))
            fail(409,'缺段需明确留空，并重新核对另一侧来源');
        }
        if(action==='confirm'&&(!a||!b||a.sha256!==p.get('leftHash')||b.sha256!==p.get('rightHash')))fail(409,'来源或许可已变化，请重新预览');
        if(action==='withdraw'&&(!existing||!['confirmed','gap'].includes(existing.state)&&(existing.requestId!==requestId||existing.actor!==actor.subject)))fail(409,'请先选择当前对照记录');
        const segments=action==='withdraw'?existing.segments:order(...[a,b].map((side,i)=>side?{id:side.id,hash:side.sha256,editionRevision:[left,right][i].revision}:
          {missing:true,editionRevision:[left,right][i].revision}));
        const state=gap!==null?'gap':action==='confirm'?'confirmed':'withdrawn';
        await confirmEditor(request,actor);
        db.exec('BEGIN IMMEDIATE');
        try{
          if((workReview(...pairIds)?.revision||0)!==Number(p.get('workRevision')||0))fail(409,'作品关系已变化，请重新预览');
          const current=latest(alignmentId);
          if(current?.requestId!==requestId || current?.actor!==actor.subject){
            if((current?.revision||0)!==expected||(!key&&current)||expected>0&&!prior)fail(409,'修订已变化，请重新读取');
            const row={id:alignmentId,revision:expected+1,workId:left.workId,scope,workRevision:review?.revision||0,editions:order(left.id,right.id),segments,state,
              actor:actor.subject,reason:reason.trim(),at:new Date().toISOString(),requestId};
            db.prepare('INSERT INTO dg_canon_alignment VALUES (?,?,?,?,?,?)').run(row.id,row.revision,...row.editions,state,JSON.stringify(row));
          }else if(current.revision!==expected+1||current.state!==state||current.reason!==reason.trim()||
              JSON.stringify(current.segments)!==JSON.stringify(segments)||current.editions.join('|')!==order(left.id,right.id).join('|'))fail(409,'请求编号已被使用');
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        return new Response(null,{status:303,headers:{...headers,location:url({...pair,id:alignmentId},true)}});
      }
      const texts=[...byId.values()];
      let body=edit?'':'<p>'+link(root+'?witnesses=heart-sutra','比较《心经》两部汉文短本的对应位置')+' · '+link(root+'?witnesses=diamond-sutra','比较《金刚经》鸠摩罗什与真谛译本')+'</p>'+catalogue(books);
      if(texts.length){
        if(!edit && authorizeEditor && !left)body+='<p>'+link(root+'/edit','编校作品与段落关系')+'</p>';
        body+=`<form method="get"><fieldset><legend>按作品和版本选取</legend><label>左侧 ${editionSelect('left',texts,left?.id)}</label>
          <label>右侧 ${editionSelect('right',texts,right?.id)}</label><button>查看对照</button></fieldset></form>`;
      }
      if(left&&right){
        const selected=target?latest(p.get('record')):null;
        const window=target?(selected&&selected.editions.join('|')===pairIds.join('|')?[selected]:[]):list(...order(left.id,right.id),offset);
        const rows=window.slice(0,25);
        if(offset||window.length>25)body+='<nav aria-label="对照记录分页">'+
          (offset?link(url({...pair,offset:String(Math.max(0,offset-25))},edit),'上一页'):'')+' '+
          (window.length>25?link(url({...pair,offset:String(offset+25)},edit),'下一页'):'')+'</nav>';
        if(!edit&&authorizeEditor)body+='<p>'+link(url(pair,true),'编校此版本对')+'</p>';
        if(edit){
          body+=relationHistory+'<p>如已核实某版本此处缺段，留空该侧并填写另一侧段落键。无法读取来源时保留待核。</p>';
          const common=hidden('left',left.id)+hidden('right',right.id)+(existing?hidden('id',key):'');
          body+=`<form method="get">${common}<h2>${key?'校正段落':'建立段落对照'}</h2><label>左侧段落键<input name="a" maxlength="160" value="${esc(ids[0])}"></label>
            <label>右侧段落键<input name="b" maxlength="160" value="${esc(ids[1])}"></label><button>预览两个来源</button></form>`;
          if(ids.some(Boolean)){
            const [a,b]=await resolve();
            if((ids[0]&&!a)||(ids[1]&&!b))body+='<p>段落当前不可用于对读。</p>';
            else body+=(a?renderSegment(left,a):'<p>左侧拟标记缺段</p>')+(b?renderSegment(right,b):'<p>右侧拟标记缺段</p>')+`<form method="post" action="${root}/edit">${common}${hidden('a',a?.id)}${hidden('b',b?.id)}${hidden('workRevision',review?.revision||0)}
              ${hidden('leftHash',a?.sha256)}${hidden('rightHash',b?.sha256)}${hidden('requestId',crypto.randomUUID())}${hidden('revision',existing?.revision||0)}
              <label>校勘依据<input name="reason" required maxlength="500"></label><button name="action" value="${!a?'gap-left':!b?'gap-right':'confirm'}">${a&&b?'确认这两个段落的对应关系':'确认所选版本此处缺段'}</button></form>`;
          }
          if(existing){
            if(['confirmed','gap'].includes(existing.state))body+=`<form method="post" action="${root}/edit">${common}${hidden('workRevision',review?.revision||0)}${hidden('revision',existing.revision)}${hidden('requestId',crypto.randomUUID())}
              <label>撤回依据<input name="reason" required maxlength="500"></label><button name="action" value="withdraw">撤回对照</button></form>`;
            body+='<h2>校勘历史</h2><ol>'+db.prepare('SELECT payload FROM dg_canon_alignment WHERE id=? ORDER BY revision').all(key).map(({payload})=>{
              const e=JSON.parse(payload);return '<li>修订 '+e.revision+' · '+(e.state==='confirmed'?'确认':e.state==='gap'?'标注缺段':'撤回')+' · '+esc(e.actor)+' · '+esc(e.at)+' · '+esc(e.segments.map(s=>(s.missing?'缺段':s.id)+' @ '+s.editionRevision).join(' ↔ '))+' · '+esc(e.reason)+'</li>';
            }).join('')+'</ol>'+link(url(pair,true),'建立另一组对照');
          }
        }
        if(!target&&typeof machineSuggestions==='function'){
          const proposals=await machineSuggestions({left:left.id,right:right.id,leftRevision:left.revision,rightRevision:right.revision});
          for(const candidate of (Array.isArray(proposals)?proposals:[]).slice(0,10)){
            if(candidate?.left!==left.id || candidate?.right!==right.id || candidate.leftRevision!==left.revision || candidate.rightRevision!==right.revision)continue;
            const [a,b]=await Promise.all([segment(request,left,candidate.a),segment(request,right,candidate.b)]);
            if(!a||!b||a.sha256!==candidate.leftHash||b.sha256!==candidate.rightHash)continue;
            body+='<section><h3>机器对齐建议 · 待人工复核</h3>'+renderSegment(left,a)+renderSegment(right,b)+
              (edit?link(url({...pair,a:a.id,b:b.id},true),'核对这条建议'):'')+'</section>';
          }
        }
        body+='<h2>段落对照记录</h2>';
        if(edit){
          for(const row of rows)body+='<p>'+link(url({...pair,id:row.id},true),'编校记录 '+row.id+' · 修订 '+row.revision)+'</p>';
        }else{
          // A new reason for the same edition relationship preserves existing segment reviews.
          // A separation or an intervening edition change requires an explicit new segment review.
          const invalidatedThrough=review?db.prepare(
            'SELECT MAX(revision) AS revision FROM dg_canon_work_reviews WHERE a=? AND b=? AND (same_work=0 OR scope<>?)'
          ).get(...pairIds,scope).revision:null;
          const rendered=await Promise.all(rows.map(async row=>{
            if(row.scope ? row.scope!==scope : row.workId!==left.workId||row.workId!==right.workId)return null;
            const reviewedAt=row.workRevision||0;
            if(!['confirmed','gap'].includes(row.state)||reviewedAt>(review?.revision||0)||
                (invalidatedThrough!==null&&reviewedAt<=invalidatedThrough))return null;
            const [l,r]=ascending?row.segments:[...row.segments].reverse();
            if(target&&(l.missing||l.id!==p.get('segment')||l.hash!==p.get('hash')||l.editionRevision!==p.get('version')))return null;
            if(peerTarget&&(r.missing||r.id!==p.get('peerSegment')||r.hash!==p.get('peerHash')||r.editionRevision!==p.get('peerVersion')))return null;
            if(l.editionRevision!==left.revision||r.editionRevision!==right.revision)return null;
            const [a,b]=await Promise.all([segment(request,left,l.id),segment(request,right,r.id)]);
            if((!l.missing&&(!a||l.hash!==a.sha256))||(!r.missing&&(!b||r.hash!==b.sha256)))return null;
            return {row,markup:`<section><h3>人工对照 · 修订 ${row.revision}</h3>${l.missing?'<p>'+esc(left.label)+' · 此处缺段（人工标注）</p>':renderSegment(left,a)}${r.missing?'<p>'+esc(right.label)+' · 此处缺段（人工标注）</p>':renderSegment(right,b)}</section>`};
          }));
          // A review or withdrawal may complete while other source reads are in flight.
          const visible=rendered.filter(entry=>entry&&latest(entry.row.id)?.revision===entry.row.revision);
          body+=visible.length?visible.map(entry=>entry.markup).join(''):'<p>此版本对暂无当前可展示的人工段落对照。</p>';
        }
      }
      if(edit)await confirmEditor(request,actor);
      if(pairIds&&(workReview(...pairIds)?.revision||0)!==(review?.revision||0))fail(409,'作品关系已变化，请重新读取');
      return respond(edit?'编校段落对照':'作品版本与段落对读',body);
    }catch(e){return respond('段落对读',esc(e.alignmentStatus?e.message:'对读服务暂不可用'),e.alignmentStatus||503);}
  };
}
