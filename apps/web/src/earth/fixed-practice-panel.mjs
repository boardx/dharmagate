import {mountWalkPairPanel} from './walk-pair-panel.mjs';
// Append to the existing Huazang social panel only when its host advertises this protocol.
export function mountFixedPracticePanel(root,send){
 const english=new URL(location.href).searchParams.get('lang')==='en',t=(zh,en)=>english?en:zh;
 const panel=document.createElement('section'),title=document.createElement('h3'),status=document.createElement('p');
 title.textContent=t('同房共修计时','Shared practice timer');status.setAttribute('role','status');
 const clock=document.createElement('output'),input=document.createElement('input'),label=document.createElement('label');
 clock.setAttribute('aria-live','off');
 input.type='number';input.min='1';input.max='180';input.value='1';label.textContent=t('共修时长（分钟） ','Practice duration (minutes) ');label.append(input);
 panel.append(title,status,clock,label);
 const eventIds=new URL(location.href).searchParams.getAll('event');
 if(eventIds.length===1&&/^event-[0-9]{10}$/.test(eventIds[0])){
  const eventLink=document.createElement('a');
  eventLink.href='/world/events/'+eventIds[0]+'?lang='+(english?'en':'zh');
  eventLink.target='_blank';eventLink.rel='noopener';eventLink.dataset.eventDetails='';
  eventLink.textContent=t('本场活动详情（新标签页）','This event’s details (new tab)');
  panel.append(eventLink);
 }
 let current,self,receivedAt,interval,seatLabel='';
 const seats=document.createElement('section'),seatHeading=document.createElement('h4'),seatHelp=document.createElement('p');
 let pendingSeat=null,seatDeadline;
 const seatStatus=document.createElement('p');seatStatus.setAttribute('role','status');
 const seatList=document.createElement('ul'),seatButtons={};
 seats.dataset.quietSeats='';seats.hidden=true;seatHeading.textContent=t('自愿同坐','Optional shared sitting');
 seatHelp.textContent=t('选择就绪后，同房者可见你的状态。可单独暂歇或退出静坐并留在房间。','Choose ready to share your status with the room. You may pause or leave sitting while staying in the room.');
 seatList.setAttribute('aria-live','polite');seats.append(seatHeading,seatHelp,seatList,seatStatus);
 for(const [action,zh,en] of [['ready','加入并就绪','Join and mark ready'],['paused','我暂歇','Pause my sitting'],['left','退出静坐，留在房间','Leave sitting, stay in room']]){
   const button=document.createElement('button');button.type='button';button.textContent=t(zh,en);button.dataset.seat=action;
   button.onclick=()=>{
     const me=current?.peers.find(p=>p.id===self);
     if(current?.quietSeats!=='quiet-seat-v1'||!me||pendingSeat!==null)return;
     pendingSeat=me.seatVersion;
     for(const control of Object.values(seatButtons))control.disabled=true;
     seatStatus.textContent=t('正在等待房间确认静坐状态。','Waiting for the room to confirm your sitting status.');
     seatDeadline=setTimeout(()=>{
       finishSeat(t('尚未收到确认，可查看当前状态后重试。','No confirmation yet. Check your current status before retrying.'));
     },10000);
     if(send({type:'quiet_seat',action,expect:me.seatVersion})===false)
       finishSeat(t('房间连接已中断，可重新加入。','Disconnected. Rejoin the room to update your status.'));
   };
   seats.append(button);seatButtons[action]=button;
 }
 panel.append(seats);
 function finishSeat(message){
   clearTimeout(seatDeadline);pendingSeat=null;seatStatus.textContent=message;
   for(const control of Object.values(seatButtons))control.disabled=false;
 }
 function showSeats(state){
   seats.hidden=state.quietSeats!=='quiet-seat-v1';if(seats.hidden)return;
   const me=state.peers.find(p=>p.id===self),mine=me?.seat;
   if(pendingSeat!==null&&me?.seatVersion!==pendingSeat)
     finishSeat(t('房间已更新静坐状态。','The room updated your sitting status.'));
   seatButtons.ready.hidden=mine==='ready';seatButtons.ready.textContent=mine==='paused'?t('我已恢复就绪','Resume my sitting'):t('加入并就绪','Join and mark ready');
   seatButtons.paused.hidden=mine!=='ready';seatButtons.left.hidden=!['ready','paused'].includes(mine);
   const labels={ready:t('已就绪','Ready'),paused:t('已暂歇','Personally paused'),left:t('已退出静坐','Left sitting')};
   const members=state.peers.filter(p=>Object.hasOwn(labels,p.seat)).map(p=>{
     const same=state.peers.filter(peer=>peer.name===p.name).map(peer=>peer.id).sort();
     const name=p.name+(same.length>1?' #'+(same.indexOf(p.id)+1):'')+(p.id===self?t('（我）',' (you)'):'');
     return name+' · '+labels[p.seat];
   });
   const key=JSON.stringify(members);if(key===seatLabel)return;seatLabel=key;
   seatList.replaceChildren(...members.map(text=>{const li=document.createElement('li');li.textContent=text;return li}));
 }

 const actions={start:t('共同开始','Start together'),pause:t('暂停共修','Pause session'),resume:t('继续共修','Resume session'),finish:t('结束共修','End session')},buttons={};
 for(const [action,name] of Object.entries(actions)){
  const button=document.createElement('button');button.type='button';button.textContent=name;
  button.onclick=()=>{if(self===current?.host)send({type:'shared_timer',action,revision:current.revision,
   ...(action==='start'?{minutes:input.valueAsNumber}:{})})};buttons[action]=button;panel.append(button);
 }
 function draw(){
  if(!current)return;
  const timer=current.timer;
  const ms=timer.pausedRemaining-(timer.phase==='running'?performance.now()-receivedAt:0);
  const seconds=Math.max(0,Math.ceil(ms/1000));
  clock.value=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 }
 const showPairs=mountWalkPairPanel(panel,send,t);
 root.append(panel);
 return {syncRunningClock(timer){
  if(!current||timer.phase!=='running')return;
  current={...current,timer};receivedAt=performance.now();
 },update(state,member){
  self=member;current=state;showPairs(state,member);showSeats(state);receivedAt=performance.now();const phase=state.timer.phase;
  const role=self===state.host?t('主持','Host'):state.host?t('参与者','Participant'):t('等候主持','Waiting for host');
  status.textContent=role+' · '+({idle:t('尚未开始','Not started'),running:t('共修中','In session'),paused:t('已暂停','Paused'),finished:t('已完成','Completed')}[phase]||t('同步中','Synchronizing'));
  input.disabled=self!==state.host||['running','paused'].includes(phase);
  for(const [action,valid] of Object.entries({start:['idle','finished'],pause:['running'],resume:['paused'],finish:['running','paused','finished']})){
   buttons[action].disabled=self!==state.host||!valid.includes(phase);
  }
  clearInterval(interval);draw();if(phase==='running')interval=setInterval(draw,250);
 },dispose(){clearTimeout(seatDeadline);clearInterval(interval);panel.remove()}};
}
export const fixedPracticePanelSource='const mountWalkPairPanel='+mountWalkPairPanel.toString()+';\nexport '+mountFixedPracticePanel.toString();
