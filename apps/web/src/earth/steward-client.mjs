export const stewardScript='/_dharmagate/operations/steward.js';

// Signed-out and denied pages have no private section, but their role can still change.
export function watchStewardAccess(){
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
  let pending=false;
  const reload=()=>{pending=true;if(!document.hidden)location.replace(location.pathname+location.search);};
  channel?.addEventListener('message',reload);
  window.addEventListener('dg:session-changed',reload);
  window.addEventListener('pagehide',()=>channel?.close());
  window.addEventListener('pageshow',event=>{if(event.persisted)reload();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)pending=true;
    else if(pending)reload();
  });
}

// Start the visibility deadline at request dispatch so delayed responses cannot extend stale access.
function privateViewLease(suspend){
  let deadline;
  function renew(start){
    clearTimeout(deadline);
    const remaining=5000-(performance.now()-start);
    if(remaining<=0){suspend();return false;}
    deadline=setTimeout(suspend,remaining);
    return true;
  }
  renew(performance.now());
  return {renew,close:()=>clearTimeout(deadline)};
}

function mountRecord(view,createLease){
  const expected=view.dataset.recordView;
  const notice=document.createElement('p'),retry=document.createElement('button');
  notice.setAttribute('role','status');notice.hidden=true;
  notice.append('连接中断，已隐藏地点资料。 ',retry);
  retry.textContent='重新连接';retry.type='button';retry.addEventListener('click',check);
  view.before(notice);
  let generation=0,closed=false;
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
  const lease=createLease(()=>{if(!closed){view.hidden=true;notice.hidden=false;}});
  function discard(){
    if(closed)return;
    closed=true;generation++;view.hidden=true;view.replaceChildren();
    clearInterval(heartbeat);lease.close();channel?.close();
  }
  function reopen(){discard();location.replace(location.pathname+location.search);}
  async function check(){
    if(closed||document.hidden)return;
    const ticket=++generation,started=performance.now();
    try{
      const response=await fetch(location.href,{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(closed||ticket!==generation)return;
      if(!response.ok||response.headers.get('x-dg-record-view')!==expected){reopen();return;}
      if(!notice.hidden){reopen();return;}
      if(lease.renew(started))view.hidden=false;
    }catch{
      if(!closed&&ticket===generation){view.hidden=true;notice.hidden=false;}
    }
  }
  view.hidden=document.hidden;
  const heartbeat=setInterval(check,3000);
  channel?.addEventListener('message',reopen);
  window.addEventListener('dg:session-changed',reopen);
  window.addEventListener('pagehide',discard);
  window.addEventListener('pageshow',e=>{if(e.persisted)reopen();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){generation++;view.hidden=true;}
    else check();
  });
}

function mountSteward(watchAccess,watchRecord,createLease){
  window.addEventListener('storage',event=>{
    if(event.key==='dg.steward.auth-change'&&event.newValue==='changed')window.dispatchEvent(new Event('dg:session-changed'));
  });
  const record=document.querySelector('main[data-record-view]');
  if(record){watchRecord(record,createLease);return;}
  const root=document.querySelector('main[data-draft-key]');
  if(!root){watchAccess();return;}
  const form=root.querySelector('form'),field=form?.elements.statement,submitLabel=form?.querySelector('button')?.textContent;
  const en=document.documentElement.lang==='en';
  const keyHex=root.dataset.draftKey;
  root.removeAttribute('data-draft-key');
  const storageKey='dg.steward.'+root.dataset.draftSlot;
  let hidden=false,revision=0,busy=false,writing=Promise.resolve();
  const raw=Uint8Array.from(keyHex.match(/../g),v=>parseInt(v,16));
  const key=crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
  const encode=bytes=>btoa(Array.from(new Uint8Array(bytes),x=>String.fromCharCode(x)).join(''));
  const decode=str=>Uint8Array.from(atob(str),x=>x.charCodeAt(0));
  const report=()=>{
    if(form)document.querySelector('#draft-status').textContent=en?'Draft storage is unavailable in this tab. Keep this page open.':'此标签页暂时无法保存草稿。请保留当前页面。';
  };
  async function restore(){
    try{
      if(!form){sessionStorage.removeItem(storageKey);return;}
      const item=sessionStorage.getItem(storageKey);
      if(!item||field.value)return;
      const [iv,data,stage='initial']=JSON.parse(item);
      if(stage!==(root.dataset.draftStage||'initial')){sessionStorage.removeItem(storageKey);return;}
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await key,decode(data));
      if(revision===0&&!hidden&&!field.value)field.value=new TextDecoder().decode(bytes);
    }catch{report();}
  }
  function save(){
    const n=++revision,value=field.value;
    writing=(async()=>{
      try{
        if(!value){sessionStorage.removeItem(storageKey);return;}
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key,new TextEncoder().encode(value));
        if(n===revision)sessionStorage.setItem(storageKey,JSON.stringify([encode(iv),encode(data),root.dataset.draftStage||'initial']));
      }catch{report();}
    })();
  }
  restore();
  field?.addEventListener('input',save);
  root.addEventListener('click',async event=>{
    const link=event.target.closest('a');
    if(!field||!link||!revision||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||link.target)return;
    event.preventDefault();
    await writing;
    if(!hidden)location.assign(link.href);
  });
  form?.addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||hidden)return;
    busy=true;
    const button=form.querySelector('button');
    button.disabled=true;field.readOnly=true;field.removeAttribute('aria-invalid');
    document.querySelector('#draft-status').textContent=en?'Submitting your application…':'正在提交申请…';
    form.setAttribute('aria-busy','true');
    save();await writing;
    if(hidden)return;
    const status=document.querySelector('#draft-status');
    try{
      // A dropped navigation response used to replace the form with the browser's error page.
      // Keep this form and its original request token until the outcome is known.
      const response=await fetch(form.action,{method:'POST',body:new URLSearchParams(new FormData(form)),
        credentials:'same-origin',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(20000)});
      if(hidden)return;
      if(response.type==='opaqueredirect'||[303,401,403,409].includes(response.status)){
        conceal();await refresh();return;
      }
      if(response.status!==422 && response.status!==503)throw Error('SUBMISSION_UNCONFIRMED');
      const page=new DOMParser().parseFromString(await response.text(),'text/html');
      if(hidden)return;
      if(page.querySelector('main[data-draft-view]')?.dataset.draftView!==root.dataset.draftView){
        conceal();await refresh();return;
      }
      status.textContent=page.querySelector('[role=alert]')?.textContent||
        (en?'Read the application status before retrying.':'请先读取申请状态，再决定是否重试。');
      field.readOnly=false;
      if(response.status===422){field.setAttribute('aria-invalid','true');field.focus();}
    }catch{
      if(hidden)return;
      status.textContent=en?'The submission result is unknown. Check your status, or retry the same statement.':
        '尚未收到提交结果。可先读取申请状态，或重试同一份说明。';
      // Editing a write with an unknown result could silently discard the new statement.
      field.readOnly=true;
    }
    if(hidden)return;
    const read=document.createElement('a');
    read.href=root.dataset.path;read.textContent=en?'Read current application status':'读取当前申请状态';
    status.setAttribute('role','alert');status.append(' ',read);
    button.textContent=field.readOnly?(en?'Retry the same submission':'重试同一份申请'):submitLabel;
    button.disabled=false;busy=false;form.removeAttribute('aria-busy');
  });
  // A restored history entry or a tab just brought back may belong to a different login.
  function conceal(){
    hidden=true;root.hidden=true;
    if(field)field.value='';
    root.replaceChildren();
  }
  async function refresh(){await writing;location.replace(root.dataset.path);}
  const expires=Number(root.dataset.expires);
  const expiry=Number.isFinite(expires)&&expires>0?setTimeout(()=>{conceal();if(!document.hidden)refresh();},Math.max(0,Math.min(2147483647,expires-Date.now()))):null;
  const authChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('dg-steward-auth'):null;
  function authChanged(){conceal();if(!document.hidden)refresh();}
  let checking=false;
  const notice=document.createElement('p');
  notice.setAttribute('role','status');
  notice.hidden=true;
  root.before(notice);
  // Keep typing uninterrupted on a healthy connection. Conceal stale content even if HEAD stalls.
  function suspend(){
    if(hidden)return;
    root.hidden=true;notice.hidden=false;
    notice.textContent=en?'Checking this account when the connection returns.':'连接恢复后将重新核对当前账户。';
  }
  const lease=root.dataset.draftView?createLease(suspend):null;
  async function checkAccount(){
    if(checking||hidden||document.hidden||!root.dataset.draftView)return;
    checking=true;
    const started=performance.now();
    try{
      const result=await fetch(location.href,{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(hidden||document.hidden)return;
      if(result.status===401||result.status===403||result.ok&&result.headers.get('x-dg-steward-draft-view')!==root.dataset.draftView){
        authChanged();return;
      }
      if(!result.ok)throw Error('ACCOUNT_UNCONFIRMED');
      if(lease.renew(started)){root.hidden=false;notice.hidden=true;}
    }catch{
      suspend();
    }finally{checking=false;}
  }
  const heartbeat=setInterval(checkAccount,3000);
  window.addEventListener('focus',checkAccount);
  authChannel?.addEventListener('message',authChanged);
  window.addEventListener('dg:session-changed',authChanged);
  window.addEventListener('pagehide',()=>{clearInterval(heartbeat);lease?.close();clearTimeout(expiry);conceal();authChannel?.close();});
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)conceal();
    else if(hidden)refresh();
  });
}
export const stewardClient='('+mountSteward.toString()+')('+watchStewardAccess.toString()+','+mountRecord.toString()+','+privateViewLease.toString()+');';
