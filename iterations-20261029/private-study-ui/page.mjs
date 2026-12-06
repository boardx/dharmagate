// Standalone UI. Trusted server authorization is mandatory for HTML and script.
export function mountPrivateStudy({document,fetch,crypto,URL:urls=URL,Blob:BlobType=Blob}){
 const el=id=>document.getElementById(id),n=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);return x};let items=[],busy=false,revision=0,lastSave=null,lastReport=null,selectedKey=null,conflictKey=null,currentUnavailable=false;
 const status=(text,error=false)=>{el('status').textContent=text;el('status').setAttribute('data-error',String(error));if(error)el('status').focus()};
 const workspace=document.body?.dataset?.studyWorkspace;
 const target=new URLSearchParams((document.defaultView?.location?.hash||'').slice(1));
 let returningReport=target.size===1&&/^[a-f0-9-]{36}$/.test(target.get('report')||'')?target.get('report'):null;
 let returningItem=target.size===1&&/^[a-f0-9-]{36}$/.test(target.get('item')||'')?target.get('item'):null;
 const bookmarkVersion='search-citation-v1',linkedBookmark=Array.from(target).length===1&&/^[a-f0-9]{64}$/.test(target.get('bookmark')||'')?target.get('bookmark'):null;
 const publicBookmark=(version,key)=>version===bookmarkVersion&&/^[a-f0-9]{64}$/.test(key);
 const validReportSegment=x=>/^(?:dhp[1-9]\d{0,2}|mn\d+:[\d.-]{1,110}|\d{4}[abc]\d{2}-\d{4}[abc]\d{2})$/.test(x);
 const linkedReport=Array.from(target).length===3&&/^[A-Za-z0-9._:-]{1,120}$/.test(target.get('reportVersion')||'')&&validReportSegment(target.get('segment')||'')&&/^[a-f0-9]{64}$/.test(target.get('source')||'')?{
   versionId:target.get('reportVersion'),segmentKey:target.get('segment'),source:target.get('source')}:null;
 const controls=()=>{for(const id of ['save','report-submit','refresh','export','delete'])el(id).disabled=busy||(id==='save'&&currentUnavailable);};
 function clear(){conflictKey=null;items=[];revision=0;selectedKey=null;currentUnavailable=false;el('items').replaceChildren();el('reports').replaceChildren();for(const id of ['version','segment','note','position','complaint','delete-confirm'])el(id).value='';el('bookmarked').checked=false;el('revision').textContent='0';lastSave=lastReport=null;}
 async function request(path,body,method){const opts={method:method||(body?'POST':'GET'),credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json',...(workspace?{'X-DG-Study-Workspace':workspace}:{})}};if(body){opts.headers['Content-Type']='application/json';opts.headers['X-DG-Study-Request']='1';opts.body=JSON.stringify(body)}const r=await fetch('/api/study'+path,opts);if(!r.ok){const e=Error('STUDY_REQUEST_FAILED');e.status=r.status;throw e}return r.json();}
 function failure(e){if([401,403,503].includes(e.status)){clear();status(e.status===401?'登录已失效，私有内容已清除。请重新登录。':e.status===403?'当前访问或引用权限不足，私有内容已清除。':e.status===503?'私有学习服务尚未配置或暂时不可用。没有推断操作成功。':'连接中断，写入结果未知。请重新读取后核实；不要重复创建。',true)}else if(!e.status)status('连接中断，写入结果未知。草稿及请求编号保留；请先重新读取核实，同一内容重试会复用编号。',true);else if(e.status===409)status('发生版本冲突，草稿已保留。请先重新读取最新记录，再明确选择如何合并；不会自动覆盖。',true);else status('请求未通过（HTTP '+e.status+'）。没有推断操作成功。',true);}
 const validId=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(x);
 function showSelectedAvailability(item){currentUnavailable=!item.citationAvailable;el('availability').textContent=item.citationAvailable?'该记录的引用当前可用。':'原文引用当前不可用。保留您的笔记，但不能以旧引用继续保存；可导出或删除个人学习数据。';}
 function select(item){if(busy)return;conflictKey=null;selectedKey=item.versionId+'|'+item.segmentKey;el('version').value=item.versionId;el('segment').value=item.segmentKey;el('note').value=item.note;el('position').value=String(item.position);el('bookmarked').checked=item.bookmarked;revision=item.revision;el('revision').textContent=String(revision);showSelectedAvailability(item);el('save').disabled=!item.citationAvailable;el('note').focus();}
 function renderItems(rows){items=rows;
   if(selectedKey===el('version').value.trim()+'|'+el('segment').value.trim()){
     const selected=rows.find(item=>item.versionId+'|'+item.segmentKey===selectedKey);
     if(selected)showSelectedAvailability(selected);
   }
   el('items').replaceChildren();if(!rows.length)el('items').append(n('p','尚无私人书签、笔记或阅读位置。'));for(const item of rows){const card=n('article');card.append(n('h3',item.citation?.label||item.versionId+' · '+item.segmentKey),n('p',(item.bookmarked?'已收藏':'未收藏')+' · 位置 '+item.position+' · 修订 '+item.revision),n('p',item.note||'尚无笔记'));if(item.citationAvailable&&item.citation){if(item.canResume===true && /^[a-f0-9-]{36}$/.test(item.id)){
  const resume=n('a','继续上次的阅读位置 →');resume.href='/study/resume/'+item.id+'#saved-position';card.append(resume);
 }if(publicBookmark(item.versionId,item.segmentKey)){const a=n('a','打开已收藏的固定引用');a.href='/resources/search/citation/'+item.segmentKey;card.append(a);}if(validId(item.versionId)&&typeof item.segmentKey==='string'&&/^mn\d+:[\d.-]+$/.test(item.segmentKey)){const a=n('a','回到此版本的原文 →');a.href='/resources/library/read?id='+encodeURIComponent(item.versionId)+'&kind=normalized&segment='+encodeURIComponent(item.segmentKey);a.setAttribute('referrerpolicy','no-referrer');card.append(a,n('p','打开时重新核对来源权限；笔记不会放入链接，也不会自动保存或改版。'));}const d=n('details');d.append(n('summary','查看稳定引用'),n('pre',JSON.stringify(item.citation,null,2)));card.append(d)}else card.append(n('p','引用当前不可用；未展示旧来源正文或假定仍有权限。'));const key=item.versionId+'|'+item.segmentKey;
    if(conflictKey===key&&item.citationAvailable){
      const keep=n('button','保留本页草稿，以修订 '+item.revision+' 继续编辑');
      keep.type='button';
      keep.addEventListener('click',()=>{
        if(busy||conflictKey!==key||el('version').value.trim()!==item.versionId||el('segment').value.trim()!==item.segmentKey)return;
        selectedKey=key;revision=item.revision;conflictKey=null;currentUnavailable=false;lastSave=null;
        el('revision').textContent=String(revision);keep.disabled=true;
        status('本页笔记、位置和书签仍在，服务器版本见列表。请按需合并，确认后保存。');el('note').focus();
      });
      card.append(keep);
    }
    const b=n('button','载入笔记与阅读位置');b.type='button';b.addEventListener('click',()=>select(item));card.append(b);el('items').append(card);
    if(returningItem===item.id)b.focus();
  }
  if(returningItem){
    returningItem=null;
    const view=document.defaultView;
    view.history.replaceState(view.history.state,'',view.location.pathname+view.location.search);
  }
 }
 function renderReports(rows,canShare,canReview,canReadCorrection){el('reports').replaceChildren();if(!rows.length)el('reports').append(n('p','尚无您提交的纠错报告。'));const names={submitted:'本人私存',queued:'已送审',triaged:'已受理',corrected:'已更正',rights_withdrawn:'已登记许可撤回',declined:'审核后不更改'};const categories={misquotation:'误引',typo:'错字',rights:'许可问题'};const unread=rows.filter(row=>row.decisionUnread===true).length;
    if(unread)el('reports').append(n('p','有 '+unread+' 条未读纠错处理结果。'));
    for(const r of rows){const card=n('article');card.append(n('h3',(categories[r.category]||r.category)+' · '+(names[r.status]||r.status)),n('p',r.version_id+' · '+r.segment_key),n('p',r.complaint),n('small','报告 '+r.id+' · 修订 '+r.revision));for(const event of r.history||[]){
      card.append(n('p',(names[event.status]||event.status)+(event.processor?' · '+event.processor:'')+(event.original?' · 原版本 '+event.original.versionId+' · '+event.original.locator:'')+(event.replacement?' · 更正版本 '+event.replacement.versionId+' · '+event.replacement.locator:'')+(event.withdrawal?' · 权利版本 '+event.withdrawal.rightsVersion:'')));if(event.reason)card.append(n('p','处理理由：'+event.reason));if(Number.isFinite(event.at))card.append(n('small',new Date(event.at).toISOString()));}
    if(canReadCorrection&&r.status==='corrected'&&/^[a-f0-9-]{36}$/.test(r.id)){
      const a=n('a','阅读已采纳的更正段落');a.href='/study/correction/'+r.id+'#corrected-segment';card.append(a);
    }
    if(r.decisionUnread===true){
      const unread=n('p','此报告有新的处理结果。'),mark=n('button','标记处理结果为已读');
      mark.type='button';mark.onclick=async()=>{mark.disabled=true;try{
        await request('/report-notice',{id:r.id,revision:r.revision});await load();
      }catch(e){failure(e);}finally{mark.disabled=false;}};
      card.append(unread,mark);
    }
    if(canShare&&r.status==='submitted'){const b=n('button','将此报告原文送交本租户的独立审核员');const requestId=crypto.randomUUID();
      b.onclick=async()=>{b.disabled=true;try{await request('/report-review',{id:r.id,action:'share',expectedRevision:r.revision,requestId});await load();}catch(e){failure(e);}finally{b.disabled=false;}};card.append(b);}
    el('reports').append(card);
    if(returningReport===r.id){card.tabIndex=-1;card.focus();returningReport=null;}
  }
    if(canReview){const link=n('a','进入资料纠错审核');link.href='/study/report-review';el('reports').append(link);}}
 async function load(){if(busy)return;busy=true;controls();status('正在读取私人学习记录……');try{const [a,b]=await Promise.all([request('/items'),request('/reports')]);if(a.private!==true||b.private!==true||!Array.isArray(a.items)||!Array.isArray(b.reports)||a.items.some(x=>!validId(x.id)||!Number.isInteger(x.revision)||typeof x.note!=='string'))throw Error('INVALID_RESPONSE');renderItems(a.items);renderReports(b.reports,b.canShare,b.canReview,b.canReadCorrection);status('已读取当前账号的私人学习记录。不会进入共享检索或模型训练。')}catch(e){failure(e)}finally{busy=false;controls()}}
 function citationFields(report=false){const versionId=el('version').value.trim(),segmentKey=el('segment').value.trim();if(!validId(versionId)||!(report?validReportSegment(segmentKey):publicBookmark(versionId,segmentKey)||/^mn\d+:[\d.-]+$/.test(segmentKey)))throw Error('INVALID_CITATION_FIELDS');return{versionId,segmentKey};}
 function requestIdentity(body,which){const fingerprint=JSON.stringify(body),old=which==='save'?lastSave:lastReport;if(old?.fingerprint===fingerprint)return old.requestId;const id=crypto.randomUUID(),next={fingerprint,requestId:id};if(which==='save')lastSave=next;else lastReport=next;return id;}
 async function save(e){e?.preventDefault();if(busy)return;let body;try{const {versionId,segmentKey}=citationFields(),position=Number(el('position').value||0),note=el('note').value;if(!Number.isInteger(position)||position<0||position>999999||note.length>2000)throw Error();const existing=items.find(x=>x.versionId===versionId&&x.segmentKey===segmentKey);if(existing?.citationAvailable===false){status('该引用当前不可用，未发送保存请求。',true);return}body={versionId,segmentKey,note,bookmarked:!!el('bookmarked').checked,position,expectedRevision:selectedKey===versionId+'|'+segmentKey?revision:0};body.requestId=requestIdentity(body,'save')}catch{status('请提供有效版本、片段、0–999999阅读位置及不超过2000字的笔记。',true);return}busy=true;controls();status('正在保存，请等待服务器回执……');try{const r=await request('/items',body);status('服务器已返回保存回执。请重新读取核实新修订。');if(Number.isInteger(r.revision)){selectedKey=body.versionId+'|'+body.segmentKey;revision=r.revision;el('revision').textContent=String(revision);conflictKey=null}}catch(e){if(e.status===409)conflictKey=body.versionId+'|'+body.segmentKey;failure(e)}finally{busy=false;controls()}}
 async function report(e){e?.preventDefault();if(busy)return;let body;try{body={...citationFields(true),category:el('category').value,complaint:el('complaint').value};if(linkedReport&&body.versionId===linkedReport.versionId&&body.segmentKey===linkedReport.segmentKey)body.expectedSourceSha256=linkedReport.source;if(!['misquotation','typo','rights'].includes(body.category)||!body.complaint.trim()||body.complaint.length>2000)throw Error();body.requestId=requestIdentity(body,'report')}catch{status('请先填写有效版本、片段、纠错类别和1–2000字说明。',true);return}busy=true;controls();status('正在提交纠错报告，请等待服务器回执……');try{const r=await request('/reports',body);status('报告已私存。点击“重新读取”可送交独立审核并查看后续状态。编号 '+r.id)}catch(e){failure(e)}finally{busy=false;controls()}}
 async function exportData(){if(busy)return;busy=true;controls();status('正在生成本账号学习数据导出……');try{const data=await request('/export');if(data.format!=='dharmagate-private-study-v1'||data.private!==true||data.sourceTextIncluded!==false)throw Error('INVALID_EXPORT');const u=urls.createObjectURL(new BlobType([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'})),a=n('a');a.href=u;a.download='dharmagate-private-study.json';a.click();urls.revokeObjectURL(u);status('个人学习数据导出已交给浏览器下载，不包含来源正文。')}catch(e){failure(e)}finally{busy=false;controls()}}
 async function deleteData(e){e?.preventDefault();if(busy)return;if(el('delete-confirm').value!=='DELETE_MY_PRIVATE_STUDY'){status('请输入完整确认词后再删除。',true);return}busy=true;controls();status('正在请求删除，请等待明确服务器回执……');try{const r=await request('/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},'DELETE');if(r.deleted!==true||r.sourceVersionsDeleted!==false)throw Error('INVALID_DELETE_RECEIPT');clear();status('服务器确认已删除本账号的私人学习记录、练习反馈、报告和请求记录；来源版本未删除。安全审计仍按服务政策保留。');if(workspace){const reopen=n('a','重新打开书房');reopen.href='/study';el('status').append(reopen)}}catch(e){failure(e)}finally{busy=false;controls()}}
 const view=document.defaultView, main=document.querySelector?.('main');
 if(workspace && main && view){
   let generation=0, leaving=false;
   const notice=n('section'), message=n('p'), retry=n('button','重新核对账号');
   notice.setAttribute('aria-live','polite');
   retry.type='button';
   notice.append(message,retry);
   notice.hidden=true;
   main.before(notice);
   function conceal(){
     generation++;
     main.hidden=true;
     notice.hidden=false;
     message.textContent='正在核对当前书房账号。';
     retry.hidden=true;
   }
   async function recheck(background=false){
     if(leaving || (background===true && main.hidden))return;
     if(background===true)generation++;
     else conceal();
     if(document.hidden)return;
     const current=generation;
     try{
       const response=await fetch('/study',{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'X-DG-Study-Workspace':workspace}});
       if(current!==generation)return;
       if(response.status===401 || response.status===403){
         leaving=true;
         conceal();
         clear();
         view.location.replace('/study');
         return;
       }
       if(!response.ok || response.headers.get('X-DG-Study-Workspace')!==workspace)throw Error('STUDY_SCOPE_UNCONFIRMED');
       main.hidden=false;
       notice.hidden=true;
     }catch{
       if(current!==generation)return;
       conceal();
       message.textContent='暂时无法核对账号。连接恢复后可重新打开本页内容。';
       retry.hidden=false;
     }
   }
   document.addEventListener('visibilitychange',recheck);
   view.addEventListener('focus',recheck);
   retry.addEventListener('click',recheck);
   // Expiry also matters when the user stays on this tab without typing.
   const timer=view.setInterval(()=>{if(!document.hidden)recheck(true)},60000);
   view.addEventListener('pagehide',()=>{view.clearInterval(timer);conceal()});
 }
 document.defaultView?.addEventListener('pagehide',()=>clear());
 document.defaultView?.addEventListener('pageshow',event=>{if(event.persisted)document.defaultView.location.reload()});
 el('save-form').addEventListener('submit',save);el('report-form').addEventListener('submit',report);el('delete-form').addEventListener('submit',deleteData);el('refresh').addEventListener('click',load);el('export').addEventListener('click',exportData);el('new').addEventListener('click',()=>{if(busy)return;conflictKey=null;revision=0;selectedKey=null;currentUnavailable=false;el('revision').textContent='0';for(const id of ['version','segment','note'])el(id).value='';el('position').value='0';el('bookmarked').checked=false;el('availability').textContent='新记录将在保存时重新验证来源权限。';el('save').disabled=false;el('version').focus()});const ready=load().then(()=>{if(linkedBookmark&&el('status').getAttribute('data-error')!=='true'){
   const existing=items.find(row=>publicBookmark(row.versionId,row.segmentKey)&&row.segmentKey===linkedBookmark);
   if(existing){select(existing);}
   else{el('version').value=bookmarkVersion;el('segment').value=linkedBookmark;el('position').value='0';el('bookmarked').checked=true;el('availability').textContent='已选择检索中的固定引用。点击保存时核对当前引用与权限。';el('note').focus();}
 }if(linkedReport&&el('status').getAttribute('data-error')!=='true'){
   el('version').value=linkedReport.versionId;el('segment').value=linkedReport.segmentKey;el('complaint').focus();
 }else if(target.size===3 && el('status').getAttribute('data-error')!=='true' && validId(target.get('readingVersion')) && /^mn\d+:[\d.-]+$/.test(target.get('segment')||'') && /^\d{1,6}$/.test(target.get('position')||'')){
   const version=target.get('readingVersion'),segment=target.get('segment');
   const existing=items.find(item=>item.versionId===version&&item.segmentKey===segment);
   if(existing)select(existing);
   else{el('version').value=version;el('segment').value=segment;}
   el('position').value=target.get('position');
   status('已选中原文位置；请确认笔记和书签后保存。');
   el('note').focus();
 }});return{ready,load,save,report,exportData,deleteData};
}
export function createPrivateStudyPage({enabled=false,authorizeRequest,origin='https://dharmagate.us',studyReader=false}={}){return{async fetch(req){const u=new URL(req.url),headers={'cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};if(!['/study','/study/','/study/client.js'].includes(u.pathname))return null;if(!enabled||typeof authorizeRequest!=='function')return new Response('私有学习页面尚未启用',{status:503,headers});let allowed;try{allowed=await authorizeRequest(req)}catch{return new Response('私有学习验证暂时不可用',{status:503,headers})}if(allowed instanceof Response)return allowed;const workspace=allowed?.allowed===true&&/^[a-f0-9-]{36}$/.test(allowed.workspace)?allowed.workspace:'';
 if(allowed!==true&&!workspace){const page=u.pathname==='/study'||u.pathname==='/study/';return new Response(req.method==='HEAD'?null:page?'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>登录私人书房</title><main><h1>登录私人书房</h1><p>已保存的记录随原账号保留。登录后可继续上次阅读。</p><a href="/zh/login" target="_blank" rel="noopener noreferrer">打开登录</a> · <a href="/study">登录后重新读取</a> · <a href="/zh/library">取消并返回资料库</a></main></html>':'请先登录',{status:401,headers:{...headers,'content-type':page?'text/html;charset=utf-8':'text/plain;charset=utf-8'}});}if(u.origin!==origin||u.search)return new Response('Invalid request',{status:400,headers});if(!['GET','HEAD'].includes(req.method))return new Response('Method not allowed',{status:405,headers:{...headers,allow:'GET, HEAD'}});if(u.pathname==='/study/client.js')return new Response(req.method==='HEAD'?null:'('+mountPrivateStudy.toString()+')({document,fetch,crypto});',{headers:{...headers,'content-type':'text/javascript;charset=utf-8'}});if(req.method==='HEAD'&&workspace)headers['x-dg-study-workspace']=workspace;const nonce=crypto.randomUUID().replaceAll('-','');return new Response(req.method==='HEAD'?null:html(nonce,workspace,allowed?.worldRoutes===true,allowed?.privateGarden===true,studyReader),{headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':`default-src 'none'; script-src 'self'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`}})}}}
function html(nonce,workspace,worldRoutes,privateGarden,studyReader){return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的学习 · 达摩之门</title><style nonce="${nonce}">*{box-sizing:border-box}body{margin:0;background:#f5f3ec;color:#233c33;font:16px/1.7 system-ui,"PingFang SC",sans-serif}header,main,footer{max-width:1060px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;flex-wrap:wrap;gap:18px;border-bottom:1px solid #d9ddd2}a{color:#345745}h1{font:34px/1.4 "Songti SC",serif}section{padding:24px;border:1px solid #d9ddd2;border-radius:14px;background:#fffefa;margin:24px 0}article{border-top:1px solid #d9ddd2;padding:18px 0;overflow-wrap:anywhere}label{display:block;margin:14px 0 5px}input:not([type=checkbox]),select,textarea{width:100%;min-width:0;max-width:100%}input,select,textarea,button{font:inherit;min-height:44px;border:1px solid #aebbaa;padding:10px;border-radius:7px}textarea{min-height:130px}button{background:#345745;color:white;cursor:pointer;margin:12px 10px 0 0}button:disabled{opacity:.5}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #b89149;outline-offset:3px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.7 ui-monospace,monospace}#status{padding:16px;border-left:4px solid #345745;background:#e9ede3}#status[data-error=true]{border-color:#9b3c2e;background:#fbebe6}.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}.grid>*{min-width:0}small,footer{color:#68736b}.danger{border-color:#9b3c2e}.skip{position:absolute;left:-10000px}.skip:focus{left:12px;top:12px;background:white;padding:10px}@media(max-width:700px){header,main,footer{padding:18px}section{padding:18px}.grid{grid-template-columns:1fr}button{max-width:100%}}</style><script defer src="/study/client.js"></script></head><body data-study-workspace="${workspace}"><a class="skip" href="#main">跳到主要内容</a><header><a href="/">门 · 达摩之门</a><nav aria-label="学习导航">${privateGarden?'<a href="/study/garden">我的私密园景</a> · ':''}${worldRoutes?'<a href="/study/world-route">我的场景路线</a> · ':''}<a href="/study/privacy">隐私与访问记录</a> · <a href="/resources/library">私有原典资料库</a> · <a href="/">首页</a></nav></header><main id="main"><h1>我的学习</h1>${studyReader?'<p><a href="/study/reading">打开固定版本《念处经》，选择阅读位置</a></p>':''}<p>本账号的私人书签、笔记、阅读位置与纠错记录。不会加入共享检索或模型训练。来源访问权限可能变化；笔记不代表原文仍获许可。</p><p id="status" tabindex="-1" role="status" aria-live="polite">正在读取私人记录……</p><button id="refresh" type="button">重新读取</button><section><h2>书签与笔记</h2><div id="items"></div></section><section><h2>保存学习记录</h2><p>从现有记录载入可保留修订号；新记录需填写资料库的准确版本和片段键。</p><button id="new" type="button">新建空白记录</button><form id="save-form" method="post"><div class="grid"><div><label for="version">来源版本 ID</label><input id="version" maxlength="120" required autocomplete="off"></div><div><label for="segment">片段键（如 mn2:1.1）</label><input id="segment" maxlength="120" required autocomplete="off"></div></div><p id="availability">保存时将重新验证来源引用。</p><label for="note">私人笔记（最多2000字）</label><textarea id="note" maxlength="2000"></textarea><label><input id="bookmarked" type="checkbox">收藏此片段</label><label for="position">阅读位置（0–999999）</label><input id="position" type="number" min="0" max="999999" value="0"><p>编辑基于修订 <output id="revision">0</output>。冲突时不会自动覆盖。</p><button id="save">保存并等待回执</button></form></section><section><h2>提交引用纠错</h2><p>使用上方填写的版本和片段。报告先存入本人的学习记录。选择送审后，同租户的独立审核员可以阅读投诉原文。</p><form id="report-form" method="post"><label for="category">类别</label><select id="category"><option value="misquotation">引用不符</option><option value="typo">文字问题</option><option value="rights">权利问题</option></select><label for="complaint">说明（1–2000字）</label><textarea id="complaint" maxlength="2000" required></textarea><button id="report-submit">提交纠错报告</button></form><h3>我的纠错报告</h3><div id="reports"></div></section><section class="danger"><h2>导出与删除个人学习数据</h2><button id="export" type="button">导出我的学习记录</button><p>导出不含来源正文。删除覆盖本账号学习记录、练习反馈、纠错及请求记录；来源文本、账号与安全审计不会因此删除。删除后不可通过此页面撤销，请先导出。</p><form id="delete-form" method="post"><label for="delete-confirm">输入 DELETE_MY_PRIVATE_STUDY 确认删除</label><input id="delete-confirm" autocomplete="off"><button id="delete">删除我的私人学习数据</button></form></section></main><footer>达摩之门 · 私人学习候选；以服务器真实回执为准。</footer></body></html>`}
