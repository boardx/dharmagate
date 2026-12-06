import {yardAvatarPresets,defaultYardPreset} from './yard-avatar-presets.mjs';
import {bindYardLotus} from './yard-lotus.mjs';
import {bindYardGreeting} from './yard-greeting.mjs';
import {decodeRoomPose,encodeRoomPose} from './room-pose.mjs';

import {mountRoomVoice} from './globe-voice-client.mjs';

const byId=id=>document.getElementById(id);
const prefix='/api/earth/yard';
const templateNamesEn={
  'sanchi-circuit':'Sanchi circumambulation courtyard',
  'foguang-terraces':'Foguang Temple terraces',
  'eiheiji-corridors':'Eiheiji woodland corridors',
  'sukhothai-lotus':'Sukhothai lotus-bud stupa courtyard',
  'jokhang-covered-court':'Jokhang covered courtyard',
  'lumbini-water-axis':'Lumbini water garden',
};
const headers={'Content-Type':'application/json','X-DG-Yard':'1','X-DG-World':'1'};
async function api(path,method='GET',body={},signal){
  const response=await fetch(prefix+path,method==='GET'?{}:{method,headers,body:JSON.stringify(body),signal});
  if(!response.ok){
    const details=await response.json().catch(()=>null);
    throw Object.assign(new Error(details?.error??'YARD_SERVICE_UNAVAILABLE'),{status:response.status,details});
  }
  return response.json();
}
const explanation=error=>({
  YARD_LOGIN_REQUIRED:'请登录 DharmaGate，再返回此页。',
  YARD_REVISION_CONFLICT:'云端版本已更新。请先查看云端，再决定是否覆盖。',
  YARD_INVITE_INACTIVE:'邀请已撤销或过期，请向院落主人索取新链接。',
  YARD_INVITE_INVALID:'邀请链接不完整。',
  WORLD_ROOM_FORBIDDEN:'邀请已撤销或过期，请向院落主人索取新链接。',
})[error.message]??'暂时无法连接云端，请稍后重试。';

export function yardInvitationUrl(address,site,token){
  const source=new URL(address),link=new URL(source.pathname,source.origin);
  if(site)link.searchParams.set('site',site);
  const languages=source.searchParams.getAll('lang');
  link.searchParams.set('lang',languages.length===1&&languages[0]==='en'?'en':'zh');
  link.hash=new URLSearchParams({invite:token}).toString();
  return link;
}

// The ordinary join endpoint can opt into signed alternatives in its capacity
// response. Older gateways keep returning their existing error and retry UI.
export function signedRoomAlternatives({room,site,errorCode,details}){
  if(errorCode!=='YARD_ROOM_FULL'||details?.room!==room||details.site!==(site||'general')||
    details.capabilities?.alternatives!=='signed-yard-invites-v1')return [];
  return details.alternatives;
}

