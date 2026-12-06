import {watchStewardAccess} from '../earth/steward-client.mjs';
import {sites} from '../earth/site-directory-data.mjs';
import {regions} from '../earth/directory-filters.mjs';

export const stewardQueuePath='/admin/stewards';
export const stewardQueueStatus='/api/operations/stewards/status';
export function queueBinding(actor,site,digest){
  return digest(['steward-queue',actor.sessionRevision,actor.scope,site||'']).then(sessionId=>({sessionId,user:{id:actor.subject}}));
}
export const stewardQueueScript='/_dharmagate/operations/steward-queue.js';
const directory=new Map(sites.map(site=>[site.id,site]));
const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function pendingUrl(site,after){
  const query=new URLSearchParams();
  if(site)query.set('site',site);
  if(after)query.set('after',after.createdAt+'.'+after.id);
  return stewardQueuePath+(query.size?'?'+query:'');
}
function decisionsUrl(site,task,after){
  const q=new URLSearchParams({history:'1'});if(site)q.set('site',site);
  if(task)q.set('task',task);if(after)q.set('after',after.updatedAt+'.'+after.id);
  return stewardQueuePath+'?'+q;
}
function decisionLabel(status,l){return status==='approved'?l('已通过','Approved'):l('未通过','Not approved');}
function siteLabel(siteId,en){
  const site=directory.get(siteId);
  return site?siteId+' · '+(en?site.english:site.name)+' · '+regions.get(site.region)[en?1:0]:siteId;
}
const time=value=>'<time datetime="'+new Date(value).toISOString()+'">'+new Date(value).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,' UTC')+'</time>';
function languageLink(en,switchUrl){return '<a href="'+escape(switchUrl)+'" hreflang="'+(en?'zh':'en')+'" lang="'+(en?'zh':'en')+'">'+(en?'中文':'English')+'</a>';}
function shell(content,en,switchUrl,l){
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+l('道场主理人审核','Site steward review')+'</title>'+
    '<style>*{box-sizing:border-box}body{margin:0;font:1rem/1.6 system-ui;color:#233c33;background:#f5f3ec}main{max-width:52rem;padding:1.25rem;margin:auto;overflow-wrap:anywhere}article{border-top:1px solid #789285;padding:1rem 0}button,a,select{font:inherit;max-width:100%;padding:.5em;min-height:44px}a{color:inherit;display:inline-block}:focus-visible{outline:3px solid #765720}blockquote{margin:.5em 0;white-space:pre-wrap}</style>'+
    '<main><a href="/admin/workbench">'+l('返回运营工作台','Back to operations')+'</a>'+(switchUrl?languageLink(en,switchUrl):'')+'<h1>'+l('道场主理人审核','Site steward review')+'</h1><p id="queue-feedback" tabindex="-1" role="status" aria-live="polite"></p>'+content+'</main><script src="'+stewardQueueScript+'" defer></script></html>';
}
export function createStewardQueue({store,principal,sameActor,headers,ready,formTokens,digest,canReviewSiteRecord}){
  return async(request,env,ctx)=>{
    const url=new URL(request.url),query=url.searchParams,site=query.get('site');
    const en=query.get('lang')==='en',l=(zh,english)=>en?english:zh;
    const withLanguage=path=>en?path+(path.includes('?')?'&':'?')+'lang=en':path;
    const siteName=id=>siteLabel(id,en),link=(...args)=>withLanguage(pendingUrl(...args)),historyLink=(...args)=>withLanguage(decisionsUrl(...args));
    const languageInput=en?'<input type="hidden" name="lang" value="en">':'';
    const statusOnly=url.pathname===stewardQueueStatus,historyMode=query.get('history')==='1',detail=query.get('task');
    const json=(data,status=200)=>new Response(request.method==='HEAD'?null:JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json'}});
    const languageSwitch=status=>{
      const q=status===200?new URLSearchParams(query):new URLSearchParams();
      if(en)q.delete('lang');else q.set('lang','en');
      return stewardQueuePath+(q.size?'?'+q:'');
    };
    const respond=(status,body)=>statusOnly?json({error:{400:'INVALID_QUERY',401:'AUTH_REQUIRED',403:'ACTION_DENIED',503:'QUEUE_UNAVAILABLE'}[status]},status):new Response(request.method==='HEAD'?null:shell(body,en,status===200?null:languageSwitch(status),l),{status,headers:{...headers,'content-type':'text/html;charset=utf-8'}});
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
    const match=/^(\d{1,15})\.(steward\.[a-f0-9]{64})$/.exec(query.get('after')||'');
    if([...query.keys()].some(k=>!['site','after','history','task','lang'].includes(k)||query.getAll(k).length!==1)||
       query.has('lang')&&(statusOnly||!['en','zh'].includes(query.get('lang')))||query.has('site')&&site!==''&&!directory.has(site)||query.has('history')&&(!historyMode||statusOnly)||query.has('task')&&(!historyMode||!site||!/^steward\.[a-f0-9]{64}$/.test(detail)||query.has('after'))||
       query.has('after')&&(!match||!site&&!historyMode||statusOnly))return respond(400,'<p>'+l('队列地址无效。','Invalid queue address.')+'</p><a href="'+link()+'">'+l('打开全站队列','Open the site-wide queue')+'</a>');
    const safeRetry='<a href="'+escape(detail?historyLink(site):url.pathname+url.search)+'">'+l('重新读取当前队列','Reload this queue')+'</a>';
    const retry='<a href="'+escape(url.pathname+url.search)+'">'+l('重新读取当前队列','Reload this queue')+'</a>';
    try{
      if(!ready()||!store?.stewardQueue||!formTokens?.issue||!formTokens?.verify)throw Error('QUEUE_UNAVAILABLE');
      const resolve=()=>principal(request,'operations.review',undefined,env,ctx);
      const actor=await resolve();
      if(actor.scope!=='all')return respond(403,'<p role="alert">'+l('此账户没有全站审核权限。','This account cannot review applications across sites.')+'</p>'+safeRetry);
      const binding=await queueBinding(actor,site,digest),provided=request.headers.get('x-dg-steward-view');
      if(provided!==null&&!await formTokens.verify(provided,binding))return respond(403,'<p role="alert">'+l('审核会话已改变。','Your review session has changed.')+'</p>'+safeRetry);
      const viewToken=statusOnly?null:await formTokens.issue(binding);
      if(historyMode){
        const heading=detail?l('申请处理详情','Application decision'):l('已处理申请','Processed applications');
        const section='<section hidden id="queue-private" data-history="1" data-view="'+escape(viewToken)+'" data-site="'+escape(site||'')+'" data-expires="'+actor.expiresAt+'"><h2 id="queue-title" tabindex="-1">'+heading+'</h2>';
        let content;
        if(detail){
          const task=await store.get(detail);
          if(!sameActor(actor,await resolve()))return respond(403,'<p role="alert">'+l('审核权限已改变。','Your review access has changed.')+'</p>'+safeRetry);
          if(task?.category!=='steward'||task.siteId!==site||!['approved','rejected'].includes(task.status))return respond(404,'<p>'+l('此范围没有这条已处理的申请。','No processed application was found in this scope.')+'</p>');
          content='<article data-result="'+task.status+'" data-revision="'+task.revision+'"><h3>'+escape(siteName(site))+'</h3><p>'+decisionLabel(task.status,l)+' · '+l('修订','revision')+' '+task.revision+'</p><p>'+l('处理于','Decided at')+' '+time(task.updatedAt)+'</p></article><a href="'+escape(historyLink(site))+'">'+l('返回此地点的处理记录','Back to decisions for this site')+'</a>';
        }else{
          const rows=await store.stewardDecisions({site:site||null,after:match?{time:Number(match[1]),id:match[2]}:null});
          if(!sameActor(actor,await resolve()))return respond(403,'<p role="alert">'+l('审核权限已改变。','Your review access has changed.')+'</p>'+safeRetry);
          const scope='<form method="get">'+languageInput+'<input type="hidden" name="history" value="1"><label>'+l('按地点查看','Filter by site')+' <select name="site"><option value="">'+l('全站','All sites')+'</option>'+
            sites.map(s=>'<option value="'+s.id+'"'+(s.id===site?' selected':'')+'>'+escape(siteName(s.id))+'</option>').join('')+'</select></label><button>'+l('查看处理记录','Show decisions')+'</button></form>';
          const items=rows.slice(0,25).map(r=>'<li data-result="'+r.status+'" data-revision="'+r.revision+'"><a href="'+escape(historyLink(r.siteId,r.id))+'">'+escape(siteName(r.siteId))+' · '+decisionLabel(r.status,l)+' · '+l('修订','revision')+' '+r.revision+'</a> '+time(r.updatedAt)+'</li>').join('');
          content=scope+(items?'<ul>'+items+'</ul>':'<p>'+l('当前没有已处理的申请。','There are no processed applications here.')+'</p>')+(rows.length>25?'<a rel="next" href="'+escape(historyLink(site,null,rows[24]))+'">'+l('较早的处理记录','Earlier decisions')+'</a>':'');
        }
        return respond(200,section+languageLink(en,languageSwitch(200))+content+' · <a href="'+escape(link(site))+'">'+l('返回待审队列','Back to pending applications')+'</a> · '+retry+'</section>');
      }
      const {groups,rows}=await store.stewardQueue({site:site||null,details:!statusOnly&&!!site,after:match?{time:Number(match[1]),id:match[2]}:null});
      if(!sameActor(actor,await resolve()))return respond(403,'<p role="alert">'+l('审核权限已改变。','Your review access has changed.')+'</p>'+safeRetry);
      const visible=groups.filter(g=>directory.has(g.siteId)&&(!site||g.siteId===site)).sort((a,b)=>a.oldest-b.oldest||a.siteId.localeCompare(b.siteId));
      if(statusOnly)return json({sites:visible.map(({siteId,count,oldest})=>({siteId,count,oldest}))});
      let editor='';
      if(site && typeof canReviewSiteRecord==='function'){
        // The host owns the per-site editor and its grant. Queue permission alone cannot expose it.
        try{if(canReviewSiteRecord(request,site)===true)editor='<p><a href="/monastery/earth/sites/'+site+'/record-edits">'+l('审阅此地点的资料校正','Review this site’s record edits')+'</a></p>';}catch{}
      }
      const form='<form method="get" action="'+stewardQueuePath+'">'+languageInput+'<label>'+l('查看范围','Review scope')+' <select name="site"><option value="">'+l('全站待审申请','Pending applications across all sites')+'</option>'+
        sites.map(s=>'<option value="'+s.id+'"'+(s.id===site?' selected':'')+'>'+escape(siteName(s.id))+'</option>').join('')+'</select></label><button>'+l('打开队列','Open queue')+'</button></form>';
      const summary=visible.map(g=>'<li data-site="'+g.siteId+'" data-count="'+g.count+'" data-oldest="'+g.oldest+'"><a href="'+escape(link(g.siteId))+'">'+escape(siteName(g.siteId))+'</a> · '+l('待审','pending')+' '+g.count+' · '+l('最早','oldest')+' '+time(g.oldest)+'</li>').join('');
      const items=rows.slice(0,25).map(r=>'<article tabindex="0" aria-labelledby="title-'+escape(r.id)+'" aria-describedby="reason-'+escape(r.id)+'" data-task="'+escape(r.id)+'" data-revision="'+r.revision+'"><h3 id="title-'+escape(r.id)+'">'+escape(siteName(r.siteId))+
        '</h3><p>'+l('提交于','Submitted at')+' '+time(r.createdAt)+'</p><blockquote id="reason-'+escape(r.id)+'">'+escape(r.statement)+'</blockquote>'+
        (r.supplement?'<p>'+l('申请人补充','Additional information from the applicant')+'</p><blockquote>'+escape(r.supplement)+'</blockquote>':'')+
        '<label>'+l('请补充的事项','Information to request')+' <select data-supplement-topic><option value="source">'+l('资料来源','Source verification')+'</option><option value="plan">'+l('维护计划','Maintenance plan')+'</option></select></label> <button type="button" data-decision="needs-info">'+l('请申请人补充','Request additional information')+'</button> <button type="button" data-decision="approved">'+l('通过','Approve')+'</button> <button type="button" data-decision="rejected">'+l('未通过','Reject')+'</button><p role="status"></p></article>').join('');
      const next=rows.length>25?'<a rel="next" href="'+escape(link(site,rows[24]))+'">'+l('下一批待审申请','Next pending applications')+'</a>':'';
      const privateSection='<noscript>'+l('请启用 JavaScript 核对审核会话，再打开当前队列。','Enable JavaScript to verify the review session and open the queue.')+'</noscript><section hidden id="queue-private" data-view="'+escape(viewToken)+'" data-site="'+escape(site||'')+'" data-expires="'+actor.expiresAt+'">';
      return respond(200,privateSection+languageLink(en,languageSwitch(200))+form+'<a href="'+escape(historyLink(site))+'">'+l('已处理申请','Processed applications')+'</a><h2 id="queue-title" tabindex="-1">'+escape(site?siteName(site):l('全站待审申请','Pending applications across all sites'))+'</h2>'+editor+'<p>'+l('待审总数','Total pending')+' '+visible.reduce((sum,g)=>sum+g.count,0)+'</p>'+
        (summary?'<ul>'+summary+'</ul>':'')+retry+(site||match?'<a href="'+link()+'">'+l('返回全站待审队列','Back to all pending applications')+'</a>':'')+
        (match?'<a href="'+escape(link(site))+'">'+l('回到此范围第一批','First page for this scope')+'</a>':'')+
        (items||(!visible.length||site?'<p>'+l('当前页没有待审申请。','No pending applications on this page.')+'</p>':''))+next+'</section>');
    }catch(e){
      if(e.status===401)return respond(401,'<p role="alert">'+l('请先登录审核员账户。','Sign in with a reviewer account.')+'</p><a href="/'+(en?'en':'zh')+'/login" target="_blank" rel="noopener">'+l('登录','Sign in')+'</a>'+safeRetry);
      if(e.status===403)return respond(403,'<p role="alert">'+l('此账户没有审核权限。','This account does not have review access.')+'</p>'+safeRetry);
      return respond(503,'<p role="alert">'+l('暂时无法读取待审申请。','The review queue is temporarily unavailable.')+'</p>'+retry);
    }
  };
}

function mountQueue(watchAccess){
  const en=document.documentElement.lang==='en',l=(zh,english)=>en?english:zh;
  const main=document.querySelector('main'),feedback=document.querySelector('#queue-feedback');
  const section=document.querySelector('#queue-private');
  if(!section){const error=main.querySelector('[role=alert]');if(error){error.tabIndex=-1;error.focus();}watchAccess();return;}
  const messages={'#decision-needs-info':l('已请申请人补充，队列已刷新。','Additional information requested. The queue has refreshed.'),'#decision-approved':l('申请已通过，队列已刷新。','Application approved. The queue has refreshed.'),'#decision-rejected':l('申请未通过，队列已刷新。','Application not approved. The queue has refreshed.'),'#decision-conflict':l('这条申请已被处理，已重新读取队列。','Another reviewer processed this application. The queue has refreshed.')};
  let notice=history.state?.stewardDecision;
  if(notice)history.replaceState(null,'',location.pathname+location.search);
  let focusBatch=new URLSearchParams(location.search).has('after');
  const view=section.dataset.view,site=section.dataset.site,expires=Number(section.dataset.expires);
  const pagePath=location.pathname+location.search;
  const statusUrl='/api/operations/stewards/status'+(site?'?site='+encodeURIComponent(site):'');
  let active=true,sequence=0,refreshOnReturn=false;
  const retryKeys=new WeakMap();
  const expected=Array.from(section.querySelectorAll('li[data-site]'),li=>({
    siteId:li.dataset.site,count:Number(li.dataset.count),oldest:Number(li.dataset.oldest)
  }));
  function clear(message){
    active=false;sequence++;section.replaceChildren();section.remove();delete section.dataset.view;
    clearInterval(heartbeat);clearTimeout(expiry);
    feedback.textContent=message;
  }
  function deny(code){
    if(!active)return;
    clear(code===401?l('审核登录已过期，请重新登录。','Your review session expired. Sign in again.'):code===403?l('审核权限或账户已改变，请重新读取队列。','Your account or review access changed. Reload the queue.'):l('无法确认审核权限，请重新读取队列。','Review access could not be confirmed. Reload the queue.'));
    if(code===401){
      const login=document.createElement('a');login.href=en?'/en/login':'/zh/login';login.target='_blank';login.rel='noopener';login.textContent=l('登录审核员账户','Sign in as a reviewer');main.append(login);
    }
    const retry=document.createElement('a'),safe=new URL(pagePath,location.origin);
    safe.searchParams.delete('task');safe.searchParams.delete('after');
    retry.href=safe.pathname+safe.search;retry.textContent=l('重新读取当前队列','Reload this queue');main.append(retry);
    feedback.focus();
  }
  function reload(decision='',taskId=null){
    clear(l('正在重新读取队列…','Reloading the queue…'));
    history.replaceState(decision?{stewardDecision:{decision,view,taskId}}:null,'',pagePath);location.reload();
  }
  async function check(){
    if(!active||document.hidden)return;
    const ticket=++sequence;
    try{
      const response=await fetch(statusUrl,{cache:'no-store',headers:{'x-dg-steward-view':notice?.view||view},signal:AbortSignal.timeout(5000)});
      if(!active)return;
      if([401,403].includes(response.status)){deny(response.status);return;}
      if(ticket!==sequence)return;
      if(!response.ok){deny(503);return;}
      const result=await response.json();
      if(!active||ticket!==sequence)return;
      if(!section.dataset.history&&JSON.stringify(result.sites)!==JSON.stringify(expected)){reload();return;}
      section.hidden=false;
      if(notice&&messages[notice.decision]){
        feedback.textContent=messages[notice.decision];
        if(site&&notice.decision!=='#decision-needs-info'&&/^steward\.[a-f0-9]{64}$/.test(notice.taskId)){
          const final=document.createElement('a');
          final.href='/admin/stewards?'+new URLSearchParams({history:'1',site,task:notice.taskId,...(en?{lang:'en'}:{})});
          final.textContent=l('查看最终处理结果','View the final decision');feedback.append(' ',final);
        }
        feedback.focus();notice=null;focusBatch=false;
      }
      if(focusBatch){document.querySelector('#queue-title')?.focus();focusBatch=false;}
    }catch{if(active&&ticket===sequence)deny(503);}
  }
  const heartbeat=setInterval(check,15000);
  const expiry=setTimeout(()=>deny(401),Math.max(0,Math.min(2147483647,expires-Date.now())));
  window.addEventListener('focus',check);
  main.addEventListener('click',async event=>{
    const button=event.target.closest('[data-decision]'),row=button?.closest('article');
    if(!active||!row||row.getAttribute('aria-busy')==='true')return;
    const buttons=row.querySelectorAll('button,select'),status=row.querySelector('[role=status]');
    row.setAttribute('aria-busy','true');buttons.forEach(b=>b.disabled=true);status.textContent=l('正在保存审核决定…','Saving the decision…');
    const topic=button.dataset.decision==='needs-info'?row.querySelector('[data-supplement-topic]').value:null;
    if(retryKeys.get(button)?.topic!==topic)retryKeys.set(button,{topic,id:crypto.randomUUID()});
    try{
      const response=await fetch('/api/operations/stewards/'+encodeURIComponent(row.dataset.task)+'/review',{method:'POST',
        headers:{'content-type':'application/json','x-dg-operations':'1','x-dg-steward-view':view},body:JSON.stringify({status:button.dataset.decision,expectedRevision:Number(row.dataset.revision),...(topic?{supplementTopic:topic}:{}),requestId:retryKeys.get(button).id})});
      if(!active)return;
      if([401,403].includes(response.status)){deny(response.status);return;}
      if(response.ok||response.status===409){reload(response.ok?'#decision-'+button.dataset.decision:'#decision-conflict',row.dataset.task);return;}
      throw Error('RETRY');
    }catch{if(active){status.textContent=l('暂时无法确认结果。请重新读取当前队列，或重试此决定。','The result could not be confirmed. Reload the queue or retry this decision.');status.tabIndex=-1;status.focus();}}
    finally{if(active){row.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}}
  });
  function conceal(){
    if(active){clear(l('正在核对审核权限…','Checking review access…'));refreshOnReturn=true;}
  }
  const authChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
  function authChanged(){conceal();refreshOnReturn=true;if(!document.hidden)location.replace(pagePath);}
  window.addEventListener('dg:session-changed',authChanged);
  authChannel?.addEventListener('message',authChanged);
  window.addEventListener('pagehide',()=>{conceal();authChannel?.close();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.replace(pagePath);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal();else if(refreshOnReturn)location.replace(pagePath);else check();});
  check();
}
export const stewardQueueClient='('+mountQueue.toString()+')('+watchStewardAccess.toString()+');';
