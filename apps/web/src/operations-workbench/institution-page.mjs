import {publicEvidenceHelp} from './page.mjs';
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function institutionPage(tasks=[],publicReferences) {
  const rows=tasks.map(task=>`<li><button type="button" data-track="${escape(task.id)}">${escape(task.title)}</button></li>`).join('');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>机构资料接入 · 达摩之门</title><style>body{max-width:44rem;margin:auto;padding:1rem;font:1rem/1.65 system-ui;color:#243c31}label{display:block;margin:1rem 0}input,textarea,select{box-sizing:border-box;display:block;width:100%;padding:.55rem;font:inherit}button{padding:.55rem;font:inherit}fieldset{margin:1rem 0}output{display:block;white-space:pre-wrap}a{color:inherit}</style>
<main><a href="/zh">返回首页</a><h1>机构资料接入</h1><p>提交资料目录和可核对的证明材料。全文接入使用已登记版本标识；本页不上传或抓取正文。</p>
${publicEvidenceHelp(publicReferences)}<form id="institution-form"${publicReferences?.length===0?' hidden':''}><label>机构名称<input name="name" required maxlength="160"></label><label>资料题名<input name="title" required maxlength="160"></label>
<label>书目或资料说明<textarea name="description" required maxlength="4000"></textarea></label><label>接入方式<select name="mode"><option value="metadata">仅元数据</option><option value="link">原站链接</option><option value="fulltext">授权全文版本</option></select></label>
<label>权利台账中的资料标识<input name="assetId" required maxlength="100"></label><label id="source-link" hidden>原站 HTTPS 链接<input name="sourceUrl" type="url" maxlength="1500" disabled></label>
<fieldset><legend>权利证明引用</legend><label>已登记的证明版本<input name="versionId" required maxlength="100"></label><label>证明定位（页、条款或段落）<input name="locator" required maxlength="160"></label></fieldset>
<label>资料更新协议<textarea name="agreement" required maxlength="1200"></textarea></label><label>建议复审日（UTC）<input name="reviewOn" type="date" required></label>
<button type="submit">提交审核</button></form><output id="submission-result" aria-live="polite"></output>
<h2>我的近期提交</h2><ul id="my-submissions">${rows}</ul><form id="track"><label>凭任务编号查询<input name="id" required maxlength="100"></label><button>查看处理结果</button></form><output id="track-result" aria-live="polite"></output>
</main><script src="/_dharmagate/operations/institution.js" defer></script></html>`;
}

function mountInstitution() {
  const form=document.querySelector('#institution-form'),track=document.querySelector('#track');
  const outcome=document.querySelector('#submission-result'),detail=document.querySelector('#track-result');
  const mode=form.elements.mode,link=form.elements.sourceUrl;
  function setMode(){link.disabled=mode.value!=='link';link.required=!link.disabled;link.parentElement.hidden=link.disabled;}
  mode.addEventListener('change',setMode);
  setMode();
  const modes={metadata:'仅元数据',link:'原站链接',fulltext:'授权全文版本'};
  const states={open:'待审核',triaged:'审核中',resolved:'已记录处理协议',rejected:'已驳回'};
  const reviews={due:'已到复审日期',rights_changed:'权利记录变更，需复审',unavailable:'权利状态有待核对',current:'权利记录已核对'};
  const errors={AUTH_REQUIRED:'请重新登录。',ACTION_DENIED:'当前账号无法执行这项操作。',EVIDENCE_NOT_CURRENT_OR_PERMITTED:'证明版本或定位未通过来源服务核对。',INVALID_SOURCE_LINK:'请填写无登录信息的 HTTPS 原站链接。',NOT_FOUND:'没有可查看的这项提交。'};
  let key, pendingBody;
  async function call(path,body){
    const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:body?{'content-type':'application/json','x-dg-operations':'1'}:{},body:body?JSON.stringify(body):undefined});
    if([401,403].includes(response.status)){detail.textContent='';document.querySelector('#my-submissions').replaceChildren();}
    const result=await response.json();
    if(!response.ok)throw Error(errors[result.error]||'服务未能完成请求，请核对资料后重试。');
    return result;
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('button'),f=new FormData(form),value=name=>String(f.get(name)||'').trim();
    const input={category:'institution',title:value('title'),description:value('description'),
      evidence:{versionId:value('versionId'),locator:value('locator')},institution:{name:value('name'),mode:value('mode'),
      assetId:value('assetId'),reviewOn:value('reviewOn'),agreement:value('agreement'),...(value('mode')==='link'?{sourceUrl:value('sourceUrl')}:{})}};
    const content=JSON.stringify(input);
    if(content!==pendingBody){key=crypto.randomUUID();pendingBody=content;}
    button.disabled=true;
    try{
      const result=await call('/api/operations/tasks',{...input,requestId:key});
      outcome.textContent='已提交审核，任务编号 '+result.id;track.elements.id.value=result.id;
      const entry=document.createElement('li'),view=document.createElement('button');
      view.type='button';view.dataset.track=result.id;view.textContent=input.title;entry.append(view);
      document.querySelector('#my-submissions').prepend(entry);
      form.reset();setMode();pendingBody=null;
    }catch(error){outcome.textContent=error.message;}finally{button.disabled=false;}
  });
  let generation=0;
  async function show(id){
    const ticket=++generation;detail.textContent='';
    try{
      const result=await call('/api/operations/tasks/'+encodeURIComponent(id));
      if(ticket!==generation)return;
      const {task}=result;
      if(!task.institution)throw Error('该编号是其他类型的任务。');
      const record=task.institution;
      detail.textContent=[task.title,modes[record.mode],states[task.status],reviews[result.institutionReviewState],
        '复审日 '+record.reviewOn,'更新协议 '+record.agreement,...result.events.filter(e=>e.fromStatus).map(e=>e.reason)].filter(Boolean).join('\n');
    }catch(error){if(ticket===generation)detail.textContent=error.message;}
  }
  track.addEventListener('submit',event=>{event.preventDefault();show(track.elements.id.value.trim());});
  document.querySelector('#my-submissions').addEventListener('click',event=>{
    const button=event.target.closest('button[data-track]');if(button){track.elements.id.value=button.dataset.track;show(button.dataset.track);}
  });
}
export const institutionClient='('+mountInstitution.toString()+')();';