export function installBuilderRoom({fragment,site,siteName,siteEnglish,serialize,restore,scene,plot,meetingTemplate,enterWalk,cloudSaved,resolveRoomAlternatives}){
  if(!['http:','https:'].includes(location.protocol)||fragment.has('yard')&&!fragment.has('invite'))return null;
  const tokens=fragment.getAll('invite'),visiting=tokens.length>0;
  const token=tokens.length===1?tokens[0]:null;
  const languages=new URL(location.href).searchParams.getAll('lang');
  const en=visiting&&languages.length===1&&languages[0]==='en';
  const tr=(zh,english)=>en?english:zh;
  const panel=byId('yard-account'),status=byId('yard-status'),login=byId('yard-login');
  const cloud=byId('yard-cloud'),entry=byId('yard-entry'),roomPanel=byId('yard-room');
  const cloudSave=byId('yard-cloud-save'),cloudLoad=byId('yard-cloud-load');
  const create=byId('yard-invite-create'),revoke=byId('yard-invite-revoke'),inviteRow=byId('yard-invite-row');
  const inviteLink=byId('yard-invite-link'),ownerEnter=byId('yard-owner-enter');
  const join=byId('yard-join'),nickname=byId('yard-name');
  const locationLabel=(en?siteEnglish:siteName)||siteName||site||tr('通用院落','General courtyard');
  const invitationContext=byId('yard-invitation-context'),retryInvite=byId('yard-invite-retry');
  const solo=byId('yard-solo');
  const alternatives=byId('yard-room-options'),chatInput=byId('yard-text');
  function clearAlternatives(){alternatives.replaceChildren();alternatives.hidden=true;}
  function offerAlternatives(room,error){
    // Optional authorized host binding. The ordinary yard has no room directory.
    if(error.status!==409||typeof resolveRoomAlternatives!=='function')return false;
    const choices=resolveRoomAlternatives({room,site,errorCode:error.message,details:error.details});
    if(!Array.isArray(choices))return false;
    const seen=new Set([room]);
    for(const choice of choices){
      if(typeof choice?.room!=='string'||!choice.room||seen.has(choice.room)||
          typeof choice.token!=='string'||!choice.token||choice.token===token)continue;
      seen.add(choice.room);
      const link=document.createElement('a');
      link.textContent=tr('打开房间邀请：','Open invitation for room ')+choice.room;
      link.href=yardInvitationUrl(location.href,site,choice.token).href;
      alternatives.append(link);
    }
    alternatives.hidden=seen.size===1;
    return !alternatives.hidden;
  }
  const privatePanel=byId('yard-private'),recipient=byId('yard-recipient'),lotus=byId('yard-lotus');
  const block=byId('yard-block'),privateStatus=byId('yard-private-status'),blocked=new Set();
  const hiddenAvatars=new Set(),visibilityButton=byId('yard-local-visibility');
  const reportPanel=byId('yard-report'),reportReason=byId('yard-report-reason'),reportButton=byId('yard-report-send'),reportStatus=byId('yard-report-status');
  const reasons=new Set(['harassment','spam','inappropriate']);
  let reportTarget='',reportRequest=null,retryReport=null,reportTimer;
  reportStatus.textContent='';
  if(en){
    byId('yard-report-title').textContent='Private report';
    byId('yard-report-fields').textContent='Only this room, both participant IDs and the selected reason are submitted.';
    byId('yard-report-reason-label').textContent='Reason';
    for(const option of reportReason.options||[])option.textContent=({'':'Choose a reason',harassment:'Harassment',spam:'Spam',inappropriate:'Inappropriate conduct'})[option.value];
  }
  function updateReport(){
    const id=recipient.value;
    if(id!==reportTarget){reportReason.value='';reportTarget=id;}
    reportButton.disabled=reportPanel.hidden||!members.has(id)||id===me||!reasons.has(reportReason.value)||Boolean(reportRequest);
    reportButton.textContent=members.has(id)&&id!==me?tr('私下举报 ','Report privately: ')+memberLabels.get(id)?.name:tr('提交举报','Submit report');
  }
  reportReason.addEventListener('change',updateReport);
  reportButton.addEventListener('click',()=>{
    updateReport();
    if(reportButton.disabled)return;
    const to=reportTarget,reason=reportReason.value;
    const id=retryReport?.to===to&&retryReport.reason===reason?retryReport.id:crypto.randomUUID().replaceAll('-','');
    reportRequest={id,to,reason,name:memberLabels.get(to).name};
    const fail=()=>{retryReport=reportRequest;reportRequest=null;reportStatus.textContent=tr('未收到举报确认。','The report has not been confirmed.');updateReport();};
    try{if(!send({type:'yard_report',to,reason,requestId:id})){fail();return;}}catch{fail();return;}
    updateReport();reportStatus.textContent=tr('正在提交举报…','Submitting report…');reportTimer=setTimeout(fail,8000);
  });
  visibilityButton.addEventListener('click',()=>{
    const id=recipient.value;
    if(!scene?.setAvatarVisible||privatePanel.hidden||!members.has(id)||id===me)return;
    if(hiddenAvatars.has(id))hiddenAvatars.delete(id);else hiddenAvatars.add(id);
    reflectPeople(false);
  });
  const gift=bindYardLotus({confirm:byId('yard-lotus-confirm'),retry:byId('yard-lotus-retry'),status:privateStatus,tr,send,
    current:()=>({room:joinedRoom,self:me,target:recipient.value,present:id=>members.has(id),
      canRetry:id=>id!==me&&!blocked.has(id)&&!privatePanel.hidden,
      name:id=>memberLabels.get(id)?.name,allowed:id=>members.has(id)&&id!==me&&!blocked.has(id)&&!privatePanel.hidden})});
  const greetButton=byId('yard-greet'),greetRetry=byId('yard-greet-retry');
  greetButton.textContent=tr('向此人问候','Greet this visitor');
  greetRetry.textContent=tr('重试问候','Retry greeting');
  const greeting=bindYardGreeting({button:greetButton,retry:greetRetry,status:byId('yard-greeting-status'),tr,send,
    current:()=>({id:joinedRoom,self:me,target:recipient.value,present:id=>members.has(id),
      name:id=>memberLabels.get(id)?.name,canGreet:id=>members.has(id)&&id!==me&&!blocked.has(id)&&!privatePanel.hidden}),
    received:id=>{if(blocked.has(id))return;scene?.waveAvatar?.(id);addLog(memberLabels.get(id).name+tr(' 向你问候 👋',' greeted you 👋'));}});
  const actionReturn=byId('yard-action-return'),rosterButtons=new Map();
  let selectedAction=null;
  actionReturn.textContent=tr('返回选择处','Return to selection');
  function openActions(id,origin){
    if(privatePanel.hidden||!members.has(id)||id===me)return;
    selectedAction={id,originId:id,name:memberLabels.get(id)?.name,origin};
    panel.open=true;
    recipient.value=id;
    privateStatus.textContent='';
    recipientControls();
    actionReturn.hidden=false;
    (lotus.disabled?block:lotus).focus();
  }
  function returnFromActions(focus){
    const selection=selectedAction;
    selectedAction=null;
    actionReturn.hidden=true;
    if(!selection||!focus)return;
    const {origin,originId}=selection;
    if(origin.isConnected&&origin.getClientRects().length)origin.focus();
    else (rosterButtons.get(originId)||people).focus();
  }
  actionReturn.addEventListener('click',()=>returnFromActions(true));
  privatePanel.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||!selectedAction)return;
    event.stopPropagation();event.preventDefault();returnFromActions(true);
  });
  const chatSendStatus=byId('yard-chat-send-status'),seenChat=new Set();
  let awaitingRejoinRoster=false,chatEcho=false,pendingChat=null,chatTimeout,chatScope=null,draftEdits=0;
  function clearChatSession(){
    clearTimeout(chatTimeout);pendingChat=null;chatScope=null;seenChat.clear();
    chatInput.value='';chatInput.setAttribute('aria-invalid','false');
    chatSendStatus.textContent='';log.replaceChildren();clearUnread();
  }
  const accountSummary=byId('yard-account-summary');
  const chatHint=byId('yard-chat-hint'),nameHint=byId('yard-name-hint');
  let firstUnread=null,composing=false;
  function recipientControls(){
    greeting.refresh();gift.refresh();
    const target=recipient.value;
    const selected=members.has(target)&&target!==me&&!privatePanel.hidden;
    lotus.disabled=!selected||blocked.has(target);
    lotus.textContent=selected?tr('免费送莲花给 ','Send a free lotus to ')+memberLabels.get(target)?.name:
      tr('私下送莲花','Send a private lotus');
    visibilityButton.hidden=!scene?.setAvatarVisible;
    visibilityButton.disabled=!selected;
    visibilityButton.setAttribute('aria-pressed',String(hiddenAvatars.has(target)));
    visibilityButton.textContent=hiddenAvatars.has(target)?tr('在我的场景中显示','Show in my scene'):tr('只为我隐藏此化身','Hide this avatar only for me');
    updateReport();
    block.disabled=!selected;
    block.setAttribute('aria-pressed',String(blocked.has(target)));
    block.textContent=blocked.has(target)?tr('取消屏蔽','Unblock visitor'):
      tr('屏蔽此人的文字、招呼和莲花','Block their chat, waves and lotuses');
  }
  function refreshRecipients(){
    if(privatePanel.hidden)return;
    const previous=recipient.value;
    const previousName=recipient.selectedOptions?.[0]?.textContent;
    const option=(value,text)=>{const item=document.createElement('option');item.value=value;item.textContent=text;return item;};
    recipient.replaceChildren(option('',tr('选择一名同房访客','Choose a room visitor')));
    for(const [id,label] of memberLabels)if(id!==me)recipient.append(option(id,label.name));
    recipient.value=members.has(previous)?previous:'';
    if(previous&&previousName&&!members.has(previous)&&!selectedAction)
      privateStatus.textContent=previousName+tr(' 已离开同游院落。',' left the courtyard.');
    for(const id of blocked)if(!members.has(id))blocked.delete(id);
    for(const id of hiddenAvatars)if(!members.has(id))hiddenAvatars.delete(id);
    recipientControls();
  }
  recipient.addEventListener('change',()=>{
    if(selectedAction){
      selectedAction.id=recipient.value;
      selectedAction.name=memberLabels.get(recipient.value)?.name;
    }
    recipientControls();
  });
  const nicknameField=byId('yard-nickname-field');
  let needsLogin=false,retryRedemption=false,retryJoin=false,connectionTimer;
  const timeoutNotice=tr('连接超时，可重试进入同一房间。','Connection timed out. Retry joining the same room.');
  const connectCancel=byId('yard-connect-cancel');
  const people=byId('yard-people'),log=byId('yard-log'),circle=byId('yard-circle');
  const seat=byId('yard-circle-join'),start=byId('yard-circle-start');
  const voicePanel=byId('yard-voice'),appearance=byId('yard-avatar-choice'),preset=byId('yard-avatar-preset');
  byId('yard-avatar-caption').textContent=tr('分身衣色','Avatar colour');
  byId('yard-avatar-source-title').textContent=tr('化身来源与使用范围','Avatar origin and usage');
  byId('yard-avatar-source').textContent=tr(
    '三款化身均由项目原创几何与配色生成，供本站开发使用。对外分发与再许可由项目权利人决定。Three.js 渲染库采用 MIT 许可。',
    'The project created the avatar geometry and three colour presets for use in site development. The project rights holder controls redistribution and sublicensing. The Three.js rendering library uses the MIT license.');
  for(const choice of preset.options??[]){
    const value=yardAvatarPresets[choice.value];
    if(value)choice.textContent=tr(value.zh,value.en);
  }
  const chatHistory=byId('yard-chat-history'),chatSummary=byId('yard-chat-summary');
  const chatForm=byId('yard-chat'),resumeWalk=byId('yard-resume-walk');
  resumeWalk.textContent=tr('返回步行','Return to walking');
  let readingChat=false;
  function pauseForChat(){
    if(!scene||roomPanel.hidden||readingChat)return;
    readingChat=true;
    scene.setInputPaused?.(true);
    resumeWalk.hidden=false;
  }
  function leaveChat(focusScene){
    if(!readingChat)return;
    readingChat=false;
    resumeWalk.hidden=true;
    scene.setInputPaused?.(false);
    if(focusScene)scene.focus?.();
  }
  chatForm.addEventListener('focusin',pauseForChat);
  log.addEventListener('pointerdown',pauseForChat);
  chatHistory.addEventListener('toggle',()=>{
    if(chatHistory.open&&panel.open)pauseForChat();
    else leaveChat(true);
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)leaveChat(true);});
  resumeWalk.addEventListener('click',()=>leaveChat(true));
  roomPanel.addEventListener('keydown',event=>{
    if(!readingChat||event.key!=='Escape'||event.isComposing||composing)return;
    event.preventDefault();
    leaveChat(true);
  });
  let voice=null,joinedRoom=null,joinGeneration=0,pendingJoin=null,unread=0;
  const query='?site='+encodeURIComponent(site||'general');
  const members=new Map(),memberLabels=new Map();
  let remote=null,readyRoom=null,authenticated=false,waiting=false,socket=null,leaseTimer,checkLease,renewal,motionTimer,clockTimer;
  let me=null,circleCount=0,endsAt=0,serverOffset=0,localSeat=false,seatIntent=null,seatTimer,priorPose='',lastPoseSent=-Infinity;
  const notice=text=>{status.textContent=text;};
  panel.hidden=false;
  if(visiting){
    panel.open=true;
    invitationContext.lang=en?'en':'zh-CN';
    login.href=en?'/en/login':'/zh/login';
    solo.href='/monastery/earth'+(/^DG-\d{2}$/.test(site)?'/sites/'+site:'')+(en?'?lang=en':'');
    solo.textContent=tr('取消会合，继续单人游览','Cancel meetup and explore on your own');
    if(en){
      for(const [element,label] of [[login,'Sign in to DharmaGate'],[join,'Join the courtyard'],[connectCancel,'Cancel connection']]){
        element.lang='en';
        element.textContent=label;
      }
      const nameLabel=nickname.labels?.[0]?.firstChild;
      if(nameLabel?.nodeType===3)nameLabel.textContent='Nickname';
      nickname.setAttribute('aria-label','Nickname');
      status.lang='en';
    }
    notice(tr('使用 DharmaGate 账号进入邀请院落。','Sign in to open your courtyard invitation.'));
  }

  function syncCloud(){
    cloud.hidden=!authenticated||visiting;
    login.hidden=visiting?!needsLogin:authenticated;
    solo.hidden=!visiting||Boolean(pendingJoin)||Boolean(socket);
    retryInvite.hidden=!visiting||(!retryRedemption&&!needsLogin)||waiting;
    retryInvite.textContent=needsLogin?tr('已登录，重新核对邀请','Check invitation after signing in'):tr('重新载入邀请','Reload invitation');
    nicknameField.hidden=!visiting||Boolean(socket)||(!readyRoom&&!needsLogin);
    invitationContext.hidden=!visiting;
    if(visiting){
      const details=[tr('邀请地点：','Invitation location: ')+locationLabel,tr('片区：固定邀请院落','Area: invited courtyard')];
      if(readyRoom){
        details.push(tr('房间 ','Room ')+readyRoom.room);
        const model=meetingTemplate?.();
        if(model){
          const [x,,z]=model.spawn;
          const templateName=(en&&templateNamesEn[model.id])||model.title;
          details.push(tr('集合点：','Meeting point: ')+templateName+
            tr(' · 步行起点的地面圆环',' · arrival ring at the start of the walk')+' (X '+x+', Z '+z+')');
        }
      }else{
        details.push(tr('核对邀请后显示房号和集合点','Room and meeting point available after invitation verification'));
      }
      if(pendingJoin||socket?.readyState===0)details.push(tr('正在连接','Connecting'));
      else if(socket?.readyState===1)details.push(tr('已加入','Joined'));
      else details.push(readyRoom?tr('尚未加入，可手动进入','Outside the room. Choose Join to enter'):tr('尚未加入','Outside the room'));
      invitationContext.textContent=details.join(' · ');
      join.textContent=retryJoin?tr('重试进入同游','Retry joining'):tr('进入同游','Join the courtyard');
    }
    entry.hidden=!visiting||!readyRoom||Boolean(socket);
    join.disabled=waiting||!readyRoom||Boolean(socket);
    connectCancel.hidden=!pendingJoin&&socket?.readyState!==0;
    cloudSave.disabled=!remote||waiting;
    cloudLoad.disabled=!remote?.layout||waiting;
    create.disabled=!remote?.layout||waiting||serialize()!==JSON.stringify(remote.layout);
    revoke.hidden=!remote?.inviteExpires;
    revoke.disabled=waiting;
  }
  async function run(task){
    if(waiting)return;
    waiting=true;
    syncCloud();
    try{await task();}
    catch(error){
      if(error.status===401){
        clearChatSession();gift.disconnect(false);privateStatus.textContent='';clearAlternatives();
        authenticated=false;remote=null;readyRoom=null;needsLogin=true;retryRedemption=false;
        notice(tr('请登录 DharmaGate，再返回原邀请。','Sign in to DharmaGate, then return to this invitation.'));
        return;
      }
      if(visiting){
        needsLogin=false;
        const permanent=['YARD_INVITE_INACTIVE','YARD_INVITE_INVALID','WORLD_ROOM_FORBIDDEN'].includes(error.message);
        if(permanent){clearChatSession();gift.disconnect(false);privateStatus.textContent='';clearAlternatives();}
        retryRedemption=!permanent&&!readyRoom;
        retryJoin=!permanent&&Boolean(readyRoom);
      }
      if(visiting&&error.status===404&&error.message==='YARD_INVITE_INACTIVE'){
        // Redeeming an invite reaches this response only after a verified session.
        authenticated=true;
        readyRoom=null;
      }
      if(error.message==='WORLD_ROOM_FORBIDDEN')readyRoom=null;
      const messages={YARD_LOGIN_REQUIRED:'Sign in to DharmaGate, then return to this invitation.',
        YARD_INVITE_INACTIVE:'This invitation expired or was revoked. Ask the owner for a new link.',
        WORLD_ROOM_FORBIDDEN:'This invitation is no longer active.',YARD_INVITE_INVALID:'This invitation link is incomplete.',
        YARD_LAYOUT_INVALID:'The invited courtyard could not be loaded.'};
      notice(tr(explanation(error),messages[error.message]??'Unable to connect. Please try again.'));
    }finally{waiting=false;syncCloud();}
  }
  async function loadAccount(){
    if(visiting){
      if(!token)throw new Error('YARD_INVITE_INVALID');
      notice(tr('正在核对邀请与集合点…','Checking the invitation and meeting point…'));
      const redeemed=await api('/redeem','POST',{token});
      if(!redeemed?.room||typeof redeemed.room!=='string'||['.','..'].includes(redeemed.room)||
        !redeemed.layout||!restore(redeemed.layout))throw new Error('YARD_LAYOUT_INVALID');
      readyRoom=redeemed;
      notice(tr(`已载入受邀院落（房间 ${redeemed.room}，版本 ${redeemed.revision}）。输入昵称后进入同游。`,
        `Invited courtyard · room ${redeemed.room}, revision ${redeemed.revision}. Enter a nickname and choose Join.`));
    }else{
      remote=await api('/draft'+query);
      notice(remote.layout?'可以载入云端院落，或保存当前布局。':'已登录。可把当前布局保存到云端。');
    }
    authenticated=true;needsLogin=false;retryRedemption=false;retryJoin=false;
  }
  retryInvite.addEventListener('click',()=>{if(retryRedemption||needsLogin)run(loadAccount);});
  const refreshLogin=()=>{if(!authenticated&&!waiting)run(loadAccount);};
  window.addEventListener('focus',refreshLogin);
  const resumeInvitation=()=>{if(visiting&&needsLogin&&!document.hidden)refreshLogin();};
  document.addEventListener?.('visibilitychange',resumeInvitation);
  window.addEventListener('pageshow',resumeInvitation);
  panel.addEventListener('toggle',()=>{if(panel.open)refreshLogin();});
  if(visiting)refreshLogin();

  cloudSave.addEventListener('click',()=>run(async()=>{
    const layout=JSON.parse(serialize());
    const {revision}=await api('/draft'+query,'PUT',{layout,revision:remote.revision});
    remote={...remote,revision,layout};
    cloudSaved(layout);
    notice('已保存到 DharmaGate 账号。');
  }));
  cloudLoad.addEventListener('click',()=>run(async()=>{
    await loadAccount();
    if(remote.layout&&restore(remote.layout))notice('已载入云端院落。');
  }));
  create.addEventListener('click',()=>run(async()=>{
    const {token,expires}=await api('/invite'+query,'POST',{revision:remote.revision});
    remote.inviteExpires=expires;
    const url=yardInvitationUrl(location.href,site,token);
    inviteLink.value=url.href;
    ownerEnter.href=url.href;
    inviteRow.hidden=false;
    inviteLink.focus();
    inviteLink.select();
    notice(`已为版本 ${remote.revision} 创建邀请，有效期 24 小时。可复制链接给朋友。`);
  }));
  byId('yard-invite-copy').addEventListener('click',async()=>{
    const url=inviteLink.value;
    if(inviteRow.hidden||!url)return;
    try{
      await navigator.clipboard.writeText(url);
      if(!inviteRow.hidden&&inviteLink.value===url)notice('邀请链接已复制。');
    }catch{
      if(inviteRow.hidden||inviteLink.value!==url)return;
      inviteLink.focus();
      inviteLink.select();
      notice('无法自动复制，已选中邀请链接，可手动复制。');
    }
  });
  revoke.addEventListener('click',()=>run(async()=>{
    await api('/invite'+query,'DELETE');
    remote.inviteExpires=0;
    inviteRow.hidden=true;
    inviteLink.value='';
    ownerEnter.removeAttribute('href');
    notice('邀请已撤销。已连接的访客会在会话续期时离开。');
  }));

  function send(value){
    if(socket?.readyState!==WebSocket.OPEN)return false;
    socket.send(JSON.stringify(value));
    return true;
  }
  function sendPose(force=false){
    if(!scene)return;
    const {x,z,yaw}=scene.pose();
    const pose=encodeRoomPose(x,z,yaw,plot());
    const key=JSON.stringify(pose.pose);
    if((force||key!==priorPose)&&send({type:'move',...pose})){
      priorPose=key;lastPoseSent=performance.now();
    }
  }
  function unreadSummary(){
    const suffix=unread?tr('（'+unread+' 条未读）',' ('+unread+' unread)'):'';
    chatSummary.textContent=tr('聊天与招呼','Chat and greetings')+suffix;
    accountSummary.textContent=tr('账号与朋友同游','Account and courtyard')+(panel.open?'':suffix);
  }
  function clearUnread(){
    unread=0;firstUnread=null;unreadSummary();
  }
  function resumeChat(){
    if(document.hidden||!panel.open||!chatHistory.open){unreadSummary();return;}
    if(firstUnread){
      const old=log.querySelector('[data-read-boundary]');
      old?.removeAttribute('data-read-boundary');
      firstUnread.setAttribute('data-read-boundary',tr('上次查看后','Since your last visit'));
      log.scrollTop+=firstUnread.getBoundingClientRect().top-log.getBoundingClientRect().top;
    }
    clearUnread();
  }
  panel.addEventListener('toggle',resumeChat);
  chatHistory.addEventListener('toggle',resumeChat);
  document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)resumeChat();});
  log.addEventListener('scroll',()=>{
    if(unread&&!document.hidden&&chatHistory.open&&panel.open&&log.scrollHeight-log.scrollTop-log.clientHeight<3)
      clearUnread();
  });
  function addLog(message){
    const reading=!document.hidden&&chatHistory.open&&panel.open;
    const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<3;
    const item=document.createElement('li');
    item.textContent=message;
    log.append(item);
    if(!reading||!atEnd){
      unread++;
      if(!firstUnread)firstUnread=item;
      unreadSummary();
    }
    while(log.children.length>40){
      const oldest=log.firstElementChild;
      if(oldest===firstUnread)firstUnread=oldest.nextElementSibling;
      oldest.remove();
    }
    if(reading&&atEnd)log.scrollTop=log.scrollHeight;
  }
  function reflectPeople(syncVoice=true){
    if(syncVoice)voice?.setRoom({roomId:joinedRoom,selfId:me,peers:[...members.keys()]});
    const groups=new Map();
    const nameOf=person=>person.name||tr('访客','Visitor');
    for(const person of members.values()){
      const name=nameOf(person);
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(person.id);
    }
    for(const ids of groups.values())ids.sort();
    const focused=document.activeElement;
    const actionHadFocus=selectedAction&&privatePanel.contains?.(focused);
    const oldButton=[...rosterButtons].find(([,node])=>node===focused)?.[0];
    rosterButtons.clear();
    memberLabels.clear();
    const entries=[];
    for(const person of members.values()){
      const base=nameOf(person),ids=groups.get(base);
      const name=base+(ids.length>1?' #'+(ids.indexOf(person.id)+1):'');
      const label=name+(person.seated===true?tr('（静坐）',' (seated)'):'')+
        (blocked.has(person.id)?tr('（我已屏蔽）',' (blocked by me)'):'')+
        (hiddenAvatars.has(person.id)?tr('（仅我隐藏）',' (hidden for me)'):'');
      scene?.setAvatarVisible?.(person.id,!hiddenAvatars.has(person.id));
      memberLabels.set(person.id,{name,label});
      scene?.setAvatarLabel?.(person.id,label);
      const actionable=!privatePanel.hidden&&person.id!==me;
      const entry=document.createElement(actionable?'button':'span');
      if(actionable){
        entry.type='button';
        entry.setAttribute('aria-controls','yard-private');
        entry.addEventListener('click',()=>openActions(person.id,entry));
        rosterButtons.set(person.id,entry);
      }
      entry.setAttribute('data-member',person.id);
      entry.setAttribute('data-posture',person.seated===true?'seated':'standing');
      const colour=Object.hasOwn(yardAvatarPresets,person.preset)?yardAvatarPresets[person.preset]:null;
      entry.textContent=label+(colour?tr('（'+colour.zh+'）',' ('+colour.en+')'):'');
      if(entries.length)entries.push('、');
      entries.push(entry);
    }
    refreshRecipients();
    people.replaceChildren(entries.length?'在线 '+members.size+' 人 · ':'正在同步访客…',...entries);
    if(oldButton)(rosterButtons.get(oldButton)||people).focus();
    if(selectedAction?.id&&!members.has(selectedAction.id)){
      privateStatus.textContent=selectedAction.name+tr(' 已离开同游院落。',' left the courtyard.');
      returnFromActions(actionHadFocus);
    }else if(selectedAction?.id)selectedAction.name=memberLabels.get(selectedAction.id)?.name;

  }
  function reflectCircle(){
    clearTimeout(clockTimer);
    const remaining=Math.max(0,Math.ceil((endsAt-Date.now()-serverOffset)/1000));
    if(seatIntent!==null){
      circle.textContent=seatIntent?tr('正在等待房间确认就座…','Waiting for the room to confirm your seat…'):
        tr('正在等待房间确认起身…','Waiting for the room to confirm you have stood up…');
      start.disabled=true;
      return;
    }
    circle.textContent=remaining?'共坐剩余 '+remaining+' 秒 · '+circleCount+' 人':
      circleCount?'已有 '+circleCount+' 人加入。两人就座后可开始 1 分钟共坐。':'可以在院落里找个位置，和朋友一起静坐。';
    start.disabled=!localSeat||circleCount<2||remaining>0;
    if(socket&&remaining>0&&!document.hidden)clockTimer=setTimeout(reflectCircle,Math.max(20,(endsAt-Date.now()-serverOffset)-(remaining-1)*1000));

  }
  function setLocalSeat(value){
    if(voice&&localSeat!==value)voice.setPracticeMuted(value);
    localSeat=value;
    if(value===seatIntent)clearSeatIntent();
    seat.textContent=value?tr('结束静坐','End seated practice'):tr('加入静坐','Join seated practice');
    seat.setAttribute('aria-pressed',String(value));
    scene?.setSeated(value);
    reflectCircle();
  }
  function setPerson(person){
    if(typeof person?.id!=='string'||!person.id)return;
    members.set(person.id,person);
    const colour=Object.hasOwn(yardAvatarPresets,person.preset)?person.preset:appearance.hidden?undefined:defaultYardPreset;
    if(person.id===me){
      if(voice&&person.muteReason==='host'){
        void voice.onRoomMessage({type:'voice-host-mute',room:joinedRoom,target:me,serverAuthorized:true});
      }
      setLocalSeat(person.seated===true);
      if(!appearance.hidden)preset.value=colour;
    }else{
      const position=decodeRoomPose(person,plot());
      if(position){
        scene?.updateAvatar(person.id,{...position,seated:person.seated,preset:colour});
        const label=memberLabels.get(person.id)?.label;
        if(label)scene?.setAvatarLabel?.(person.id,label);
        scene?.setAvatarVisible?.(person.id,!hiddenAvatars.has(person.id));
      }
      else scene?.removeAvatar(person.id);
    }
  }
  function receive(event){
    let data;
    try{data=JSON.parse(event.data);}catch{return;}
    if(!data||typeof data!=='object'||(data.room!==undefined&&data.room!==joinedRoom))return;
    switch(data.type){
      case 'signal':
      case 'voice-host-mute':
      case 'error':
        void voice?.onRoomMessage(data);
        break;
      case 'snapshot': {
        if(!Array.isArray(data.people))break;
        const present=new Set(data.people.map(person=>person.id));
        for(const id of members.keys()){
          if(present.has(id))continue;
          members.delete(id);
          if(id===me)setLocalSeat(false);
          scene?.removeAvatar(id);
        }
        for(const person of data.people)setPerson(person);
        reflectPeople();
        if(awaitingRejoinRoster&&present.has(me)){
          awaitingRejoinRoster=false;
          notice(tr('已重新进入房间 '+joinedRoom+'，当前名册已同步。','Rejoined room '+joinedRoom+'. The current roster is synchronized.'));
        }
        break;
      }
      case 'state':
        {
          const update=data.person;
          if(!update?.id)break;
          const prior=members.get(update.id);
          const person={...prior,...update};
          // A legacy movement update carries grid coordinates instead of a normalized pose.
          const grid=Number.isFinite(update.x)&&Number.isFinite(update.z);
          if(!Object.hasOwn(update,'pose')&&grid)delete person.pose;
          if(!Object.hasOwn(update,'poseReady')&&(grid||update.pose))delete person.poseReady;
          setPerson(person);
          if(!prior||prior.seated!==person.seated||prior.name!==person.name||prior.preset!==person.preset)reflectPeople();
        }
        break;
      case 'presence':
        setPerson(data.person);
        reflectPeople();
        break;
      case 'left':
        scene?.removeAvatar(data.id);
        members.delete(data.id);
        if(data.id===me)setLocalSeat(false);
        reflectPeople();
        break;
      case 'earth_action':
        if(data.action==='wave'&&members.has(data.from)&&!blocked.has(data.from)){
          scene?.waveAvatar(data.from);
          addLog(memberLabels.get(data.from).name+tr(' 打了个招呼 👋',' waved 👋'));
        }
        break;
      case 'yard_greeting':
      case 'yard_greet_receipt':
        greeting.receive(data);
        break;
      case 'yard_report_receipt':
        if(!reportPanel.hidden&&data.room===joinedRoom&&reportRequest&&data.requestId===reportRequest.id){
          clearTimeout(reportTimer);
          reportStatus.textContent=data.code==='stored'?tr('已私下提交对 ','Private report submitted for ')+reportRequest.name+tr(' 的举报。','.'):
            tr('举报未提交，请稍后重试。','Report not submitted. Try again later.');
          retryReport=data.code==='stored'?null:reportRequest;
          if(data.code==='stored'&&reportRequest.to===reportTarget&&reportReason.value===reportRequest.reason)reportReason.value='';
          reportRequest=null;updateReport();
        }
        break;
      case 'yard_block':
        if(!privatePanel.hidden&&data.room===joinedRoom&&members.has(data.to)&&typeof data.blocked==='boolean'){
          if(data.blocked){blocked.add(data.to);scene?.clearAvatarWave?.(data.to);}else blocked.delete(data.to);
          reflectPeople(false);
          privateStatus.textContent=memberLabels.get(data.to).name+(data.blocked?tr('：本次同房已屏蔽。',': blocked for this visit.'):tr('：已取消屏蔽。',': unblocked.'));
        }
        break;
      case 'yard_lotus_error':
        gift.receive(data);break;
      case 'yard_lotus':
        if(Object.hasOwn(data,'epoch')){gift.receive(data);break;}
        if(!privatePanel.hidden&&data.room===joinedRoom&&(data.sender===me||data.to===me)){
          const other=memberLabels.get(data.sender===me?data.to:data.sender);
          if(other)privateStatus.textContent=data.sender===me?tr('已私下送莲花给 ','Lotus sent privately to ')+other.name:
            tr('收到 ','Received a private lotus from ')+other.name+tr(' 私下送来的莲花。','.');
        }
        break;
      case 'chat': {
        if(typeof data.name!=='string'||typeof data.text!=='string')break;
        if(chatEcho){
          if(data.room!==joinedRoom||blocked.has(data.sender)||typeof data.sender!=='string'||typeof data.requestId!=='string'||data.requestId.length>64)break;
          if(data.sender===me&&pendingChat?.id===data.requestId&&pendingChat.text===data.text){
            if(draftEdits===pendingChat.edits&&chatInput.value.trim()===data.text)chatInput.value='';
            clearTimeout(chatTimeout);pendingChat=null;chatSendStatus.textContent=tr('消息已发送。','Message sent.');
          }
          const key=JSON.stringify([data.sender,data.requestId]);
          if(seenChat.has(key))break;
          seenChat.add(key);if(seenChat.size>128)seenChat.delete(seenChat.values().next().value);
        }
        addLog(data.name+'：'+data.text);
        break;
      }
      case 'earth_circle':
        circleCount=data.count;endsAt=data.endsAt;serverOffset=data.now-Date.now();reflectCircle();
        break;
      case 'earth_receipt':
        if(chatEcho&&data.room===joinedRoom&&pendingChat&&pendingChat.id===data.requestId&&
          ['EARTH_CHAT_COOLDOWN','YARD_CHAT_INVALID','EARTH_MUTED'].includes(data.code)){
          clearTimeout(chatTimeout);pendingChat=null;
          chatSendStatus.textContent=data.code==='EARTH_CHAT_COOLDOWN'?tr('发送太快，草稿已保留，请稍后重试。','Sending too quickly. Your draft is kept. Try again shortly.'):
            tr('消息未发送，草稿已保留。','Message not sent. Your draft is kept.');
        }
        if(data.code==='EARTH_CHAT_COOLDOWN'||data.code==='EARTH_ACTION_COOLDOWN')notice(tr('操作太快，请稍后再试。','Too many actions. Try again shortly.'));
        if(data.code==='YARD_TARGET_UNAVAILABLE')privateStatus.textContent=tr('该访客目前无法接收。','That visitor is unavailable.');
        if(data.code==='EARTH_MUTED')notice('当前无法在此院落发言。');
        break;
      case 'notice':
        if(seatIntent!==null&&['EARTH_CIRCLE_FULL','EARTH_CIRCLE_POSITION','EARTH_CIRCLE_WAIT'].includes(data.code)){
          clearSeatIntent();reflectCircle();
        }
        if(data.code==='EARTH_CIRCLE_FULL')notice('本轮静坐席已满。');
        if(data.code==='EARTH_CIRCLE_POSITION')notice('请先进入三维视图并同步位置。');
        if(data.code==='EARTH_CIRCLE_WAIT')notice('还需要一位朋友加入静坐。');
        break;
    }
  }
  function finish(text,keepDraft=false){
    leaveChat(false);
    clearAlternatives();
    composing=false;
    clearTimeout(chatTimeout);pendingChat=null;chatEcho=false;
    if(!keepDraft)clearChatSession();
    clearTimeout(connectionTimer);
    ++joinGeneration;
    pendingJoin?.abort();
    pendingJoin=null;
    voice?.dispose();
    voice=null;
    returnFromActions(false);rosterButtons.clear();scene?.onAvatarAction?.(null);
    clearTimeout(reportTimer);reportRequest=null;retryReport=null;reportTarget='';reportReason.value='';reportStatus.textContent='';reportPanel.hidden=true;
    hiddenAvatars.clear();
    gift.disconnect(keepDraft);greeting.reset(false);
    privatePanel.hidden=true;blocked.clear();recipient.replaceChildren();privateStatus.textContent='';
    chatHint.textContent='';
    voicePanel.hidden=true;
    appearance.hidden=true;
    joinedRoom=null;
    const active=socket;
    socket=null;
    if(active&&active.readyState<2)active.close(1000,'Courtyard session ended');
    clearInterval(leaseTimer);checkLease=null;renewal?.abort();renewal=null;clearTimeout(motionTimer);motionTimer=null;clearTimeout(clockTimer);scene?.onPoseChange?.(null);
    for(const id of members.keys())scene?.removeAvatar(id);
    members.clear();
    memberLabels.clear();
    people.replaceChildren();
    circleCount=0;endsAt=0;priorPose='';
    clearSeatIntent();
    setLocalSeat(false);
    roomPanel.hidden=true;
    awaitingRejoinRoster=false;
    notice(text);
    syncCloud();
    if(!entry.hidden)join.focus?.();
  }
  join.addEventListener('click',()=>run(async()=>{
    if(!readyRoom||socket)return;
    const name=nickname.value.trim();
    if(!name||[...name].length>16){nickname.focus?.();notice(tr('请输入 1 到 16 个字符的昵称。','Enter a nickname of 1 to 16 characters.'));return;}
    const room=readyRoom.room,generation=++joinGeneration;
    const path='/rooms/'+encodeURIComponent(room);
    retryJoin=false;clearAlternatives();
    notice(tr('正在请求进入同游房间…','Requesting to join the courtyard…'));
    pendingJoin=new AbortController();
    connectionTimer=setTimeout(()=>{
      if(generation!==joinGeneration)return;
      retryJoin=true;finish(timeoutNotice,true);
    },15000);
    syncCloud();
    let result;
    try{result=await api(path+'/join','POST',{name},pendingJoin.signal);}
    catch(error){
      if(generation!==joinGeneration)return;
      clearTimeout(connectionTimer);
      if(error.status===409&&error.message==='YARD_ROOM_FULL'&&
        (error.details.room===undefined||error.details.room===room)&&
        (error.details.site===undefined||error.details.site===(site||'general'))){
        retryJoin=true;
        const other=offerAlternatives(room,error);
        notice(other?tr('此房间已满。可选择新的房间邀请，或稍后重试原房间。','Room full. Choose another invitation or retry this room later.'):
          tr('此房间已满。可稍后重试，或继续单人游览。','Room full. Retry later or explore on your own.'));
        return;
      }
      throw error;
    }
    finally{if(generation===joinGeneration)pendingJoin=null;}
    if(generation!==joinGeneration)return;
    if(typeof result?.id!=='string'||!result.id){
      clearTimeout(connectionTimer);
      throw new Error('YARD_SERVICE_UNAVAILABLE');
    }
    const {id,room:confirmedRoom,capabilities}=result;
    if(Object.hasOwn(result,'room')&&confirmedRoom!==room){
      readyRoom=null;retryJoin=false;retryRedemption=true;
      finish(tr('入房确认与邀请不符，请重新核对邀请。','The room confirmation does not match this invitation. Reload the invitation.'));
      return;
    }
    // Only the authenticated join response may opt this exact room into either protocol.
    const confirmed=typeof room==='string'&&room.length>0&&confirmedRoom===room&&typeof id==='string'&&id.length>0;
    joinedRoom=room;
    me=id;
    const address=new URL(prefix+path+'/socket',location.href);
    address.protocol=address.protocol==='https:'?'wss:':'ws:';
    let ws;
    try{ws=new WebSocket(address);}catch(error){clearTimeout(connectionTimer);throw error;}
    socket=ws;
    ws.addEventListener('message',event=>{
      if(ws===socket)receive(event);
    });
    ws.addEventListener('open',()=>{
      if(ws!==socket)return;
      clearTimeout(connectionTimer);
      roomPanel.hidden=false;
      people.textContent=tr('正在同步房间名册…','Synchronizing the room roster…');
      const scope=JSON.stringify([room,id]);
      if(chatScope&&chatScope!==scope)clearChatSession();
      awaitingRejoinRoster=chatScope===scope;
      if(awaitingRejoinRoster)chatSendStatus.textContent=tr('已重新连接。保留了本页记录；断线期间的消息未同步。','Reconnected. This page kept its history. Messages from the gap were not synchronized.');
      chatScope=scope;
      chatEcho=confirmed&&capabilities?.chatEcho==='yard-chat-echo-v1';
      privatePanel.hidden=!(confirmed&&capabilities?.privateSocial==='yard-recipient-v1');
      reportPanel.hidden=privatePanel.hidden||capabilities?.privateReport!=='yard-report-v1';
      gift.join(room,id,privatePanel.hidden?null:capabilities?.privateLotus);
      greeting.reset(!privatePanel.hidden&&capabilities?.directedGreeting==='yard-directed-wave-v1');
      scene?.onAvatarAction?.(privatePanel.hidden?null:openActions);
      appearance.hidden=!(confirmed&&capabilities?.appearance==='globe-preset-v1');
      voicePanel.hidden=!(confirmed&&capabilities?.voice==='globe-webrtc-v1');
      if(!voicePanel.hidden){
        voice=mountRoomVoice({container:voicePanel,allowedRoom:room,voiceRelay:result.voiceRelay,sendSignal:value=>ws===socket&&send(value)});
        voice.setRoom({roomId:room,selfId:id,peers:[]});
      }
      syncCloud();
      enterWalk();
      if(chatInput.value)chatInput.focus?.();
      sendPose(true);
      send({type:'circle_status'});
      reflectCircle();
      notice(tr('已进入院落。','You have joined the courtyard.'));
      scene?.onPoseChange?.(()=>{
        if(motionTimer!=null||document.hidden||ws!==socket)return;
        const remaining=135-(performance.now()-lastPoseSent);
        if(remaining<=0){sendPose();return;}
        motionTimer=setTimeout(()=>{motionTimer=null;if(ws===socket&&!document.hidden)sendPose();},remaining);
      });
      checkLease=async()=>{
        if(ws!==socket||renewal)return;
        const activeRenewal=new AbortController();renewal=activeRenewal;
        try{await api(path+'/renew','POST',{},activeRenewal.signal);}
        catch(error){
          if(ws!==socket)return;
          const inactive=['WORLD_ROOM_FORBIDDEN','YARD_INVITE_INACTIVE','YARD_INVITE_INVALID'].includes(error.message);
          if(error.status===401){
            needsLogin=true;authenticated=false;readyRoom=null;
            finish(tr('会话已过期，请登录后返回原邀请。','Session expired. Sign in and return to this invitation.'));
          }else{
            if(inactive)readyRoom=null;
            retryJoin=!inactive;
            finish(inactive?tr(explanation(error),'This invitation is no longer active.'):
              tr('同游连接已结束，请重试进入。','Disconnected. Retry joining the courtyard.'),!inactive);
          }
        }finally{if(renewal===activeRenewal)renewal=null;}
      };
      leaseTimer=setInterval(checkLease,22000);
    });
    ws.addEventListener('close',event=>{
      if(ws!==socket)return;
      if(event.code===1008){
        readyRoom=null;retryJoin=false;retryRedemption=true;
        finish(tr('本页的房间权限已结束。要再次进入，请重新核对邀请。','Room access ended for this tab. Reload the invitation before joining again.'));
      }else{
        retryJoin=true;finish(tr('同游连接已结束，可重新进入。','Disconnected. Retry joining the courtyard.'),true);
      }
    });
    ws.addEventListener('error',()=>{if(ws===socket){retryJoin=true;finish(tr('同游连接未完成，可重新进入。','Connection failed. Retry joining the courtyard.'),true);}});
    notice(tr('正在连接同游房间…','Connecting to the courtyard…'));
  }));
  preset.addEventListener('change',()=>{
    if(!appearance.hidden&&Object.hasOwn(yardAvatarPresets,preset.value))send({type:'appearance',preset:preset.value});
  });
  connectCancel.addEventListener('click',()=>{if(pendingJoin||socket?.readyState===0)finish('已取消进入同游。');});
  byId('yard-leave').addEventListener('click',()=>finish('已离开同游。'));
  const requestId=()=>crypto.randomUUID().replaceAll('-','');
  lotus.addEventListener('click',()=>{
    if(gift.choose())return;
    const to=recipient.value;
    if(!privatePanel.hidden&&!lotus.disabled&&members.has(to))send({type:'yard_lotus',to,requestId:requestId()});
  });
  block.addEventListener('click',()=>{
    const to=recipient.value;
    if(!privatePanel.hidden&&!block.disabled&&members.has(to))send({type:'yard_block',to,blocked:!blocked.has(to)});
  });
  function showLength(input,limit,hint){
    const over=[...input.value.trim()].length>limit;
    input.setAttribute('aria-invalid',String(over));
    hint.textContent=over?tr('最多 '+limit+' 个字符。','Limit: '+limit+' characters.'):'';
  }
  nickname.addEventListener('input',()=>showLength(nickname,16,nameHint));
  chatInput.addEventListener('input',()=>{draftEdits++;showLength(chatInput,240,chatHint);});
  chatInput.addEventListener('compositionstart',()=>{composing=true;});
  chatInput.addEventListener('compositionend',()=>{composing=false;showLength(chatInput,240,chatHint);});
  byId('yard-wave').addEventListener('click',()=>send({type:'earth_action',action:'wave',requestId:requestId()}));
  function clearSeatIntent(){
    clearTimeout(seatTimer);seatIntent=null;seat.disabled=false;
  }
  seat.addEventListener('click',()=>{
    if(seatIntent!==null||!send({type:localSeat?'circle_leave':'circle_join'}))return;
    seatIntent=!localSeat;seat.disabled=true;reflectCircle();
    seatTimer=setTimeout(()=>{
      clearSeatIntent();reflectCircle();send({type:'circle_status'});
      notice(tr('尚未收到静坐确认，正在核对名册。可重试或离开同游。','Seat not confirmed yet. Checking the roster. You can retry or leave the room.'));
    },6000);
  });
  start.addEventListener('click',()=>send({type:'circle_start'}));
  chatForm.addEventListener('submit',event=>{
    event.preventDefault();
    if(composing)return;
    const input=chatInput,text=input.value.trim();
    if([...text].length>240){notice('聊天消息最多 240 个字符。');return;}
    if(!text)return;
    if(chatEcho&&pendingChat&&!pendingChat.timedOut){
      chatSendStatus.textContent=tr('正在等待房间确认上一条消息。','Waiting for the room to confirm the previous message.');return;
    }
    const id=chatEcho&&pendingChat?.text===text?pendingChat.id:requestId();
    try{
      if(!send({type:'chat',text,requestId:id}))throw new Error('disconnected');
    }catch{
      chatSendStatus.textContent=tr('发送失败，草稿已保留。','Send failed. Your draft is kept.');return;
    }
    if(chatEcho){
      pendingChat={id,text,edits:draftEdits,timedOut:false};
      chatSendStatus.textContent=tr('正在发送…','Sending…');
      clearTimeout(chatTimeout);
      chatTimeout=setTimeout(()=>{if(pendingChat?.id===id){
        pendingChat.timedOut=true;chatSendStatus.textContent=tr('房间尚未确认。可再次发送以重试。','Not yet confirmed. Send again to retry.');
      }},5000);
    }else{
      input.value='';chatSendStatus.textContent=tr('已提交通信连接，本房间不提供发送确认。','Submitted to the connection. This room does not provide delivery confirmation.');
    }
  });
  document.addEventListener?.('visibilitychange',()=>{
    clearTimeout(motionTimer);motionTimer=null;clearTimeout(clockTimer);
    if(!document.hidden&&socket?.readyState===WebSocket.OPEN){void checkLease?.();sendPose();reflectCircle();}
  });
  window.addEventListener('pagehide',()=>{finish('已离开同游。');});
  return {syncCloud};
}
