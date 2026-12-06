import {operationsForm} from './form-body.mjs';
import {fail,safeId} from './model.mjs';
import {findDirectorySite} from '../earth/site-directory.mjs';
import {routeStops,routeNotesHref} from '../earth/walk-text-route.mjs';

import {createWaymarkSubmissions} from './waymark-submissions.mjs';
import {waymarksAdmin,waymarksBase as base,contributionPath,reviewPath} from './waymark-paths.mjs';

const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const reasons={location:'地点对应有误',route:'路线已变更',other:'需管理员复核'};
const publicStatus=row=>row && ['approved','reported'].includes(row.status);
const idFor=site=>'waymark:'+site;
const siteFor=id=>typeof id==='string' && /^DG-\d{2}$/.test(id) && findDirectorySite('/monastery/earth/sites/'+id);
const stateNames={approved:'已批准',reported:'收到举报，待复审',withdrawn:'已撤回'};

const formValues=request=>operationsForm(request,['action','requestId','revision','version','reason','actorStamp','stop','kind','note','submission'],2048);

export function createWaymarks({store,principal,origin,digest,clock,headers,sameActor}){
  async function source(siteId){
    const site=siteFor(siteId);
    const stops=site && routeStops(siteId);
    if(!stops?.length)return null;
    return {site,stops,version:await digest(stops.map(({area,index,name,note,anchor})=>[area,index,name,note,anchor]))};
  }
  function form(record,version,action,label,extra=''){
    const hidden={requestId:crypto.randomUUID(),revision:record?.revision||0,version,action};
    return '<form method="post">'+Object.entries(hidden).map(([k,v])=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">').join('')+extra+'<button>'+label+'</button></form>';
  }
  const htmlFor=(request,title,body,status=200)=>new Response(request.method==='HEAD'?null:'<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><main><h1>'+esc(title)+'</h1>'+body+'</main></html>',{status,headers:{...headers,'referrer-policy':'same-origin','content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
  const submissions=createWaymarkSubmissions({store,principal,origin,digest,clock,headers,sameActor,source,esc,formValues,htmlFor});
  return async function handle(request,env,ctx){
    const url=new URL(request.url),admin=url.pathname===waymarksAdmin,listing=url.pathname===base;
    if(url.pathname===contributionPath||url.pathname===reviewPath)return submissions.route(request,env,ctx);
    const html=(...args)=>htmlFor(request,...args);
    const siteId=admin?url.searchParams.get('site'):url.pathname.slice(base.length+1);
    if(url.origin!==origin)fail(400,'INVALID_ORIGIN');
    if([...url.searchParams.keys()].some(k=>!(admin&&k==='site'||!admin&&!listing&&k==='markers'&&/^\d{1,6}$/.test(url.searchParams.get(k)))||url.searchParams.getAll(k).length!==1))fail(400,'INVALID_QUERY');
    const posting=request.method==='POST';
    if(!['GET','HEAD','POST'].includes(request.method)||posting&&(listing||admin&&!siteId))fail(405,'METHOD_NOT_ALLOWED');
    const action=admin?'operations.review':'operations.submit';
    const taskId=siteId?idFor(siteId):undefined;
    async function identity(){
      const actor=await principal(request,action,taskId,env,ctx);
      if(admin&&actor.scope!=='all')fail(403,'ACTION_DENIED');
      return actor;
    }
    const actor=(admin||posting)?await identity():null;
    const revalidate=async()=>{if(actor&&!sameActor(actor,await identity()))fail(403,'AUTH_CHANGED');};

    if(listing||admin&&!siteId){
      const rows=await store.list({category:'waymark',limit:81,offset:0});
      const links=[];
      for(const row of rows){
        const current=await source(row.siteId);
        if(current&&(admin||publicStatus(row)&&current.version===row.version))links.push('<li><a href="'+(admin?waymarksAdmin+'?site=':base+'/')+row.siteId+'">'+esc(current.site.name)+'</a></li>');
      }
      await revalidate();
      return html(admin?'管理社区路标':'已批准的社区路线',(admin?'<p><a href="'+reviewPath+'">查看路标投稿</a></p><form><label>道场编号 <input name="site" required pattern="DG-[0-9]{2}" placeholder="DG-52"></label><button>查看路线</button></form>':'')+(links.length?'<ul>'+links.join('')+'</ul>':'<p>尚无可列出的路线。</p>')+(admin?'':'<p><a href="'+contributionPath+'">投稿路标</a></p>'));
    }
    const current=await source(siteId);
    if(!current)fail(404,'ROUTE_NOT_FOUND');
    const row=await store.get(taskId);
    if(row && row.category!=='waymark')fail(409,'TASK_CONFLICT');
    const visible=publicStatus(row)&&row.version===current.version;
    if(!posting){
      if(!admin&&!visible)return html('社区路线暂不可用','<p>可查看其他已批准路线。</p><a href="'+base+'">返回社区路线</a>',404);
      const stops='<ol>'+current.stops.map(s=>'<li><a href="'+esc(routeNotesHref(siteId,s.area,s.index,'zh'))+'">'+esc(s.name[0])+'</a></li>').join('')+'</ol>';
      const report=form(row,current.version,'report','提交举报','<label>原因 <select name="reason">'+Object.entries(reasons).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>');
      await revalidate();
      const status=row?(publicStatus(row)&&!visible?'路线版本已变更，待复审':stateNames[row.status]):'待首次批准';
      return html(current.site.name+' · 社区路标',admin?'<p>'+status+'</p>'+(visible?'<p><a href="'+base+'/'+siteId+'">打开可分享路线</a></p>':'')+(row?.reportReason?'<p>举报原因：'+esc(reasons[row.reportReason])+'</p>':'')+stops+form(row,current.version,'approve','批准当前路线')+(row&&row.status!=='withdrawn'?form(row,current.version,'withdraw','撤回路标'):''):
        stops+await submissions.published(siteId,current,Number(url.searchParams.get('markers')||0))+'<p><a href="'+contributionPath+'?site='+siteId+'">为本路线投稿</a></p>'+(row.status==='reported'?'<p>举报已提交复审。</p>':report)+'<p><a href="'+base+'">返回社区路线</a></p>');
    }
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')fail(403,'CSRF_REJECTED');
    const f=await formValues(request);
    if(Object.keys(f).some(k=>!['action','requestId','revision','version','reason'].includes(k))||!(admin?['approve','withdraw']:['report']).includes(f.action)||!safeId(f.requestId)||!/^(0|[1-9]\d{0,9})$/.test(f.revision)||!/^[0-9a-f]{64}$/.test(f.version)||
       (f.action==='report'?!Object.hasOwn(reasons,f.reason):f.reason!==undefined))fail(400,'INVALID_FORM');
    const fingerprint=await digest([taskId,f.action,f.revision,f.version,f.reason||null]);
    const redirect=()=>new Response(null,{status:303,headers:{...headers,location:admin?waymarksAdmin+'?site='+siteId:base}});
    const prior=await store.receipt(actor.subject,f.requestId);
    if(prior){if(prior.digest!==fingerprint)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return redirect();}
    if(Number(f.revision)!==(row?.revision||0)||f.version!==current.version)fail(409,'STALE_REVISION');
    if(f.action==='report'&&(!visible||row.status==='reported')||f.action==='withdraw'&&!row)fail(409,'INVALID_TRANSITION');
    const status={approve:'approved',withdraw:'withdrawn',report:'reported'}[f.action];
    const at=clock(),revision=Number(f.revision)+1;
    const task={id:taskId,category:'waymark',siteId,owner:row?.owner||actor.subject,status,revision,version:current.version,...(f.reason?{reportReason:f.reason}:{}),updatedAt:at,createdAt:row?.createdAt||at};
    await store.commit({requestId:f.requestId,digest:fingerprint,task,expectedRevision:revision-1,result:{revision,status},
      event:{at,actor:actor.subject,action:f.action,version:current.version,...(f.reason?{reason:f.reason}:{})}},
      {request,actor,taskId,action,env,ctx,evidencePins:[],revalidate});
    await revalidate();
    return redirect();
  };
}
