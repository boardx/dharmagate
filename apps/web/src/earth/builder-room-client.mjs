import {decodeRoomPose,encodeRoomPose} from './room-pose.mjs';

const byId=id=>document.getElementById(id);
const prefix='/api/earth/yard';
const headers={'Content-Type':'application/json','X-DG-Yard':'1','X-DG-World':'1'};
async function api(path,method='GET',body={}){
  const response=await fetch(prefix+path,method==='GET'?{}:{method,headers,body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});
  return data;
}
const explanation=error=>({
  YARD_LOGIN_REQUIRED:'请登录 DharmaGate，再返回此页。',
  YARD_REVISION_CONFLICT:'云端版本已更新。请先查看云端，再决定是否覆盖。',
  YARD_INVITE_INACTIVE:'邀请已撤销或过期，请向院落主人索取新链接。',
  YARD_INVITE_INVALID:'邀请链接不完整。',
  WORLD_ROOM_FORBIDDEN:'邀请已撤销或过期，请向院落主人索取新链接。',
})[error.message]??'暂时无法连接云端，请稍后重试。';

export function installBuilderRoom({fragment,site,serialize,restore,scene,plot,enterWalk,cloudSaved}){
  if(!['http:','https:'].includes(location.protocol)||fragment.has('yard')&&!fragment.has('invite'))return null;
  const token=fragment.get('invite'),visiting=token!==null;
  const panel=byId('yard-account'),status=byId('yard-status'),login=byId('yard-login');
  const cloud=byId('yard-cloud'),entry=byId('yard-entry'),roomPanel=byId('yard-room');
  const cloudSave=byId('yard-cloud-save'),cloudLoad=byId('yard-cloud-load');
  const create=byId('yard-invite-create'),revoke=byId('yard-invite-revoke'),inviteRow=byId('yard-invite-row');
  const inviteLink=byId('yard-invite-link'),ownerEnter=byId('yard-owner-enter');
  const join=byId('yard-join'),nickname=byId('yard-name');
  const connectCancel=byId('yard-connect-cancel');
  const people=byId('yard-people'),log=byId('yard-log'),circle=byId('yard-circle');
  const seat=byId('yard-circle-join'),start=byId('yard-circle-start');
  const query='?site='+encodeURIComponent(site||'general');
  const members=new Map();
  let remote=null,readyRoom=null,authenticated=false,waiting=false,socket=null,leaseTimer,motionTimer,clockTimer;
  let me=null,circleCount=0,endsAt=0,serverOffset=0,localSeat=false,priorPose='';
  const notice=text=>{status.textContent=text;};
  panel.hidden=false;
  if(visiting){
    panel.open=true;
    notice('使用 DharmaGate 账号进入邀请院落。');
  }

  function syncCloud(){
    cloud.hidden=!authenticated||visiting;
    login.hidden=authenticated;
    entry.hidden=!visiting||!readyRoom||Boolean(socket);
    connectCancel.hidden=!socket||socket.readyState!==0;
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
      if(error.status===401){authenticated=false;remote=null;}
      if(visiting&&error.status===404&&error.message==='YARD_INVITE_INACTIVE'){
        // Redeeming an invite reaches this response only after a verified session.
        authenticated=true;
        readyRoom=null;
      }
      if(error.message==='WORLD_ROOM_FORBIDDEN')readyRoom=null;
      notice(explanation(error));
    }finally{waiting=false;syncCloud();}
  }
  async function loadAccount(){
    if(visiting){
      readyRoom=await api('/redeem','POST',{token});
      if(!readyRoom.layout||!restore(readyRoom.layout))throw new Error('YARD_LAYOUT_INVALID');
      notice(`已载入受邀院落（版本 ${readyRoom.revision}）。输入昵称后进入同游。`);
    }else{
      remote=await api('/draft'+query);
      notice(remote.layout?'可以载入云端院落，或保存当前布局。':'已登录。可把当前布局保存到云端。');
    }
    authenticated=true;
  }
  const refreshLogin=()=>{if(!authenticated&&!waiting)run(loadAccount);};
  window.addEventListener('focus',refreshLogin);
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
    const url=new URL(location.href);
    url.hash=new URLSearchParams({invite:token}).toString();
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
    if((force||key!==priorPose)&&send({type:'move',...pose}))priorPose=key;
  }
  function addLog(message){
    const item=document.createElement('li');
    item.textContent=message;
    log.append(item);
    while(log.children.length>40)log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function reflectPeople(){
    const names=[...members.values()].map(person=>person.name+(person.seated?'（静坐）':''));
    people.textContent=names.length?'在线 '+names.length+' 人 · '+names.join('、'):'正在同步访客…';
  }
  function reflectCircle(){
    const remaining=Math.max(0,Math.ceil((endsAt-Date.now()-serverOffset)/1000));
    circle.textContent=remaining?'共坐剩余 '+remaining+' 秒 · '+circleCount+' 人':
      circleCount?'已有 '+circleCount+' 人加入。两人就座后可开始 1 分钟共坐。':'可以在院落里找个位置，和朋友一起静坐。';
    start.disabled=!localSeat||circleCount<2||remaining>0;
  }
  function setPerson(person){
    if(!person?.id)return;
    members.set(person.id,person);
    if(person.id===me){
      localSeat=person.seated===true;
      seat.textContent=localSeat?'结束静坐':'加入静坐';
      seat.setAttribute('aria-pressed',String(localSeat));
      scene?.setSeated(localSeat);
      reflectCircle();
    }else{
      const position=decodeRoomPose(person,plot());
      if(position)scene?.updateAvatar(person.id,{...position,seated:person.seated});
    }
  }
  function receive(event){
    let data;
    try{data=JSON.parse(event.data);}catch{return;}
    switch(data.type){
      case 'snapshot':
        for(const person of data.people)setPerson(person);
        reflectPeople();
        break;
      case 'state':
        setPerson(data.person);
        break;
      case 'presence':
        setPerson(data.person);
        reflectPeople();
        break;
      case 'left':
        scene?.removeAvatar(data.id);
        members.delete(data.id);
        reflectPeople();
        break;
      case 'earth_action':
        if(data.action==='wave'){
          scene?.waveAvatar(data.from);
          addLog(data.name+' 打了个招呼 👋');
        }
        break;
      case 'chat':
        addLog(data.name+'：'+data.text);
        break;
      case 'earth_circle':
        circleCount=data.count;endsAt=data.endsAt;serverOffset=data.now-Date.now();reflectCircle();
        break;
      case 'earth_receipt':
        if(data.code==='EARTH_CHAT_COOLDOWN'||data.code==='EARTH_ACTION_COOLDOWN')notice('操作太快，请稍后再试。');
        if(data.code==='EARTH_MUTED')notice('当前无法在此院落发言。');
        break;
      case 'notice':
        if(data.code==='EARTH_CIRCLE_FULL')notice('本轮静坐席已满。');
        if(data.code==='EARTH_CIRCLE_POSITION')notice('请先进入三维视图并同步位置。');
        if(data.code==='EARTH_CIRCLE_WAIT')notice('还需要一位朋友加入静坐。');
        break;
    }
  }
  function finish(text){
    const active=socket;
    socket=null;
    active?.close();
    clearInterval(leaseTimer);clearInterval(motionTimer);clearInterval(clockTimer);
    for(const id of members.keys())scene?.removeAvatar(id);
    members.clear();
    localSeat=false;circleCount=0;endsAt=0;priorPose='';
    scene?.setSeated(false);
    roomPanel.hidden=true;
    log.replaceChildren();
    notice(text);
    syncCloud();
  }
  join.addEventListener('click',()=>run(async()=>{
    if(!readyRoom||socket)return;
    const name=nickname.value.trim();
    if(!name||[...name].length>16){notice('请输入 1 到 16 个字符的昵称。');return;}
    const path='/rooms/'+readyRoom.room;
    const {id}=await api(path+'/join','POST',{name});
    me=id;
    const address=new URL(prefix+path+'/socket',location.href);
    address.protocol=address.protocol==='https:'?'wss:':'ws:';
    const ws=new WebSocket(address);
    socket=ws;
    ws.addEventListener('message',event=>{
      if(ws===socket)receive(event);
    });
    ws.addEventListener('open',()=>{
      if(ws!==socket)return;
      roomPanel.hidden=false;
      syncCloud();
      enterWalk();
      sendPose(true);
      send({type:'circle_status'});
      reflectCircle();
      notice('已进入院落。');
      motionTimer=setInterval(sendPose,135);
      clockTimer=setInterval(reflectCircle,450);
      leaseTimer=setInterval(async()=>{
        try{await api(path+'/renew','POST');}
        catch(error){
          if(ws!==socket)return;
          const inactive=error.message==='WORLD_ROOM_FORBIDDEN';
          if(inactive)readyRoom=null;
          finish(inactive?explanation(error):'同游连接已结束，请重新进入。');
        }
      },22000);
    });
    ws.addEventListener('close',()=>{if(ws===socket)finish('同游连接已结束，可重新进入。');});
    ws.addEventListener('error',()=>{if(ws===socket)finish('同游连接未完成，可重新进入。');});
    notice('正在连接同游房间…');
  }));
  connectCancel.addEventListener('click',()=>{if(socket?.readyState===0)finish('已取消进入同游。');});
  byId('yard-leave').addEventListener('click',()=>finish('已离开同游。'));
  const requestId=()=>crypto.randomUUID().replaceAll('-','');
  byId('yard-wave').addEventListener('click',()=>send({type:'earth_action',action:'wave',requestId:requestId()}));
  seat.addEventListener('click',()=>send({type:localSeat?'circle_leave':'circle_join'}));
  start.addEventListener('click',()=>send({type:'circle_start'}));
  byId('yard-chat').addEventListener('submit',event=>{
    event.preventDefault();
    const input=byId('yard-text'),text=input.value.trim();
    if(text&&send({type:'chat',text,requestId:requestId()}))input.value='';
  });
  window.addEventListener('pagehide',()=>{if(socket)finish('已离开同游。');});
  return {syncCloud};
}
