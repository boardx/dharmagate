export const reviewPage=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>资料纠错审核</title><style>body{font:1rem/1.7 system-ui;max-width:48rem;margin:auto;padding:1.2rem;color:#213b32}article{border-top:1px solid #aaa;padding:1rem 0;overflow-wrap:anywhere}button,a,input{font:inherit;padding:.5rem;margin:.25rem}label{display:block}:focus-visible{outline:3px solid #765720}</style><main><a href="/study">返回我的学习</a><h1>资料纠错审核</h1><p>这里仅列出已由提交人送审的报告。修正时引用已核准的新版本，许可撤回则核对权利登记。</p><button id="refresh">刷新队列</button><p role="status" aria-live="polite" id="status"></p><section id="reports"></section><button hidden id="next">下一批</button></main><script src="/study/report-review.js" defer></script></html>`;
function mount(){
  const get=id=>document.getElementById(id),list=get('reports'),status=get('status'),next=get('next');
  const names={misquotation:'误引',typo:'错字',rights:'许可'},labels={queued:'待审核',triaged:'已受理'};
  let generation=0,cursor=null;
  const add=(parent,tag,text)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
  const say=text=>{status.textContent=text;};
  async function api(path,body){
    const res=await fetch('/api/study/report-review'+path,{method:body?'POST':'GET',cache:'no-store',
      headers:body?{'content-type':'application/json','x-dg-study-request':'1'}:{},body:body?JSON.stringify(body):undefined});
    if(res.status===401||res.status===403){generation++;list.replaceChildren();next.hidden=true;say('审核权限已改变。请重新登录并刷新。');throw Error('AUTH');}
    if(!res.ok)throw Error(res.status===409?'报告状态、引用版本或许可记录已改变。请刷新核对。':'未能读取或保存，请重试。');
    return res.json();
  }
  function render(row){
    const card=add(list,'article','');add(card,'h2',names[row.category]+' · '+labels[row.status]);
    add(card,'p','报告 '+row.id);
    const submitted=row.history?.find(event=>event.status==='queued');
    if(submitted?.original){
      const pin=submitted.original,details=add(card,'details','');
      add(details,'summary','核对送审时的固定依据');
      add(details,'p','作品 '+pin.workId+' · 版本 '+pin.versionId+' · 段落 '+pin.locator);
      add(details,'p','依据内容 SHA-256 · '+pin.contentSha256);
      if(submitted.sourceHash)add(details,'p','来源 SHA-256 · '+submitted.sourceHash);
    }
    add(card,'p',row.version_id+' · '+row.segment_key+' · 修订 '+row.revision);add(card,'blockquote',row.complaint);
    let field,segment,reason;
    if(row.status==='triaged'){
      reason=document.createElement('textarea');reason.required=true;reason.maxLength=400;reason.rows=3;
      add(card,'label','处理理由（提交人可见） ').append(reason);
    }
    if(row.status==='triaged'&&row.category!=='rights'){field=document.createElement('input');add(card,'label','已核准的更正版本 ').append(field);
      segment=document.createElement('input');segment.value=row.segment_key;add(card,'label','更正版本中的段落 ').append(segment);}
    const actions=row.status==='queued'?[['triage','受理']]:[[row.category==='rights'?'withdrawn':'correct',row.category==='rights'?'确认已登记撤回':'关联更正版本'],['decline','审核后不更改']];
    for(const [action,label] of actions){
      const btn=add(card,'button',label);let requestId,previous;
      btn.onclick=async()=>{
        if(reason&&!reason.value.trim()){say('请填写处理理由。');reason.focus();return;}
        const body={...(reason?{reason:reason.value.trim()}:{}),id:row.id,expectedRevision:row.revision,action,...(action==='correct'?{versionId:field.value.trim(),segmentKey:segment.value.trim()}:{})};
        const key=JSON.stringify(body);if(key!==previous){previous=key;requestId=crypto.randomUUID();}
        const buttons=card.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
        try{await api('',{...body,requestId});await load(null);say('处理已保存。');}
        catch(e){if(e.message!=='AUTH')say(e.message);}
        finally{buttons.forEach(b=>b.disabled=false);}
      };
    }
  }
  async function load(after){
    const ticket=++generation;list.replaceChildren();next.hidden=true;say('正在读取……');
    try{const data=await api(after?'?after='+encodeURIComponent(after):'');if(ticket!==generation)return;
      data.items.forEach(render);cursor=data.next;next.hidden=!cursor;say(data.items.length?'已读取 '+data.items.length+' 条报告。':'当前没有待处理报告。');}
    catch(e){if(ticket===generation)say(e.message);}
  }
  next.onclick=()=>load(cursor);get('refresh').onclick=()=>load(null);
  window.addEventListener('pagehide',()=>{generation++;list.replaceChildren();});
  window.addEventListener('pageshow',e=>{if(e.persisted)load(null);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;list.replaceChildren();next.hidden=true;}else load(null);});
  load(null);
}
export const reviewClient='('+mount.toString()+')();';
