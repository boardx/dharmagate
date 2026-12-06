const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusLabels={draft:'待审稿',approved:'人工审核通过',changes_requested:'请修订'};
const originLabels={ai:'AI 草稿',human:'人工草稿'};
const href=id=>'/teacher/workbench?course='+encodeURIComponent(id);

export function teacherPage({courses,hasMore,offset,course,history,canAuthor,canReview}){
  const list=courses.map(c=>`<li><a href="${href(c.id)}">${esc(c.title)}</a> · 第 ${c.version} 版 · ${statusLabels[c.status]}</li>`).join('');
  const events=history.map(event=>event.lesson!==undefined
    ?`<li><details><summary>第 ${event.version} 版 · ${originLabels[event.draftOrigin]} · ${esc(event.title)}</summary>
      <p class="text">${esc(event.lesson)}</p><p>来源版本 ${esc(event.evidence.versionId)} · ${esc(event.evidence.locator)}</p></details></li>`
    :`<li>第 ${event.version} 版 · ${statusLabels[event.status]} · 审稿人 ${esc(event.actor)}<p class="text">${esc(event.reason)}</p></li>`).join('');
  const draft=canAuthor?`<form method="post" id="draft"><h2>${course?'提交新版本':'起草课程'}</h2>
    <label>课程名称<input name="title" required maxlength="160" value="${esc(course?.title)}"></label>
    <label>草稿来源<select name="draftOrigin" required><option value="">请选择</option><option value="human">人工草稿</option><option value="ai">AI 草稿</option></select></label>
    <label>授课内容<textarea name="lesson" required maxlength="2500">${esc(course?.description)}</textarea></label>
    <label>教材版本<input name="versionId" required maxlength="100" value="${esc(course?.evidence.versionId)}"></label>
    <label>教材段落或页码<input name="locator" required maxlength="160" value="${esc(course?.evidence.locator)}"></label>
    <button>提交待审版本</button></form>`:'';
  const review=canReview?`<form method="post" id="review"><h2>审核第 ${course.version} 版</h2>
    <label>审核决定<select name="decision"><option value="changes_requested">请修订</option><option value="approved">审核通过</option></select></label>
    <label>审核意见<textarea name="reason" required maxlength="1000"></textarea></label><button>保存审核意见</button></form>`:'';
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>课程审稿工作台 · 达摩之门</title><style>body{font:1rem/1.7 system-ui;color:#243c31;max-width:52rem;margin:auto;padding:1rem}
    label{display:block;margin:1rem 0}input,textarea,select{display:block;box-sizing:border-box;width:100%}input,textarea,button,select{font:inherit;padding:.5rem}
    textarea{min-height:7rem}a{color:inherit}.text{white-space:pre-wrap;overflow-wrap:anywhere}</style>
    <main data-course="${esc(course?.id)}" data-revision="${course?.revision||0}"><nav><a href="/zh">首页</a> · <a href="/teacher/workbench">课程列表</a></nav>
    <h1>课程审稿工作台</h1><h2>可访问课程</h2>${list?'<ul>'+list+'</ul>':'<p>暂无课程。</p>'}
    ${offset>0?'<a href="?offset='+Math.max(0,offset-25)+'">上一页</a>':''} ${hasMore?'<a href="?offset='+(offset+25)+'">下一页</a>':''}
    ${course?`<h2>${esc(course.title)}</h2><p>第 ${course.version} 版 · ${originLabels[course.draftOrigin]} · ${statusLabels[course.status]}</p>
    <p class="text">${esc(course.description)}</p><p>教材 ${esc(course.evidence.versionId)} · ${esc(course.evidence.locator)}</p><h3>版本与审稿历史</h3><ol>${events}</ol>`:''}
    ${draft}${review}<p role="status" id="result"></p></main><script defer src="/_dharmagate/operations/teacher.js"></script></html>`;
}

function mount(){
  const main=document.querySelector('main'),output=document.getElementById('result'),id=main.dataset.course;
  for(const form of document.querySelectorAll('form')){
    let lastKey='',requestId='';
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button');if(button.disabled)return;
      const values=Object.fromEntries(new FormData(form));
      if(form.id==='draft'){
        values.evidence={versionId:values.versionId,locator:values.locator};delete values.versionId;delete values.locator;
      }
      values.expectedRevision=Number(main.dataset.revision);
      const key=JSON.stringify(values);
      if(lastKey!==key){requestId=crypto.randomUUID();lastKey=key;}
      const url='/api/teacher/courses'+(id?'/'+encodeURIComponent(id)+(form.id==='draft'?'/versions':'/review'):'');
      button.disabled=true;
      try{
        const response=await fetch(url,{method:'POST',credentials:'same-origin',redirect:'error',
          headers:{'content-type':'application/json','x-dg-operations':'1'},body:JSON.stringify({...values,requestId})});
        if(!response.ok){
          output.textContent=response.status===409?'版本或来源已变化。请保留草稿，重新打开课程核对。':
            [401,403].includes(response.status)?'当前会话或教师授权已失效。':'提交失败，请检查输入和来源。';
          return;
        }
        const result=await response.json();
        location.assign('/teacher/workbench?course='+encodeURIComponent(result.id));
      }catch{output.textContent='尚未收到回执，可用相同内容重试。';}finally{button.disabled=false;}
    };
  }
}
export const teacherClient='('+mount.toString()+')();';
