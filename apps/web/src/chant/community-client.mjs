import {resolveRecord} from '/practice/chant/record-receipts.js';
import {createLiveUpdater} from '/practice/chant/live.js';
/** Identity and every aggregate come from a single server-authorized snapshot. */
export function mountChantCommunity({getRecords,onView}){
 const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('zh-CN').format(n);
 const initialGroup=new URL(location.href).searchParams.get('group');let actor=null,current=null,selectedId=/^[A-Za-z0-9_-]{1,100}$/.test(initialGroup||'')?initialGroup:null,dirtyPrefs=false,groupsKey='',membersKey='',lastSuccess=null;
 const status=$('chant-community-status'),make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e},say=text=>status.textContent=text;
 const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
 const visible=()=>!document.hidden&&!$('chant-community').hidden;
 function groupURL(id){const u=new URL(location.href);if(id)u.searchParams.set('group',id);else u.searchParams.delete('group');history.replaceState(null,'',u.pathname+u.search+u.hash)}
 let receiptEnabled=false, selectionKey='', busy=false;
 function clearIdentity(){selectionKey='';receiptEnabled=false;$('chant-upload-rows').replaceChildren();actor=null;current=null;dirtyPrefs=false;groupsKey='';membersKey='';$('chant-group-tools').hidden=true;$('chant-group-detail').hidden=true;$('chant-invite-registration').hidden=false;$('chant-cloud-records').replaceChildren();$('chant-members').replaceChildren();$('chant-group-list').replaceChildren();$('chant-invite-link').value='';setText('chant-group-title','');setText('chant-group-description','');setText('chant-group-total','');setText('chant-cloud-summary','登录后自动核对本人云端身份；可读取已同步记录。');setText('chant-community-account','尚未取得有效的Dharmagate登录身份');setText('chant-login-state','本机练习可不登录；小组共修需要登录。');setText('chant-project-real-total','登录后自动读取共同目标进度。');$('chant-project-progress').hidden=true;setText('chant-project-percent','');lastSuccess=null;setText('chant-live-time','')}
 async function api(path,method='GET',body,expectedAccount=actor?.id,{signal}={}){const r=await fetch('/api/chant'+path,{method,credentials:'same-origin',cache:'no-store',signal,headers:method==='GET'?(expectedAccount?{'X-DG-Chant-Account':expectedAccount}:{}):{'Content-Type':'application/json','X-DG-Chant':'1','X-DG-Chant-Account':expectedAccount||''},...(body!==undefined?{body:JSON.stringify(body)}:{})});let data;try{data=await r.json()}catch{throw Error('共修服务响应异常。')}if(!r.ok){const messages={COMMUNITY_NOT_CONNECTED:'登录与共修数据库尚未接入；没有虚构小组或成员。',INVITE_UNAVAILABLE:'邀请已失效、小组已满或已关闭。',OWNER_REQUIRED:'此操作仅限当前组长。',OWNER_MUST_CLOSE_GROUP:'组长请使用关闭小组；普通成员才可退出。',RECORD_CONFLICT_OR_ACCESS_CHANGED:'记录已存在且内容不同，或访问权限已改变；未重复增加。'};if(r.status===401)clearIdentity();const e=Error(r.status===401?'请先使用Dharmagate现有账户登录。登录后返回本页会自动核对。':messages[data.error]||'共修操作未完成，请稍后重试。');e.status=r.status;throw e}return data}
 const safe=fn=>async e=>{try{await fn(e)}catch(error){say(error.message)}};
 function paintGroup(group){const changed=current?.id!==group?.id;current=group;if(!group){selectionKey='';$('chant-upload-rows').replaceChildren();$('chant-group-detail').hidden=true;membersKey='';return}if(changed){dirtyPrefs=false;membersKey='';for(const id of ['chant-invite-output','chant-confirm-close','chant-confirm-leave'])$(id).hidden=true}
 paintSelection();$('chant-group-detail').hidden=false;setText('chant-group-title',group.name);setText('chant-group-description',group.description);setText('chant-group-total',`小组已授权贡献 ${fmt(group.rawGroups)} 次记录，折算 ${fmt(group.voices)} 声。`);const me=group.members.find(m=>m.id===actor.id);if(!dirtyPrefs){$('chant-share-count').checked=!!me?.share_count;$('chant-contribute-group').checked=!!me?.contribute}$('chant-invite-new').hidden=me?.role!=='owner';$('chant-group-close').hidden=me?.role!=='owner';$('chant-group-leave').hidden=me?.role==='owner';const key=JSON.stringify(group.members);if(key!==membersKey){membersKey=key;const list=$('chant-members');list.replaceChildren();for(const m of group.members){const row=make('div');row.className='list-row';row.append(make('span',(m.name||'未设置显示名')+(m.id===actor.id?'（我）':'')+(m.role==='owner'?' · 组长':'')),make('span',m.raw_groups===null?'未公开个人数量':`${fmt(m.raw_groups)} 次 / ${fmt(m.voices)} 声`));list.append(row)}}}
 function applySnapshot(data){if(actor&&actor.id!==data.user.id){clearIdentity();$('chant-cloud-records').replaceChildren()}actor=data.user;receiptEnabled=data.capabilities?.recordReceipts==='chant-record-receipts-v1';$('chant-group-tools').hidden=false;$('chant-invite-registration').hidden=true;setText('chant-community-account','当前登录：'+actor.name);setText('chant-login-state','Dharmagate当前账户：'+actor.name);
 const key=JSON.stringify(data.groups);if(key!==groupsKey){groupsKey=key;const list=$('chant-group-list');list.replaceChildren();if(!data.groups.length)list.append(make('p','你还没有加入小组。可以创建一个，或输入邀请后确认加入。'));for(const g of data.groups){const b=make('button',`${g.name} · ${g.member_count}位成员`);b.type='button';b.dataset.group=g.id;b.onclick=safe(()=>openGroup(g.id));list.append(b)}}for(const b of $('chant-group-list').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.group===selectedId));
 const {project,target}=data,voices=project.voices;setText('chant-project-real-total',`项目已授权累计 ${fmt(project.rawGroups)} 次记录，折算 ${fmt(voices)} 声（同一记录跨组不重复）。`);const progress=$('chant-project-progress');progress.hidden=false;progress.max=target;progress.value=Math.min(target,voices);const percent=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:10}).format(Math.min(100,voices/target*100));setText('chant-project-percent',`${percent}% · 目标 ${fmt(target)} 声 · 还差 ${fmt(Math.max(0,target-voices))} 声`);
 if(selectedId&&!data.group){selectedId=null;groupURL(null);say('原小组已关闭、已退出或不再可用。')}paintGroup(data.group);if(!selectedId&&data.groups.length===1){selectedId=data.groups[0].id;groupURL(selectedId);queueMicrotask(()=>void live.refresh())}lastSuccess=data.serverTime;setText('chant-live-time','最近核对：'+new Date(lastSuccess).toLocaleTimeString('zh-CN')+'；后台暂停，回到前台立即补齐。')}
 const live=createLiveUpdater({read:signal=>api('/live'+(selectedId?'?group='+encodeURIComponent(selectedId):''),'GET',undefined,undefined,{signal}),onData:applySnapshot,visible,online:()=>navigator.onLine!==false,onState(state){const labels={live:'自动更新中 · 每3秒核对',updating:lastSuccess?'自动更新中 · 每3秒核对':'正在核对最新数据…',offline:'当前离线；显示上次结果，联网后自动恢复',retry:'连接暂时不稳定；保留上次结果，正在自动重试',login:'请先登录；返回本页后自动恢复',paused:'自动更新已暂停；返回共修页面后恢复'};setText('chant-live-state',labels[state]||'');if(state==='login')clearIdentity()}});
 async function load(){return live.refresh()}
 async function openGroup(id){selectedId=id;groupURL(id);if(current?.id!==id)paintGroup(null);await load();if(current?.id===id)say('成员来自Dharmagate登录账户；数量按各自授权自动更新。')}
 for(const id of ['chant-share-count','chant-contribute-group'])$(id).addEventListener('change',()=>{dirtyPrefs=true});
 const wake=()=>{if(visible())void live.refresh();else live.stop()};document.addEventListener('visibilitychange',wake);window.addEventListener('focus',wake);window.addEventListener('online',wake);window.addEventListener('offline',wake);window.addEventListener('pagehide',()=>live.stop());window.addEventListener('pageshow',wake);
 $('chant-community-refresh').onclick=()=>void load();$('chant-create-group').onsubmit=safe(async e=>{e.preventDefault();const b=$('chant-create-submit');b.disabled=true;try{const data=await api('/groups','POST',{name:$('chant-group-name').value,description:$('chant-group-note').value});await load();await openGroup(data.id);say('小组已创建，目前只有你一位成员。生成邀请后，可请其他已登录用户确认加入。')}finally{b.disabled=false}});
 $('chant-join-form').onsubmit=safe(async e=>{e.preventDefault();let token=$('chant-invite-token').value.trim();try{if(token.includes('://'))token=new URLSearchParams(new URL(token).hash.slice(1)).get('join')||''}catch{token=''}if(!/^[A-Za-z0-9_-]{43}$/.test(token)){say('请输入有效邀请链接或43位邀请码。');return}const data=await api('/join','POST',{token});$('chant-invite-token').value='';if(location.hash.startsWith('#join='))history.replaceState(null,'',location.pathname+location.search);await load();await openGroup(data.id);say('已加入。默认不公开个人计数，也不贡献数量；可在小组设置中自主选择。')});
 $('chant-invite-new').onclick=safe(async()=>{if(!current)return;const data=await api('/groups/'+current.id+'/invite','POST',{});$('chant-invite-link').value=new URL(data.path,location.origin).href;$('chant-invite-output').hidden=false;$('chant-invite-expiry').textContent='7天内有效，可邀请已有账号或新同修凭邀请注册；最多50次注册。生成新邀请会撤销之前的链接。请仅分享给想邀请的人。'});
 $('chant-copy-invite').onclick=safe(async()=>{await navigator.clipboard.writeText($('chant-invite-link').value);say('邀请链接已复制；尚未发送给任何人。')});
 $('chant-save-group-preferences').onclick=safe(async()=>{if(!current)return;await api('/groups/'+current.id+'/preferences','POST',{shareCount:$('chant-share-count').checked,contribute:$('chant-contribute-group').checked});dirtyPrefs=false;await openGroup(current.id);say('小组展示与贡献选择已保存。关闭贡献或退出后，此组有效贡献会随之撤回。')});
 async function cloudRecords(){const accountId=actor?.id;let after='',rows=[];do{const data=await api('/records'+(after?'?after='+encodeURIComponent(after):''));if(data.userId!==accountId||actor?.id!==accountId)throw Error('登录账号已变化，请刷新后重新读取。');rows.push(...data.records);after=data.next||'';if(rows.length>50000)throw Error('云端记录较多，请稍后分批查看。')}while(after);return rows}
 $('chant-cloud-refresh').onclick=safe(async()=>{const rows=await cloudRecords(),list=$('chant-cloud-records');list.replaceChildren();$('chant-cloud-summary').textContent=`本人云端共${rows.length}段练习，${fmt(rows.reduce((n,r)=>n+r.rawGroups,0)*10)}声。下列展示最近20段，不包含其他人的记录。`;for(const r of rows.sort((a,b)=>b.startedAt-a.startedAt).slice(0,20))list.append(make('p',`${new Date(r.startedAt).toLocaleString('zh-CN')} · ${fmt(r.rawGroups)}次记录 / ${fmt(r.rawGroups*10)}声`))});
 function paintSelection(){
   const rows=getRecords(),list=$('chant-upload-rows');
   const key=JSON.stringify([actor?.id,current?.id,receiptEnabled,rows]);
   if(key!==selectionKey){
     selectionKey=key;list.replaceChildren();
     if(!receiptEnabled)list.append(make('p','共修宿主尚未提供可查回执。'));
     else if(!rows.length)list.append(make('p','本机还没有已结束的记录。'));
     else for(const row of rows){
       const label=make('label'),input=make('input');input.type='checkbox';input.value=row.id;
       label.append(input,document.createTextNode(new Date(row.startedAt).toLocaleString('zh-CN')+' · '+fmt(row.rawGroups)+'次 '),make('span',''));list.append(label);
     }
   }
   for(const id of ['chant-group-check','chant-group-upload'])$(id).disabled=busy||!receiptEnabled||!rows.length;
 }
 async function reconcile(submit){
   if(busy||!actor||!current||!receiptEnabled)return;
   const account=actor.id,group=current.id,stamp=selectionKey;
   const selected=new Map([...$('chant-upload-rows').querySelectorAll('input:checked')].map(el=>[el.value,el]));
   const rows=getRecords().filter(row=>selected.has(row.id));
   if(!rows.length){say('请先选中属于本人的记录。');return}
   const counts={allocated:0,absent:0,conflict:0,created:0};
   const assertScope=()=>{if(actor?.id!==account||current?.id!==group||selectionKey!==stamp||!receiptEnabled)throw Error('账户、小组或记录已变化，请重新选择。')};
   busy=true;paintSelection();
   try{
     for(const row of rows){
       const result=await resolveRecord({row,account,group,api,assertScope,submit});
       assertScope();
       selected.get(row.id).parentElement.lastElementChild.textContent={allocated:'已有回执',absent:'尚未关联',conflict:'同编号内容冲突',created:'已关联'}[result];
       counts[result]++;
     }
     say('所选 '+rows.length+' 条：已有回执 '+counts.allocated+'，尚未关联 '+counts.absent+'，本次新增关联 '+counts.created+'，内容冲突 '+counts.conflict+'。');
   }finally{busy=false;if(current)paintSelection()}
 }
 $('chant-group-check').onclick=safe(()=>reconcile(false));
 $('chant-group-upload').onclick=safe(()=>reconcile(true));
 $('chant-group-leave').onclick=()=>{$('chant-confirm-leave').hidden=false};$('chant-group-close').onclick=()=>{$('chant-confirm-close').hidden=false};
 $('chant-cancel-leave').onclick=()=>{$('chant-confirm-leave').hidden=true};$('chant-cancel-close').onclick=()=>{$('chant-confirm-close').hidden=true};
 for(const action of ['leave','close'])$('chant-apply-'+action).onclick=safe(async()=>{if(!current)return;await api('/groups/'+current.id+'/'+action,'POST',{});current=null;await load();say(action==='close'?'小组已关闭，邀请失效；个人记录仍归本人。':'已退出小组；不再公开计数或贡献到此组。')});
 $('chant-register-form').onsubmit=safe(async e=>{e.preventDefault();let token=$('chant-register-invite').value.trim();try{if(token.includes('://'))token=new URLSearchParams(new URL(token).hash.slice(1)).get('join')||''}catch{token=''}if(!/^[A-Za-z0-9_-]{43}$/.test(token)){say('需要有效邀请才能注册。');return}const b=$('chant-register-submit');b.disabled=true;try{const r=await fetch('/auth-v2/invite/request',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-DG-Auth':'1'},body:JSON.stringify({email:$('chant-register-email').value.trim(),inviteToken:token})});if(r.status!==202)throw Error('验证申请未完成，请稍后重试。');$('chant-register-status').textContent='申请已接收。若邀请与邮箱符合条件，会收到10分钟内有效的验证链接。请在当前浏览器确认；确认成功后返回本页刷新登录状态，再确认加入小组。'}finally{b.disabled=false}});
 const token=new URLSearchParams(location.hash.slice(1)).get('join');if(token){$('chant-invite-token').value=token;$('chant-register-invite').value=token;onView('community');say('这是加入邀请。请先登录，再阅读说明并确认加入；不会自动加入。')}
 return {refresh:load,setActive(active){if(active)void load();else live.stop()}};
}
