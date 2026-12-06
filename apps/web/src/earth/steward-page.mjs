import {mapContext,mapReturnHref} from './entry-actions.mjs';
import {directoryFilters} from './directory-filters.mjs';
import {isGuideTextView} from './guide-text-navigation.mjs';
import {stewardScript} from './steward-client.mjs';
export const stewardLimits=Object.freeze({min:20,max:1000});
function stewardContext(id,url) {
  if(!url)return {};
  const point=url.searchParams.getAll('point');
  return {...directoryFilters(url),...mapContext(url),...(isGuideTextView(url)?{view:'text'}:{}),
    ...(id==='DG-01'&&point.length===1&&['baoguo','wannian','huazang'].includes(point[0])?{point:point[0]}:{})};
}
export function stewardPath(id,lang,url) {
  const query=new URLSearchParams({lang:lang==='en'?'en':'zh'});
  for(const [key,value] of Object.entries(stewardContext(id,url)))if(value)query.set(key,value);
  return '/monastery/earth/sites/'+encodeURIComponent(id)+'/steward?'+query;
}
export function stewardSiteId(path){
  return /^\/monastery\/earth\/sites\/(DG-\d{2})\/steward\/?$/.exec(path)?.[1];
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function stewardStatement(value) {
  const statement=typeof value==='string'?value.trim():'';
  const count=Array.from(statement).length;
  if(!count)return {error:'empty'};
  if(count<stewardLimits.min)return {error:'short'};
  if(count>stewardLimits.max)return {error:'long'};
  return {statement};
}
const errors={
  empty:['请填写申请说明，空白不能提交。','Enter a statement before submitting. Blank space does not count.'],
  short:['说明过短。请补充你了解的地点资料或打算如何核对来源。','Your statement is too short. Add what you know about the site or how you would verify sources.'],
  long:['说明过长。请缩短后重新提交。','Your statement is too long. Shorten it and submit again.'],
  service:['服务暂时不可用，请稍后重试；若刚才已经提交，请先重新读取申请状态。','The service is temporarily unavailable. Retry shortly. If you just submitted, reload your application status first.'],
  denied:['当前账户未获申请权限。请核对账户或返回地点档案。','This account cannot apply. Check your account or return to the site profile.'],
  form:['申请表已失效。请重新打开此地点的表单。','This form is no longer valid. Open the application for this site again.'],
};
export function stewardPage(request,site,lang,{status=200,state='form',error,statement='',requestId='',draftKey='',draftSlot='',draftView='',supplementRevision=null,supplementTopic=null,expiresAt=null}={}){
  const en=lang==='en',l=(zh,english)=>en?english:zh,name=en?site.english:site.name;
  const url=new URL(request.url),context=stewardContext(site.id,url);
  const path=esc(stewardPath(site.id,lang,url)),profile=path.replace('/steward?','?');
  const mapLink=context.from?'<a data-map-return href="'+esc(mapReturnHref(site.id,lang,context.point,
    {...directoryFilters(url),view:context.view},context))+'">'+l('返回原地图地点','Return to this site on the map')+'</a> ':'';
  const title=l('道场主理人申请','Apply to steward a site');
  const reload='<a href="'+path+'">'+l('重新读取此地点的申请','Reload the application for this site')+'</a>';
  let body=error?'<p role="alert">'+esc(errors[error][en?1:0])+'</p>':'';
  if(state==='signin'){
    body+='<p>'+l('请在新标签页登录，然后返回此标签页继续申请。','Sign in in a new tab, then return to this tab to continue.')+'</p>'+
      '<a href="/'+lang+'/login" target="_blank" rel="noopener noreferrer">'+l('登录（新标签页）','Sign in (opens in a new tab)')+'</a> '+
      '<a href="'+path+'">'+l('我已登录，继续此地点的申请','I have signed in. Continue this application')+'</a>';
  }else if(state==='approved'||state==='rejected'){
    body+='<p role="status">'+(state==='approved'?l('你的申请已通过。','Your application has been approved.'):l('你的申请未通过。','Your application was not approved.'))+'</p>';
  }else if(state==='pending'){
    body+='<p role="status">'+l('你的申请已提交，等待审核。','Your application has been submitted and is awaiting review.')+'</p>'+reload;
  }else if(state==='unavailable'){body+=reload;}
  else{
    const supplement=state==='needs-info';
    if(supplement)body+='<h2>'+l('待补充','More information requested')+'</h2><p>'+(
      supplementTopic==='source'?l('审核员希望了解你将如何核对本地点资料的出处。','The reviewer asks how you would verify sources for this site.'):
      l('审核员希望了解你具体打算如何维护这个地点的资料。','The reviewer asks how you plan to maintain the information for this site.'))+'</p>';
    const invalid=['empty','short','long'].includes(error);
    body+='<form autocomplete="off" method="post" action="'+path+'"><input type="hidden" name="requestId" value="'+esc(requestId)+'">'+
      (supplement?'<input type="hidden" name="supplementRevision" value="'+Number(supplementRevision)+'">':'')+
      '<label for="statement">'+(supplement?l('补充说明','Additional information'):l('申请说明','Application statement'))+'</label>'+
      '<p id="limits">'+l('请说明你对这个地点的了解及维护计划。填写 '+stewardLimits.min+' 至 '+stewardLimits.max+' 个字符；首尾空白不计。','Explain your knowledge of the site and your maintenance plan in '+stewardLimits.min+' to '+stewardLimits.max+' characters. Leading and trailing whitespace is excluded.')+'</p>'+
      '<textarea id="statement" name="statement" rows="6" required aria-describedby="limits"'+(invalid?' aria-invalid="true" autofocus':'')+'>'+esc(statement)+'</textarea>'+
      '<button>'+(supplement?l('提交补充说明','Send additional information'):l('提交申请','Submit application'))+'</button></form><p id="draft-status" aria-live="polite"></p>'+(error==='service'?reload:'');
  }
  const html='<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(name)+' · '+title+'</title>'+
    '<style>*{box-sizing:border-box}body{margin:0;background:#f5f3ec;color:#233c33;font:1rem/1.65 system-ui}main{max-width:44rem;margin:auto;padding:1.25rem;overflow-wrap:anywhere}textarea{display:block;width:100%;font:inherit;padding:.6rem}button,a{font:inherit;min-height:44px;padding:.5rem;display:inline-flex;align-items:center}label{font-weight:600}a{color:inherit}:focus-visible{outline:3px solid #765720;outline-offset:3px}</style>'+
    '<main data-path="'+path+'"'+(draftKey?' data-draft-view="'+esc(draftView)+'" data-expires="'+Number(expiresAt)+'" data-draft-stage="'+(supplementRevision||'initial')+'" data-draft-key="'+esc(draftKey)+'" data-draft-slot="'+esc(draftSlot)+'"':'')+'><a href="'+profile+'">'+l('返回地点档案','Back to the site profile')+'</a> '+mapLink+'<a lang="'+(en?'zh':'en')+'" hreflang="'+(en?'zh':'en')+'" href="'+esc(stewardPath(site.id,en?'zh':'en',url))+'">'+(en?'中文':'English')+'</a><h1>'+title+'</h1><p><strong>'+esc(name)+'</strong> · '+site.id+'</p>'+
    '<p>'+l('主理人协助维护地点介绍、来源链接和更新日期。运营人员会结合地点与申请说明审核；提交后不会自动获得编辑权限。','Stewards maintain the site description, source links and update dates. The operations team reviews the site and statement. Submission does not grant editing access.')+'</p>'+body+'</main><script src="'+stewardScript+'" defer></script></html>';
  return new Response(request.method==='HEAD'?null:html,{status,headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store',
    ...(request.method==='HEAD'&&status===200&&draftView?{'x-dg-steward-draft-view':draftView}:{}),'vary':'Cookie, Origin','referrer-policy':'same-origin','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
