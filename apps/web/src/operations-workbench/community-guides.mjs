import {assetPath,checkGuideAsset} from './guide-release.mjs';
import {fail,safeId} from './model.mjs';
import {operationsForm} from './form-body.mjs';
import {guideEditor,guideReview,guidePublic} from './guide-paths.mjs';
import {routeStops,routeNotesHref} from '../earth/walk-text-route.mjs';
import {sites} from '../earth/site-directory-data.mjs';

const category='community-guide';
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fields=['op','requestId','actorStamp','revision'];
const slots=Array.from({length:5},(_,i)=>i+1);
const text=(value,limit)=>typeof value==='string' && value.length<=limit && !/[\x00-\x1f\x7f]/.test(value);
const states={draft:'草稿',pending:'待审',published:'已发布'};
const points=new Map(sites.flatMap(site=>routeStops(site.id).map(stop=>[
  site.id+'.'+stop.area+'.'+stop.index,
  {title:site.name+' · '+stop.name[0],href:routeNotesHref(site.id,stop.area,stop.index,'zh')}
])));
function readDraft(f){
  if(!text(f.title,80)||!f.title.trim())fail(400,'INVALID_TITLE');
  const modules=[];
  for(const n of slots){
    const key=f['stop'+n]||'',note=f['note'+n]||'';
    if(!text(note,120)||(!key&&note.trim())||(key&&!points.has(key))||modules.some(m=>m.key===key))fail(400,'INVALID_MODULE');
    if(key)modules.push({key,note:note.trim()});
  }
  if(!modules.length)fail(400,'EMPTY_GUIDE');
  const asset=assetPath(f.asset);
  return {title:f.title.trim(),modules,...(asset?{asset}:{})};
}
function renderGuide(guide){
  const items=guide.modules.map(({key,note})=>{
    const point=points.get(key);
    return '<li>'+(point?'<a href="'+esc(point.href)+'">'+esc(point.title)+'</a>':'原观察点目前不可用')+(note?'<p>'+esc(note)+'</p>':'')+'</li>';
  });
  return '<h2>'+esc(guide.title)+'</h2><ol>'+items.join('')+'</ol>';
}
function releaseAssetReceipt(release){
  if(!release.asset)return '';
  let pin;
  try{pin=JSON.parse(release.assetPin);}catch{}
  if(!Array.isArray(pin)||pin[0]!==release.asset||typeof pin[4]!=='string'||!/^"[a-f0-9]{64}"$/.test(pin[4]))return '<p>该历史附件没有完整的许可记录。</p>';
  return '<details><summary>批准时的附件许可记录</summary><dl><dt>附件路径</dt><dd>'+esc(release.asset)+'</dd><dt>许可修订</dt><dd>'+esc(pin[1])+'</dd><dt>许可证明 SHA-256</dt><dd>'+esc(pin[2])+'</dd><dt>文件 SHA-256</dt><dd>'+esc(pin[4].slice(1,-1))+'</dd></dl></details>';
}
function editFields(draft){
  return '<label>导览标题 <input name="title" required maxlength="80" value="'+esc(draft?.title||'')+'"></label>'+
    '<label>许可附件（可选，填写本站公开资产路径）<input name="asset" maxlength="400" value="'+esc(draft?.asset||'')+'"></label>'+
    slots.map(n=>{
      const module=draft?.modules[n-1];
      const options=[...points.entries()].map(([key,value])=>'<option value="'+esc(key)+'"'+(module?.key===key?' selected':'')+'>'+esc(value.title)+'</option>').join('');
      return '<fieldset><legend>第 '+n+' 站</legend><label>观察点 <select name="stop'+n+'"><option value="">留空</option>'+options+'</select></label>'+
        '<label>本站说明 <input name="note'+n+'" maxlength="120" value="'+esc(module?.note||'')+'"></label></fieldset>';
    }).join('');
}
export function createCommunityGuides({store,rightsLedger,principal,origin,digest,clock,headers,sameActor}){
  return async function handle(request,env,ctx,assetStorage){
    const u=new URL(request.url),review=u.pathname===guideReview,publicView=u.pathname.startsWith(guidePublic),post=request.method==='POST';
    const id=publicView?u.pathname.slice(guidePublic.length):u.searchParams.get('id'),page=u.searchParams.get('page')||'0';
    if(u.origin!==origin)fail(400,'INVALID_ORIGIN');
    if(!['HEAD','GET','POST'].includes(request.method)||publicView&&post||review&&post&&!id)fail(405,'METHOD_NOT_ALLOWED');
    const view=u.searchParams.get('view')||'',before=u.searchParams.get('before')||'2147483647';
    if([...u.searchParams.keys()].some(k=>!(publicView?['view','rev']:['page','id','view','before']).includes(k)||u.searchParams.getAll(k).length!==1)||
      !['',...(publicView?['asset']:['history',...(review&&!id?['published','withdrawn']:[])])].includes(view)||view==='history'&&!id||u.searchParams.has('before')&&view!=='history'||
      publicView&&(view==='asset'?!/^\d{1,10}$/.test(u.searchParams.get('rev')||''):u.searchParams.has('rev'))||
      id!==null&&!/^guide-[a-f0-9]{64}$/.test(id)||!/^\d{1,5}$/.test(page)||!/^\d{1,10}$/.test(before))fail(400,'INVALID_QUERY');
    const html=(title,body,status=200)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><main><h1>'+esc(title)+'</h1>'+body+'</main></html>',
      {status,headers:{...headers,'content-type':'text/html; charset=utf-8','referrer-policy':'same-origin','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
    const row=id?await store.get(id):null;
    const assetContext={ledger:rightsLedger,storage:assetStorage,origin,clock,env};
    const unavailable=()=>html('导览暂不可用','<a href="/monastery/earth/chapters">返回章节地图</a>',404);
    if(publicView){
      const pub=row?.category===category&&row.published;
      if(!pub||view==='asset'&&(!pub.asset||Number(u.searchParams.get('rev'))!==pub.revision))return unavailable();
      if(pub.asset){
        try{
          const checked=await checkGuideAsset(pub.asset,{...assetContext,method:view==='asset'?request.method:'HEAD'});
          if(checked.pin!==pub.assetPin||(await store.get(id))?.published?.revision!==pub.revision){
            await checked.response.body?.cancel();return unavailable();
          }
          if(view==='asset')return checked.response;
        }catch{return unavailable();}
      }
      return html('社区导览',renderGuide(pub)+(pub.asset?'<p><a href="?view=asset&amp;rev='+pub.revision+'">下载已许可附件</a></p>':''));
    }
    const action=review?'guide.review':'guide.edit';
    async function who(taskId){
      const actor=await principal(request,action,taskId,env,ctx);
      if(review&&actor.scope!=='all')fail(403,'GUIDE_REVIEW_DENIED');
      return actor;
    }
    let actor;
    try{actor=await who(id);}catch(error){if(!post&&error.status===401&&!(request.headers.get('accept')||'').includes('text/html'))return html('请先登录','<a href="/zh/login">前往主站登录</a>',401);throw error;}
    if(id&&(!row||row.category!==category||!review&&row.owner!==actor.subject||review&&!post&&row.status!=='pending'&&view!=='history'))fail(404,'GUIDE_NOT_FOUND');
    let taskId=id;
    const revalidate=async()=>{if(!sameActor(actor,await who(taskId)))fail(403,'AUTH_CHANGED');};
    const stamp=key=>digest([action,id,actor.subject,actor.sessionRevision,key]);
    async function form(op,label,body=''){
      const requestId=crypto.randomUUID(),meta={op,revision:row?.revision||0,requestId,actorStamp:await stamp(requestId)};
      return '<form method="post">'+Object.entries(meta).map(([k,v])=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">').join('')+body+'<button>'+label+'</button>'+(op==='save'?'<button name="intent" value="preview">预览当前编辑</button>':'')+'</form>';
    }
    const dest=review?guideReview:guideEditor;
    if(!post){
      let body='';
      if(!id){
        const released=['published','withdrawn'].includes(view);
        const rows=released?await store.guideReleases(Number(page)*20,view==='withdrawn'):await store.list({category,...(review?{status:'pending'}:{owner:actor.subject}),limit:21,offset:Number(page)*20});
        if(review)body+='<nav><a href="'+guideReview+'">待审导览</a> · <a href="'+guideReview+'?view=published">管理已发布导览</a> · <a href="'+guideReview+'?view=withdrawn">查看已撤回导览</a></nav>';
        body+=review?'':'<h2>新建导览</h2>'+await form('save','保存草稿',editFields());
        body+='<h2>'+(released?(view==='withdrawn'?'已撤回导览':'已发布导览'):review?'待审导览':'我的导览')+'</h2><ul>'+rows.slice(0,20).map(r=>'<li><a href="'+dest+'?id='+r.id+(released?'&amp;view=history':'')+'">'+esc(released?r.title:r.draft.title)+'</a> '+(released?'':states[r.status])+'</li>').join('')+'</ul>';
        if(!rows.length)body+='<p>当前没有导览。</p>';
        if(Number(page))body+='<a href="'+dest+(released?'?view='+view+'&amp;page=':'?page=')+(Number(page)-1)+'">上一页</a>';
        if(rows.length>20)body+='<a href="'+dest+(released?'?view='+view+'&amp;page=':'?page=')+(Number(page)+1)+'">下一页</a>';
      }else if(view==='history'){
        const events=await store.guideHistory(id,Number(before));
        if(review&&!row.published&&!events.length&&!u.searchParams.has('before'))fail(404,'GUIDE_NOT_FOUND');
        body='<h2>审校与发布历史</h2>';
        if(row.published)body+='<p>当前公开修订 '+row.published.revision+'</p>'+renderGuide(row.published);
        for(const event of events.slice(0,20)){
          body+='<article><h3>'+esc(event.action==='approve'?'批准发布':event.action==='return'?'退回修改':'撤回发布')+' · 修订 '+event.revision+'</h3><p>'+esc(event.actor)+' · '+esc(new Date(event.at).toISOString())+'</p>';
          if(event.reason)body+='<p>'+(event.action==='return'?'修改意见：':'撤回说明：')+esc(event.reason)+'</p>';
          if(event.release)body+=renderGuide(event.release)+releaseAssetReceipt(event.release);
          else if(event.action==='approve')body+='<p>旧回执仅保留批准记录。</p>';
          if(event.previous)body+='<details><summary>此前公开版本 '+event.previous.revision+'</summary>'+renderGuide(event.previous)+'</details>';
          body+='</article>';
        }
        if(events.length>20)body+='<a href="?id='+id+'&amp;view=history&amp;before='+events[19].revision+'">更早记录</a>';
        if(review&&row.published)body+=await form('withdraw','撤回公开版本','<label>撤回说明 <input name="reason" maxlength="120" required></label>');
        body+='<p><a href="'+dest+'">返回工作台</a></p>';
      }else{
        body+='<p><a href="?id='+id+'&amp;view=history">查看发布历史</a></p>';
        body+='<p>'+states[row.status]+' · 修订 '+row.revision+'</p><section aria-label="草稿预览">'+renderGuide(row.draft)+'</section>';
        if(!review&&row.reviewNote)body+='<p>上次退回的修改意见：'+esc(row.reviewNote)+'</p>';
        if(row.draft.asset){
          body+='<p>待审附件 <code>'+esc(row.draft.asset)+'</code></p>';
          try{await checkGuideAsset(row.draft.asset,assetContext);body+='<p>已核对附件字节和当前展示、下载许可。</p>';}
          catch{body+='<p>附件许可或文件暂无法核实，无法批准发布。</p>';}
        }
        if(row.published)body+='<a href="'+guidePublic+id+'">打开目前公开版本</a>';
        if(review&&row.status==='pending')body+=await form('approve','批准发布')+await form('return','退回修改','<label>修改意见（可选） <input name="reason" maxlength="120"></label>');
        if(!review&&row.status!=='pending')body+=await form('save','保存编辑',editFields(row.draft))+(row.status==='draft'?await form('submit','交由他人审核'):'');
        body+='<p><a href="'+dest+'">返回工作台</a></p>';
      }
      await revalidate();return html(review?'导览审核':'导览编辑',body);
    }
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')fail(403,'CSRF_REJECTED');
    const moduleFields=['title','asset',...slots.flatMap(n=>['stop'+n,'note'+n])];
    const f=await operationsForm(request,[...fields,'reason','intent',...moduleFields],8192);
    if(!(review?['approve','return','withdraw']:['save','submit']).includes(f.op)||!safeId(f.requestId)||!/^\d{1,10}$/.test(f.revision)||
       fields.some(k=>!(k in f))||f.op!=='save'&&moduleFields.some(k=>k in f))fail(400,'INVALID_FORM');
    if(f.intent!==undefined&&(f.intent!=='preview'||f.op!=='save'||review||view))fail(400,'INVALID_PREVIEW');
    if(f.op==='withdraw'&&(view!=='history'||!text(f.reason,120)||!f.reason.trim()))fail(400,'INVALID_WITHDRAWAL');
    if(f.reason!==undefined&&(!['withdraw','return'].includes(f.op)||!text(f.reason,120)))fail(400,'INVALID_REASON');
    const reviewNote=f.op==='return'?f.reason?.trim()||'':'';
    if(f.actorStamp!==await stamp(f.requestId))fail(403,'FORM_IDENTITY_CHANGED');
    taskId=id||'guide-'+await digest([actor.subject,f.requestId]);
    const draft=f.op==='save'?readDraft(f):null;
    if(f.intent==='preview'){
      if(Number(f.revision)!==(row?.revision||0))fail(409,'STALE_REVISION');
      if(row?.status==='pending')fail(409,'INVALID_TRANSITION');
      const body='<p>仅自己可见。本次预览尚未保存。</p><section aria-label="当前编辑预览">'+renderGuide(draft)+'</section>'+
        '<h2>继续编辑</h2>'+await form('save',row?'保存编辑':'保存草稿',editFields(draft))+
        '<p><a href="'+dest+(id?'?id='+id:'')+'">放弃本次编辑</a></p>';
      await revalidate();
      return html('预览当前编辑',body);
    }
    const fingerprint=await digest([taskId,f.op,f.revision,draft,...(f.op==='withdraw'?[f.reason]:reviewNote?[reviewNote]:[])]);
    const redirect=()=>new Response(null,{status:303,headers:{...headers,location:review?guideReview:dest+'?id='+taskId}});
    const prior=await store.receipt(actor.subject,f.requestId);
    if(prior){if(prior.digest!==fingerprint)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return redirect();}
    if(Number(f.revision)!==(row?.revision||0))fail(409,'STALE_REVISION');
    if(f.op==='withdraw'&&!row?.published||review&&f.op!=='withdraw'&&row?.status!=='pending'||!review&&row?.status==='pending'||f.op==='submit'&&row?.status!=='draft')fail(409,'INVALID_TRANSITION');
    if(f.op==='approve'&&row.owner===actor.subject)fail(403,'INDEPENDENT_REVIEWER_REQUIRED');
    const assetPublication=f.op==='approve'&&row.draft.asset;
    const assetPin=assetPublication?(await checkGuideAsset(assetPublication,assetContext)).pin:null;
    const checkCommit=async()=>{
      await revalidate();
      if(assetPublication&&(await checkGuideAsset(assetPublication,assetContext)).pin!==assetPin)fail(409,'GUIDE_ASSET_CHANGED');
    };
    const at=clock(),revision=Number(f.revision)+1,status={save:'draft',submit:'pending',return:'draft',approve:'published',withdraw:row?.status==='published'?'draft':row?.status}[f.op];
    const task={...row,id:taskId,category,owner:row?.owner||actor.subject,revision,status,updatedAt:at,createdAt:row?.createdAt||at,draft:draft||row.draft,
      ...(f.op==='return'?{reviewNote}:f.op==='approve'?{reviewNote:null}:{}),
      ...(f.op==='approve'?{published:{...row.draft,revision,...(assetPin?{assetPin}:{})}}:f.op==='withdraw'?{published:null,lastWithdrawn:{title:row.published.title,revision:row.published.revision}}:{})};
    await store.commit({task,requestId:f.requestId,digest:fingerprint,expectedRevision:Number(f.revision),result:{id:taskId,revision,status},
      event:{actor:actor.subject,action:f.op,at,revision,...(f.op==='approve'?{release:task.published}:{}),...(f.op==='withdraw'?{reason:f.reason.trim()}:reviewNote?{reason:reviewNote}:{}),...(['approve','withdraw'].includes(f.op)&&row?.published?{previous:row.published}:{})}}, {actor,taskId,action,env,ctx,request,evidencePins:[],revalidate:checkCommit});
    await revalidate();return redirect();
  };
}
