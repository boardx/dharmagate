// Explicitly joined loopback meetings exchange model positions and short-lived, directed messages.
export function mountCampusPair(controls,lang,stops,pose){
  if(document.getElementById('m9-event'))return null;
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return null;
  const field=document.createElement('fieldset'),title=document.createElement('legend'),button=document.createElement('button');
  const share=document.createElement('input'),status=document.createElement('p'),t=(zh,en)=>lang?en:zh;
  const site=location.pathname.includes('/DG-23')?'DG-23':'DG-28';
  const fragment=new URLSearchParams(location.hash.slice(1)),original=fragment.get('campusPair');
  let invited=/^[a-f0-9-]{36}$/.test(original||'')?original:null;
  const namedStops=fragment.getAll('meetAt');
  const arrivalStop=invited&&site==='DG-28'&&namedStops.length===1?stops.find(s=>s.id===namedStops[0]):null;
  window.addEventListener('hashchange',()=>{
    const next=new URLSearchParams(location.hash.slice(1));
    const nextId=next.get('campusPair');
    if(/^[a-f0-9-]{36}$/.test(nextId||'')&&(nextId!==invited||next.get('meetAt')!==fragment.get('meetAt')))location.reload();
  });
  const invalidDestination=Boolean(invited&&namedStops.length&&!arrivalStop);
  const pointLabel=document.createElement('p'),decline=document.createElement('a');
  function labelPoint(stop){
    pointLabel.hidden=!stop;
    pointLabel.textContent=stop?t('集合点：','Meeting point: ')+stop.name[lang]:'';
  }
  labelPoint(arrivalStop);
  decline.href=arrivalStop?'#stop-'+arrivalStop.id:location.pathname+location.search;
  decline.textContent=t('拒绝邀请并继续独行','Decline and keep walking alone');
  const start=document.getElementById('campus-start');
  const arrivalNotice=document.createElement('p');
  const declineBeforeWalk=decline.cloneNode(true);
  if(arrivalStop){
    arrivalNotice.dataset.campusInviteArrival=arrivalStop.id;
    arrivalNotice.append(pointLabel.textContent+' · ',declineBeforeWalk);
    if(arrivalStop.id==='m9-court'&&!document.getElementById('meeting-controls')){
      const light=document.createElement('a'),url=new URL(location.href);
      url.searchParams.set('mode','light');
      light.href=url.href;light.dataset.lightMeeting='';
      light.textContent=t('轻量参与','Join in lightweight mode');
      arrivalNotice.append(' · ',light);
    }
    start.before(arrivalNotice);
  }
  title.textContent=site==='DG-23'?t('法印路双人同行','Walk Fayin Road with a partner'):t('校园双人同行','Walk with a campus partner');button.type='button';
  share.readOnly=true;share.hidden=true;share.setAttribute('aria-label',t('同游邀请地址','Campus invitation link'));
  share.onclick=()=>share.select();
  field.dataset.campusPair='';status.setAttribute('role','status');field.append(title,pointLabel,button,decline,share,status);controls.append(field);
  let room=null,member=null,pending=false,timer=0,revision=0,updating=false;
  const note=document.createElement('p'),confirm=document.createElement('button'),actions=document.createElement('div');
  const feed=document.createElement('ul'),draft=document.createElement('input'),feedback=document.createElement('p');
  note.textContent=t('加入后双方可见模型位置，也可交换问候、短讯及虚拟莲花。离开即清除会面记录。','Joining shares your model position and enables greetings, short messages and virtual lotuses. Leaving clears the meeting history.');
  field.insertBefore(note,button);
  confirm.type='button';confirm.dataset.meetingConfirm='';actions.dataset.meetingActions='';
  draft.maxLength=120;draft.setAttribute('aria-label',t('给同伴的短讯','Message to partner'));
  feed.setAttribute('aria-label',t('本次会面','Meeting messages'));feed.setAttribute('aria-live','polite');
  const meeting=document.createElement('div');meeting.dataset.walkMeeting='';
  feedback.setAttribute('role','status');meeting.append(confirm,actions,feed,feedback);controls.append(meeting);
  let partnerRef=null,confirmed=null,lastEvent=0,sending=false;
  const labels={greet:t('问候','Greet'),lotus:t('赠送虚拟莲花','Give a virtual lotus'),bye:t('告别','Say goodbye')};
  function resetPartner(ref){
    partnerRef=ref;confirmed=null;meeting.hidden=!ref;confirm.hidden=!ref;actions.hidden=true;
    confirm.textContent=t('确认同伴 ','Confirm partner ')+(ref?.slice(0,8)||'');
    confirm.setAttribute('aria-pressed','false');
    draft.value='';lastEvent=0;feed.replaceChildren();feedback.textContent='';
  }
  confirm.onclick=()=>{confirmed=partnerRef;actions.hidden=!confirmed;confirm.setAttribute('aria-pressed',String(Boolean(confirmed)));};
  for(const kind of ['greet','chat','lotus','bye']){
    const control=document.createElement('button');control.type='button';control.dataset.meetingKind=kind;
    control.textContent=labels[kind]||t('发送短讯','Send message');
    if(kind==='chat')actions.append(draft);
    actions.append(control);
    control.onclick=async()=>{
      if(!confirmed||confirmed!==partnerRef||sending)return;
      const recipient=confirmed,rev=revision,text=draft.value.trim();
      if(kind==='chat'&&!text){draft.focus();return;}
      sending=true;
      try{
        await send('message',room,member,false,{'x-campus-target':recipient,'x-campus-kind':kind,
          ...(kind==='chat'?{'x-campus-text':encodeURIComponent(text)}:{})});
        if(revision!==rev||recipient!==partnerRef)return;
        if(kind==='chat'&&draft.value.trim()===text)draft.value='';
        feedback.textContent=t('已发送。','Sent.');await refresh();
      }catch(e){if(revision===rev&&recipient===partnerRef)feedback.textContent=e.status===429?t('操作太快，请稍后重试。','Please wait before sending again.'):t('未能确认送达，请检查同伴状态。','Delivery unconfirmed. Check your partner’s status.');}
      finally{if(revision===rev)sending=false;}
    };
  }
  function idle(){
    resetPartner(null);sending=false;
    button.textContent=invited?t('同意共享校园位置并加入','Share my campus position and join'):t('创建邀请并共享校园位置','Create invitation and share my campus position');
    decline.hidden=!invited;
    button.disabled=Boolean(invited&&invalidDestination);
    if(button.disabled)status.textContent=t('集合点无效，可拒绝邀请并独自继续。','Unknown meeting point. Decline the invitation to continue alone.');
    share.hidden=true;share.value='';delete field.dataset.partnerStop;
  }
  idle();
  function discardInvite(){
    if(!invited)return;
    invited=null;
    history.replaceState(history.state,'',location.pathname+location.search+(arrivalStop?'#stop-'+arrivalStop.id:''));
  }
  decline.onclick=declineBeforeWalk.onclick=event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();discardInvite();arrivalNotice.remove();idle();labelPoint(null);
    status.textContent=t('已拒绝邀请，可以独自继续游览。','Invitation declined. Continue walking alone.');
    (controls.hidden?start:button).focus();
  };
  async function send(action,id,who,keepalive=false,extra={}){
    const {x,z,stop}=pose();
    const resp=await fetch('/monastery/earth/campus-pair',{method:'POST',keepalive,signal:keepalive?undefined:AbortSignal.timeout?.(6000),cache:'no-store',credentials:'omit',redirect:'error',
      headers:{...extra,'x-campus-meeting':'direct-v1','x-campus-site':site,'x-campus-member':who,'x-campus-action':action,'x-campus-invite':id||'','x-campus-x':x.toFixed(1),'x-campus-z':z.toFixed(1),'x-campus-stop':stop||'path'}});
    if(!resp.ok)throw Object.assign(Error('room'),{status:resp.status});
    return resp.json();
  }
  function close(){
    ++revision;clearInterval(timer);timer=0;
    if(room&&member)send('leave',room,member,true).catch(()=>{});
    room=member=null;pending=false;updating=false;button.disabled=false;idle();status.textContent='';
  }
  function describe(data){
    const partner=data.partner;
    if(partnerRef!==data.partnerRef)resetPartner(data.partnerRef||null);
    for(const event of data.events||[]){
      if(event.seq<=lastEvent)continue;
      lastEvent=event.seq;
      const line=document.createElement('li');line.dataset.meetingEvent=event.kind;
      line.textContent=(event.from===partnerRef?t('同伴：','Partner: '):t('你：','You: '))+(labels[event.kind]||event.text);
      feed.append(line);if(feed.children.length>24)feed.firstElementChild.remove();
    }
    if(!partner){delete field.dataset.partnerStop;status.textContent=t('正在等候同伴。','Waiting for a partner.');return;}
    const named=stops.find(s=>s.id===partner.stop)?.name[lang]||t('步道','Path');
    const p=pose(),distance=Math.hypot(partner.x-p.x,partner.z-p.z);
    field.dataset.partnerStop=partner.stop;
    const message=t('同伴 ','Partner ')+(partnerRef?.slice(0,8)||'')+' · '+named+' · '+distance.toFixed(1)+' m';
    if(status.textContent!==message)status.textContent=message;
  }
  async function refresh(){
    if(updating||!room)return;
    const rev=revision;updating=true;
    try{const data=await send('pose',room,member);if(revision===rev)describe(data);}
    catch(e){if(revision!==rev)return;if(e.status===403||e.status===410){close();status.textContent=t('邀请已过期。','Invitation expired.');}
      else{delete field.dataset.partnerStop;status.textContent=t('位置暂未同步。','Position update delayed.');}}
    finally{if(revision===rev)updating=false;}
  }
  button.onclick=async()=>{
    if(room){discardInvite();close();labelPoint(null);status.textContent=t('已结束共享，可以独自继续游览。','Sharing ended. Continue walking alone.');return;}if(pending)return;
    pending=true;button.disabled=true;decline.hidden=true;const key=crypto.randomUUID(),rev=++revision;
    try{
      const data=await send(invited?'join':'create',invited,key,false,invited&&arrivalStop?{'x-campus-meet-at':arrivalStop.id}:{});
      if(revision!==rev){send('leave',data.invite,key,true).catch(()=>{});return;}
      member=key;room=data.invite;arrivalNotice.remove();button.textContent=t('结束位置共享','Stop sharing my position');
      const link=new URL(location.pathname,location.origin);
      link.searchParams.set('lang',lang?'en':'zh');
      const fragment=new URLSearchParams({campusPair:room});
      const point=site==='DG-28'?stops.find(s=>s.id===data.meetAt):null;
      if(point)fragment.set('meetAt',point.id);
      link.hash=fragment.toString();labelPoint(point);
      share.value=link.href;share.hidden=false;describe(data);timer=setInterval(refresh,800);
    }catch(e){if(revision===rev)status.textContent=e.status===409?t('两人已到齐。','Both places are taken.'):t('邀请不可用，可继续独行。','Invitation unavailable. Continue walking alone.');}
    finally{if(revision===rev){pending=false;button.disabled=false;decline.hidden=!invited||Boolean(room);}}
  };
  return {close,arrivalStop};
}
