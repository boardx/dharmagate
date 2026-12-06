import {practicePaths,pathFeedbackChoices,practiceSupport} from '../../apps/web/src/learning-paths.mjs';

const base='/study/practice-feedback/';
const own=(s,k)=>Object.hasOwn(s,k);
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const supportOptions=`<details><summary>${esc(practiceSupport.title)}</summary><p>${esc(practiceSupport.guidance)}</p></details>`;
const token=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const invalid=status=>{throw Object.assign(new Error('Feedback unavailable'),{studyStatus:status});};
const headers={'cache-control':'private, no-store','vary':'Cookie, Origin','referrer-policy':'no-referrer','x-content-type-options':'nosniff',
  'content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};

export async function readBoundedStudyForm(request,maxBytes=8192){
  if(!/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''))invalid(415);
  const reader=request.body?.getReader();if(!reader)invalid(400);
  let bytes=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();invalid(413);}text+=decoder.decode(value,{stream:true});}
    text+=decoder.decode();
  }catch(e){invalid(e.studyStatus||400);}finally{reader.releaseLock();}
  return new URLSearchParams(text);
}
async function readForm(request){
  const p=await readBoundedStudyForm(request);
  for(const k of p.keys())if(!['choice','comment','requestId','formOwner'].includes(k)||p.getAll(k).length!==1)invalid(400);
  const choice=p.get('choice'),comment=(p.get('comment')||'').trim();
  if(!token(p.get('requestId'))||!token(p.get('formOwner'))||!own(pathFeedbackChoices,choice)||comment.length>500)invalid(400);
  return {choice,comment,id:p.get('requestId'),formOwner:p.get('formOwner')};
}

export function setupPathFeedback(db){
  // A random owner token keeps a form opened before an account change from
  // being submitted as another learner. Session authorization is still checked.
  db.exec(`CREATE TABLE IF NOT EXISTS study_feedback_owners (
    tenant TEXT NOT NULL,owner TEXT NOT NULL,form_owner TEXT NOT NULL,PRIMARY KEY(tenant,owner));
    CREATE TABLE IF NOT EXISTS study_path_feedback (
    tenant TEXT NOT NULL,owner TEXT NOT NULL,id TEXT NOT NULL,path TEXT NOT NULL,choice TEXT NOT NULL,
    comment TEXT NOT NULL,submitted_at TEXT NOT NULL,PRIMARY KEY(tenant,owner,id));`);
}

export function createPathFeedbackHandler({db,enabled,principal,tenantId,transaction,origin}){
  return async function handle(request){
    const url=new URL(request.url);
    if(!url.pathname.startsWith(base))return null;
    const path=practicePaths.find(p=>p.id===url.pathname.slice(base.length)),index=practicePaths.indexOf(path);
    const exit='/zh/practice#practice-path-'+index;
    function page(body,status=200,formPage=false){
      return new Response(request.method==='HEAD'?null:`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1"><title>我的练习反馈 · 达摩之门</title>
        <link rel="stylesheet" href="/_dharmagate/portal/style.css"><main><h1>我的练习反馈</h1>${body}
        <p><a href="${path?exit:'/zh/practice'}">返回学习路径</a></p></main></html>`,{status,headers:formPage?{...headers,'referrer-policy':'strict-origin'}:headers});
    }
    try{
      if(!enabled)invalid(503);
      if(!path)invalid(404);
      if(url.origin!==origin)invalid(400);
      const write=request.method==='POST';
      if(!write&&!['GET','HEAD'].includes(request.method))invalid(405);
      if(write&&(url.search||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'))invalid(403);
      if([...url.searchParams.keys()].some(k=>k!=='receipt')||url.searchParams.getAll('receipt').length>1)invalid(400);
      const actor=await principal(request),scope=[tenantId,actor.subjectId];
      if(write){
        const {choice,comment,id,formOwner}=await readForm(request);
        const current=await principal(request);if(current.subjectId!==actor.subjectId)invalid(401);
        transaction(db,()=>{
          const form=db.prepare('SELECT form_owner FROM study_feedback_owners WHERE tenant=? AND owner=?').get(...scope);
          if(form?.form_owner!==formOwner)invalid(409);
          const old=db.prepare('SELECT path,choice,comment FROM study_path_feedback WHERE tenant=? AND owner=? AND id=?').get(...scope,id);
          if(old){if(old.path!==path.id||old.choice!==choice||old.comment!==comment)invalid(409);return;}
          db.prepare('INSERT INTO study_path_feedback VALUES (?,?,?,?,?,?,?)').run(...scope,id,path.id,choice,comment,new Date().toISOString());
        });
        return new Response(null,{status:303,headers:{...headers,location:base+path.id+'?receipt='+id}});
      }
      const receipt=url.searchParams.get('receipt');
      if(url.searchParams.has('receipt')){
        if(!token(receipt))invalid(400);
        const row=db.prepare('SELECT choice,comment FROM study_path_feedback WHERE tenant=? AND owner=? AND path=? AND id=?').get(...scope,path.id,receipt);
        if(!row)invalid(404);
        return page(`<p role="status">已保存「${esc(path.title)}」的私人练习反馈。</p><p>${esc(pathFeedbackChoices[row.choice])}</p>
          <p>${esc(row.comment)}</p>${row.choice==='unsuitable'?supportOptions:''}<a href="/study">查看书房的导出和删除选项</a>`);
      }
      if(request.method==='HEAD')return page('');
      const key=transaction(db,()=>{
        db.prepare('INSERT OR IGNORE INTO study_feedback_owners VALUES (?,?,?)').run(...scope,crypto.randomUUID());
        return db.prepare('SELECT form_owner FROM study_feedback_owners WHERE tenant=? AND owner=?').get(...scope).form_owner;
      });
      const labels=Object.entries(pathFeedbackChoices).map(([k,label])=>`<label><input type="radio" required name="choice" value="${k}"> ${esc(label)}</label>`).join(' ');
      return page(`<h2>${esc(path.title)}</h2><p>${esc(path.scope)}</p><p>提交后保存在你的私人书房，仅本人可见。你可以直接返回跳过反馈。</p>
        ${supportOptions}
        <form method="post" action="${base+path.id}"><fieldset><legend>这次练习对你怎样？</legend>${labels}</fieldset>
        <p><label>想记下什么？（选填，最多 500 字）<br><textarea name="comment" maxlength="500"></textarea></label></p>
        <input type="hidden" name="requestId" value="${crypto.randomUUID()}"><input type="hidden" name="formOwner" value="${esc(key)}">
        <button>保存我的反馈</button></form>`,200,true);
    }catch(e){
      const code=e.studyStatus||503;
      return page(({400:'请核对反馈内容。',401:'<a href="/zh/login">请先登录</a>，再返回本路径填写反馈。' ,403:'此请求未获授权。',404:'未找到本账号的反馈或路径。',405:'请求方式无效。',
        409:'账号、表单或已保存的反馈已变化，请重新打开反馈页核对。',413:'反馈内容过长。',415:'表单格式不正确。',503:'私人反馈服务暂不可用。'})[code],code);
    }
  };
}
