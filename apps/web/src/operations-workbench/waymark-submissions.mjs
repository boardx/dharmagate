import {fail,safeId} from './model.mjs';
import {contributionPath,reviewPath,waymarksBase} from './waymark-paths.mjs';

const category='waymark-submission';
const kinds={direction:'转向提示',landmark:'地标辨认',access:'通行提示'};
const statuses={pending:'待审核',approved:'已批准',rejected:'未通过',withdrawn:'已撤回'};
const stopKey=s=>s.area+'.'+s.index;
const pageSize=20;

export function createWaymarkSubmissions({store,principal,origin,digest,clock,headers,sameActor,source,esc,formValues,htmlFor}){
  function input(key,value){return '<input type="hidden" name="'+key+'" value="'+esc(value)+'">';}
  function next(rows,url,query,offset){
    const link=(n,label)=>{const params=new URLSearchParams(query);params.set('offset',n);return '<a href="'+url+'?'+esc(params.toString())+'">'+label+'</a>';};
    return (offset?link(Math.max(offset-pageSize,0),'上一页'):'')+(rows.length>pageSize?link(offset+pageSize,'下一页'):'');
  }
  function label(row){
    return esc(kinds[row.kind])+' · '+esc(row.stopName)+' · '+esc(row.note);
  }
  async function published(siteId,current,offset){
    const rows=await store.list({category,status:'approved',siteId,version:current.version,offset,limit:pageSize+1});
    const url=waymarksBase+'/'+siteId;
    return (rows.length?'<section><h2>访客路标</h2><ul>'+rows.slice(0,pageSize).map(r=>'<li>'+label(r)+'</li>').join('')+'</ul></section>':'')+
      (offset?'<a href="'+url+'?markers='+Math.max(0,offset-pageSize)+'">上一页路标</a>':'')+
      (rows.length>pageSize?'<a href="'+url+'?markers='+(offset+pageSize)+'">下一页路标</a>':'');
  }
  async function activeRoute(siteId,version){
    const row=await store.get('waymark:'+siteId);
    return row?.category==='waymark'&&['approved','reported'].includes(row.status)&&row.version===version;
  }
  async function route(request,env,ctx){
    const u=new URL(request.url),review=u.pathname===reviewPath,post=request.method==='POST';
    if(u.origin!==origin)fail(400,'INVALID_ORIGIN');
    if(!['GET','HEAD','POST'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
    const allowed=review?['status','offset']:['site','offset'];
    const siteId=u.searchParams.get('site'),status=u.searchParams.get('status')||'pending',off=u.searchParams.get('offset')||'0';
    if([...u.searchParams.keys()].some(k=>!allowed.includes(k)||u.searchParams.getAll(k).length!==1)||
       !Object.hasOwn(statuses,status)||!/^\d{1,6}$/.test(off))fail(400,'INVALID_QUERY');
    const offset=Number(off),action=review?'operations.review':'operations.submit';
    async function identity(taskId){
      const actor=await principal(request,action,taskId,env,ctx);
      if(review&&actor.scope!=='all')fail(403,'ACTION_DENIED');
      return actor;
    }
    let taskId;
    let actor;
    try{actor=await identity();}
    catch(error){
      if(!post&&error.status===401)return htmlFor(request,'请先登录','<p>请使用主站账户登录后再打开此页。</p><a href="/zh/login">前往登录</a>',401);
      throw error;
    }
    const revalidate=async()=>{if(!sameActor(actor,await identity(taskId)))fail(403,'AUTH_CHANGED');};
    const stamp=(key,site)=>digest([actor.subject,actor.sessionRevision,action,key,site]);
    async function form(op,site,version,revision,id,body,button){
      const key=crypto.randomUUID();
      const meta={requestId:key,actorStamp:await stamp(key,site),version,revision,action:op,...(id?{submission:id}:{})};
      return '<form method="post">'+Object.entries(meta).map(([k,v])=>input(k,v)).join('')+body+'<button>'+button+'</button></form>';
    }
    if(!post){
      const rows=await store.list({category,...(review?{status}:{owner:actor.subject}),offset,limit:pageSize+1});
      let body='';
      if(review){
        body='<nav>'+Object.entries(statuses).map(([k,v])=>'<a href="'+reviewPath+'?status='+k+'">'+v+'</a>').join(' · ')+'</nav>';
      }else{
        body='<form><label>道场编号 <input name="site" placeholder="DG-52" pattern="DG-[0-9]{2}" required></label><button>选择地点</button></form>';
        if(siteId){
          const current=await source(siteId);if(!current)fail(404,'ROUTE_NOT_FOUND');
          const options=current.stops.map(s=>'<option value="'+esc(stopKey(s))+'">'+esc(s.name[0])+'</option>').join('');
          body+='<h2>'+esc(current.site.name)+'</h2>'+await form('submit',siteId,current.version,0,null,
            '<label>观察点 <select name="stop">'+options+'</select></label><label>提示类型 <select name="kind">'+
            Object.entries(kinds).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+
            '</select></label><label>公开说明（1 至 100 字）<textarea name="note" required maxlength="100"></textarea></label><p>请勿填写私人联系信息。审核通过后，说明会出现在该地点已批准的社区路线。</p>','提交审核');
        }
      }
      body+='<h2>'+(review?'投稿队列':'我的投稿')+'</h2>';
      if(!rows.length)body+='<p>当前没有投稿。</p>';
      for(const row of rows.slice(0,pageSize)){
        body+='<article><h3>'+esc(row.siteId)+' · '+statuses[row.status]+'</h3><p>'+label(row)+'</p>';
        if(review){
          body+='<a href="/admin/waymarks?site='+row.siteId+'">复核本站路线</a>';
          const current=await source(row.siteId);
          if(row.status==='pending'){
            if(current?.version!==row.version)body+='<p>路线版本已变更，请退回后重新投稿。</p>';
            else if(!await activeRoute(row.siteId,row.version))body+='<p>请先核准本站路线，再批准投稿。</p>';
            else body+=await form('approve',row.siteId,row.version,row.revision,row.id,'','批准投稿');
            body+=await form('reject',row.siteId,row.version,row.revision,row.id,'','退回投稿');
          }else if(row.status==='approved')body+=await form('withdraw',row.siteId,row.version,row.revision,row.id,'','撤回投稿');
        }
        body+='</article>';
      }
      body+=next(rows,u.pathname,review?{status}:siteId?{site:siteId}:{},offset);
      await revalidate();return htmlFor(request,review?'审核访客路标':'投稿访客路标',body);
    }
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')fail(403,'CSRF_REJECTED');
    const f=await formValues(request);
    const fields=['action','revision','requestId','actorStamp','version',...(review?['submission']:['stop','kind','note'])];
    if(Object.keys(f).length!==fields.length||fields.some(k=>!(k in f))||!safeId(f.requestId)||!/^[0-9a-f]{64}$/.test(f.version)||
       (review?!['approve','reject','withdraw'].includes(f.action)||!safeId(f.submission)||!/^[1-9]\d{0,9}$/.test(f.revision):
       f.action!=='submit'||f.revision!=='0'||!siteId||!Object.hasOwn(kinds,f.kind)||!f.note.trim()||f.note.length>100||/[\x00-\x1f\x7f]/.test(f.note)))fail(400,'INVALID_SUBMISSION');
    taskId=review?f.submission:'route-mark:'+await digest([actor.subject,f.requestId]);
    await revalidate();
    const priorRow=review?await store.get(taskId):null;
    if(review&&priorRow?.category!==category)fail(404,'NOT_FOUND');
    const site=review?priorRow.siteId:siteId;
    if(await stamp(f.requestId,site)!==f.actorStamp)fail(403,'FORM_IDENTITY_CHANGED');
    const fingerprint=await digest(fields.map(k=>[k,f[k]]).concat([['site',site]]));
    const redirect=()=>new Response(null,{status:303,headers:{...headers,location:review?reviewPath:contributionPath}});
    const prior=await store.receipt(actor.subject,f.requestId);
    if(prior){if(prior.digest!==fingerprint)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return redirect();}
    const current=await source(site),at=clock();
    let row;
    if(review){
      if(priorRow.revision!==Number(f.revision)||f.version!==priorRow.version)fail(409,'STALE_REVISION');
      if(priorRow.owner===actor.subject && f.action==='approve')fail(403,'INDEPENDENT_REVIEWER_REQUIRED');
      if(f.action==='withdraw'?priorRow.status!=='approved':priorRow.status!=='pending')fail(409,'INVALID_TRANSITION');
      if(f.action==='approve'&&current?.version!==priorRow.version)fail(409,'ROUTE_VERSION_CHANGED');
      if(f.action==='approve'&&!await activeRoute(site,priorRow.version))fail(409,'ROUTE_APPROVAL_REQUIRED');
      row={...priorRow,revision:priorRow.revision+1,updatedAt:at,status:{approve:'approved',reject:'rejected',withdraw:'withdrawn'}[f.action]};
    }else{
      if(!current||current.version!==f.version)fail(409,'ROUTE_VERSION_CHANGED');
      const stop=current.stops.find(s=>stopKey(s)===f.stop);
      if(!stop)fail(400,'INVALID_STOP');
      row={id:taskId,category,siteId:site,stop:f.stop,stopName:stop.name[0],kind:f.kind,note:f.note.trim(),version:f.version,status:'pending',
        revision:1,owner:actor.subject,createdAt:at,updatedAt:at};
    }
    const result={revision:row.revision,status:row.status};
    await store.commit({requestId:f.requestId,digest:fingerprint,task:row,expectedRevision:Number(f.revision),result,
      event:{actor:actor.subject,at,action:f.action,toStatus:row.status,version:row.version}}, {actor,taskId,action,request,env,ctx,evidencePins:[],revalidate});
    await revalidate();return redirect();
  }
  return {route,published};
}
