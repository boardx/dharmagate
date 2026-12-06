import {mountOperationsQueue} from './queue-client.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reviewLabels={due:'已到复审日',rights_changed:'权利变更，需复审',unavailable:'权利状态有待核对',current:'权利记录已核对'};
const labels={open:'待处理',triaged:'已受理',resolved:'已纠正',rejected:'已驳回'};
const moduleNames={'/admin/feedback':'用户反馈审核','/teacher/workbench':'课程审稿工作台','/admin/workbench/intake':'采集队列',
  '/admin/stewards':'道场主理人审核队列','/institutions/submit':'机构资料接入','/admin/rights':'来源权利与清退','/admin/waymarks':'社区路标复核','/guides/editor':'编辑社区导览','/admin/guides':'审核社区导览','/admin/events':'带场活动'};
export function publicEvidenceHelp(references){
  if(!references)return '';
  if(!references.length)return '<p role="status">当前登记的公开版本暂不可核对。<a href="">重新读取</a></p>';
  return '<details><summary>可引用的公开版本和定位</summary><dl>'+references.map(ref=>
    '<dt>'+esc(ref.label)+'</dt><dd>版本 <code>'+esc(ref.versionId)+'</code>，定位 <code>'+esc(ref.locator)+'</code></dd>'
  ).join('')+'</dl></details>';
}
export function operationsPage(tasks,hasMore,links=[],isHome=false,sessionMark='',sessionTtl=0,publicReferences){
  const navigation=links.filter(path=>Object.hasOwn(moduleNames,path)).map(path=>'<a href="'+path+'">'+moduleNames[path]+'</a>').join(' · ');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>内容与纠错工作台 · 达摩之门</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f3ec;color:#233c33;font:16px/1.75 system-ui}main{max-width:1000px;margin:auto;padding:24px 18px 70px}h1,h2{font-family:serif;font-weight:500}section,article{padding:22px;margin:18px 0;background:#fffefa;border:1px solid #cbd4c8;border-radius:12px}a{color:inherit}label{display:block;margin-top:12px}input,select,textarea,button{font:inherit;max-width:100%;padding:10px;border:1px solid #698073;border-radius:6px}input,select,textarea{width:100%;background:#fff;color:#233c33}button{min-height:44px;cursor:pointer;background:#345745;color:white;margin-top:12px}textarea{min-height:90px}.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}:focus-visible{outline:3px solid #96702f;outline-offset:3px}[role=alert]{white-space:pre-wrap;overflow-wrap:anywhere}small,.muted{color:#52665b}pre{white-space:pre-wrap;overflow-wrap:anywhere}.badge{display:inline-block;padding:3px 10px;border-radius:30px;background:#e9ede3}@media(max-width:600px){.row{grid-template-columns:1fr}section,article{padding:16px}}</style><main data-workbench-session="${esc(sessionMark)}" data-session-ttl="${esc(sessionTtl)}">${isHome?'':'<a href="/admin">← 运营后台</a>'}<h1>${isHome?'运营后台':'内容与纠错工作台'}</h1>${navigation?'<nav aria-label="运营模块">'+navigation+'</nav>':''}<p>记录问题、核对证据、保留处理历史。处理意见不会直接改写原文、发布内容或授予资料权限。</p><p role="alert" id="operation-status" aria-live="polite"></p><section><h2>提交资料问题</h2>${publicEvidenceHelp(publicReferences)}<form id="submit-task"${publicReferences?.length===0?' hidden':''}><label>标题<input name="title" required maxlength="160"></label><label>问题说明<textarea name="description" required maxlength="4000"></textarea></label><div class="row"><label>分类<select name="category"><option value="typo">错字/版本</option><option value="misquotation">误引</option><option value="rights">权利问题</option><option value="media">影音问题</option></select></label><label>版本标识<input name="versionId" required maxlength="100"></label></div><label>原文定位<input name="locator" required maxlength="160"></label><button>提交待处理任务</button></form></section><section><h2>任务队列</h2><form id="task-filter"><label>处理状态<select id="task-status-filter"><option value="">全部状态</option><option value="open">待处理</option><option value="triaged">已受理</option><option value="resolved">已处理</option><option value="rejected">已驳回</option></select></label><button type="submit">应用筛选／刷新列表</button></form><p class="muted">列表只显示当前授权范围。来源快照不是原文读取许可；权利问题必须接入权威许可流程后才能标记解决。</p><div id="task-list">${tasks.map(t=>`<article data-task="${esc(t.id)}"><span class="badge">${esc(t.institution&&t.status==='resolved'?'机构接入已审核':labels[t.status]||t.status)}</span><h3>${esc(t.title)}</h3>${t.institution?'<p>'+esc(t.institution.name)+' · 复审日 '+esc(t.institution.reviewOn)+' '+esc(reviewLabels[t.institutionReviewState]||'')+'</p>':''}<p>${esc(t.description.slice(0,240))}</p><p><small>修订 ${t.revision} · ${esc(t.evidence.versionId)} · ${esc(t.evidence.locator)}</small></p><button type="button" data-open="${esc(t.id)}">查看与处理</button></article>`).join('')||'<p>当前没有可见任务。</p>'}</div><button type="button" id="more-tasks" data-offset="25"${hasMore?'':' hidden'}>加载更多</button></section><section id="task-detail" hidden tabindex="-1"><h2>任务详情</h2><pre id="detail-text"></pre><form id="review-task"><label>处理状态<select name="status"><option value="triaged">受理</option><option value="rejected">驳回</option><option value="resolved">以新版本纠正（不直接改原文）</option></select></label><label>处理说明<textarea name="reason" required maxlength="2000"></textarea></label><fieldset id="institution-review" hidden disabled><legend>机构权利复核</legend><label>证明版本<input name="proofVersion" required maxlength="100"></label><label>证明定位<input name="proofLocator" required maxlength="160"></label><label>下次复审日（UTC）<input name="reviewOn" type="date" required></label><label>更新协议<textarea name="agreement" required maxlength="1200"></textarea></label></fieldset><div class="row" id="replacement"><label>替代版本（纠正时必填）<input name="versionId" maxlength="100"></label><label>替代定位<input name="locator" maxlength="160"></label></div><button>保存处理记录</button></form></section></main><script src="/_dharmagate/operations/client.js" defer></script></html>`;}
function client(){'use strict';const status=document.querySelector('#operation-status'),detail=document.querySelector('#task-detail'),review=document.querySelector('#review-task'),create=document.querySelector('#submit-task'),list=document.querySelector('#task-list');let current=null;let detailGeneration=0;const requests=new WeakMap();const say=text=>{status.textContent=text;};const errors={FUTURE_REVIEW_REQUIRED:'请选择将来的复审日期。',INSTITUTION_RIGHTS_NOT_CONFIRMED:'当前权利记录与证明或接入方式不匹配，请重新核对。',RIGHTS_SERVICE_UNAVAILABLE:'权利服务暂不可用，稍后重试。',STALE_REVISION:'任务已被其他人处理，请重新打开核对。',ACTION_DENIED:'当前身份没有这项操作权限。',AUTH_REQUIRED:'会话已过期，请重新登录。',AUTH_CHANGED:'身份或权限已变化，请重新登录核对。',IDEMPOTENCY_CONFLICT:'该请求已有不同内容的结果，请先刷新核对，勿重复新建。',EVIDENCE_NOT_CURRENT_OR_PERMITTED:'该证据版本目前未公开或未获准。',CORRECTED_SAME_WORK_VERSION_REQUIRED:'必须选同一作品的实际新内容版本。',RIGHTS_AUTHORITY_INTEGRATION_REQUIRED:'权利问题须接入权威许可流程，不能仅靠此按钮关闭。',MEDIA_ACCEPTANCE_INTEGRATION_REQUIRED:'影音问题须核对真实媒体验收结果，不能直接关闭。'};
 async function call(path,body){const response=await fetch(path,{method:body?'POST':'GET',headers:body?{'content-type':'application/json','x-dg-operations':'1','x-dg-workbench-session':document.querySelector('main').dataset.workbenchSession}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin'});if([401,403].includes(response.status))document.dispatchEvent(new Event('dg-operations-access-changed'));let data;try{data=await response.json();}catch{throw Error('服务未返回可核实结果，请刷新核对。');}if(!response.ok){throw Error(errors[data.error]||'操作未完成：'+(data.error||response.status));}return data;}
 function pending(form){if(!requests.has(form))requests.set(form,crypto.randomUUID());return requests.get(form);}
 function reviewFields(){
   const institution=Boolean(current?.institution),fields=document.querySelector('#institution-review');
   fields.hidden=!institution||review.elements.status.value!=='resolved';fields.disabled=fields.hidden;
   document.querySelector('#replacement').hidden=institution;
 }
 review.elements.status.addEventListener('change',reviewFields);
 function closeDetail(){detailGeneration++;current=null;detail.hidden=true;document.querySelector('#detail-text').textContent='';review.reset();requests.delete(review);}
 document.addEventListener('dg-operations-access-changed',()=>{closeDetail();create.reset();requests.delete(create);list.replaceChildren();document.querySelector('#more-tasks').hidden=true;});
 async function open(id){closeDetail();const generation=detailGeneration;const data=await call('/api/operations/tasks/'+encodeURIComponent(id));if(generation!==detailGeneration)return;current=data.task;const label={open:'待处理',triaged:'已受理',resolved:'已纠正',rejected:'已驳回'};const lines=[current.title,current.description,'修订 '+current.revision+' · '+label[current.status],'资料版本 '+current.evidence.versionId+' · '+current.evidence.locator];if(current.institution){
   const record=current.institution,modes={metadata:'仅元数据',link:'原站链接',fulltext:'授权全文版本'};
   const reviews={due:'已到复审日',rights_changed:'权利记录变化，请重新受理',unavailable:'权利状态待核对',current:'权利记录已核对'};
   label.resolved='接入已审核';lines[2]='修订 '+current.revision+' · '+label[current.status];
   lines.push(record.name+' · '+modes[record.mode],'资料标识 '+record.assetId,'更新协议 '+record.agreement,'复审日 '+record.reviewOn);
   if(record.sourceUrl)lines.push('原站链接 '+record.sourceUrl);
   if(reviews[data.institutionReviewState])lines.push(reviews[data.institutionReviewState]);
  }
  if(current.replacement)lines.push('纠正版本 '+current.replacement.versionId+' · '+current.replacement.locator);for(const event of data.events)lines.push(new Date(event.at).toLocaleString()+' · '+label[event.toStatus]+' · '+(event.fromStatus===null?'已提交':event.reason));document.querySelector('#detail-text').textContent=lines.join('\n');review.hidden=current.status==='rejected'||current.status==='resolved'&&!current.institution;detail.hidden=false;review.reset();
 const choices=review.elements.status.options;
 for(const choice of choices)choice.disabled=current.status==='resolved'?choice.value!=='triaged':current.status==='open'?choice.value==='resolved':choice.value==='triaged';
 choices[0].textContent=current.status==='resolved'?'重新受理复审':'受理';
 choices[2].textContent=current.institution?'确认机构接入协议':'以新版本纠正';
 review.elements.status.value=Array.from(choices).find(choice=>!choice.disabled)?.value||'';
 if(current.institution){review.elements.proofVersion.value=current.evidence.versionId;review.elements.proofLocator.value=current.evidence.locator;review.elements.reviewOn.value=current.institution.reviewOn;review.elements.agreement.value=current.institution.agreement;}
 reviewFields();requests.delete(review);detail.focus();say('已读取当前任务，请核对修订号。');}
 document.addEventListener('click',event=>{const button=event.target.closest('button[data-open]');if(button)open(button.dataset.open).catch(error=>say(error.message));});
 create.addEventListener('submit',async event=>{event.preventDefault();const f=new FormData(create),button=create.querySelector('button');button.disabled=true;try{const data=await call('/api/operations/tasks',{requestId:pending(create),title:f.get('title'),description:f.get('description'),category:f.get('category'),evidence:{versionId:f.get('versionId'),locator:f.get('locator')}});say('已保存任务 '+data.id+'。刷新列表可核对。');requests.delete(create);create.reset();await open(data.id);}catch(error){say(error.message+' 若连接中断，结果可能未确认；保留当前内容重试或刷新核对。');}finally{button.disabled=false;}});
 review.addEventListener('submit',async event=>{event.preventDefault();if(!current)return;say('正在核验并保存…');const f=new FormData(review),button=review.querySelector('button'),state=f.get('status'),body={requestId:pending(review),expectedRevision:current.revision,status:state,reason:f.get('reason')};if(state==='resolved'&&current.institution)body.institutionReview={proof:{versionId:f.get('proofVersion'),locator:f.get('proofLocator')},reviewOn:f.get('reviewOn'),agreement:f.get('agreement')};else if(state==='resolved')body.replacement={versionId:f.get('versionId'),locator:f.get('locator')};button.disabled=true;try{await call('/api/operations/tasks/'+encodeURIComponent(current.id)+'/review',body);requests.delete(review);await open(current.id);say('处理记录已保存；原文与权利未自动变更。');}catch(error){say(error.message+' 请核对任务当前状态。');}finally{button.disabled=false;}});

}
// Conceal a retained document until this exact browser session has been rechecked.
function watchWorkbenchSession(){
 const main=document.querySelector('main[data-workbench-session]');
 if(!main?.dataset.workbenchSession)return;
 const path=location.pathname,mark=main.dataset.workbenchSession;
 let generation=0,leaving=false;
 function conceal(){generation++;main.hidden=true;}
 function recover(){
   if(leaving)return;
   leaving=true;conceal();
   document.dispatchEvent(new Event('dg-operations-access-changed'));
   main.replaceChildren();
   location.replace(path);
 }
 async function check(){
   if(leaving||document.hidden)return;
   const token=++generation;
   try{
     const reply=await fetch(path,{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
     if(token!==generation)return;
     if(!reply.ok||reply.headers.get('x-dg-workbench-session')!==mark)return recover();
     main.hidden=false;
   }catch{if(token===generation)recover();}
 }
 window.addEventListener('pagehide',conceal);
 window.addEventListener('pageshow',e=>{if(e.persisted){conceal();check();}});
 document.addEventListener('visibilitychange',()=>{conceal();if(!document.hidden)check();});
 const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
 updates?.addEventListener('message',()=>{conceal();check();});
 document.addEventListener('dg-operations-access-changed',()=>{conceal();check();});
 setInterval(check,15000);
 const deadline=performance.now()+Number(main.dataset.sessionTtl);
 const expire=()=>{
   const left=deadline-performance.now();
   if(left<=0)recover();
   else setTimeout(expire,Math.min(left,2147483647));
 };
 expire();
}
export const operationsClient='('+client.toString()+')();('+mountOperationsQueue.toString()+')({document,fetch});('+watchWorkbenchSession.toString()+')();';
