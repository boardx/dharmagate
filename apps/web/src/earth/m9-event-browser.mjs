import {renderCampusPage} from './nalanda-campus-page.mjs';
import {campusPath} from './nalanda-campus-model.mjs';

export const m9RoomScript='/world/m9-room.js';

export function renderM9Event(event,lang,mode){
  const en=lang==='en',t=(zh,enText)=>en?enText:zh;
  const detail='/world/events/'+event+'?lang='+lang;
  const alternate=mode==='light'?'3d':'light';
  const panel='<section id="m9-event" data-event="'+event+'" data-mode="'+mode+'">'+
    '<h2>'+t('M9 活动','M9 event')+'</h2><nav><a href="'+detail+'">'+t('返回活动详情','Back to event')+'</a> · '+
    '<a href="'+detail+'&amp;view=room&amp;mode='+alternate+(alternate==='3d'?'#stop-m9-court':'')+'">'+t(alternate==='light'?'轻量模式':'3D 模式',alternate==='light'?'Lightweight view':'3D view')+'</a></nav>'+
    '<form data-room-join><label>'+t('显示名称','Display name')+' <input required maxlength="40"></label> <button>'+t('加入','Join')+'</button></form>'+
    '<p role="status" data-room-status></p><p data-room-card></p>'+
    '<form data-room-cards hidden><label>'+t('选取资料','Choose a card')+' <select></select></label> <button>'+
    t('更新当前资料','Update current card')+'</button></form><ul data-room-roster aria-label="'+t('在场者','Attendees')+'"></ul>'+
    '<p role="status" data-room-report-status></p><section data-room-reports hidden><h3>'+
    t('本场举报','Room reports')+'</h3><ul></ul></section>'+
    '<ol data-room-messages aria-label="'+t('房间文字','Room messages')+'"></ol><form data-room-text hidden><label>'+
    t('消息','Message')+' <input required maxlength="240"></label> <label data-question-option hidden><input type="checkbox">'+
    t('附上当前资料出处','Attach current card source')+'</label> <button>'+t('发送','Send')+'</button></form>'+
    '<button type="button" data-room-wave hidden>'+t('挥手','Wave')+'</button> <p role="status" data-room-gesture></p>'+
    '<button type="button" data-room-leave hidden>'+t('离开房间','Leave room')+'</button></section>';
  const script='<script type="module" src="'+m9RoomScript+'"></script>';
  if(mode==='light')return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>M9</title><main>'+panel+'</main>'+script+'</html>';
  const scene=new URL(campusPath,'https://dharmagate.invalid');
  scene.search=new URLSearchParams({lang,destination:'m9',arrival:'stop',from:'map'});
  return renderCampusPage(scene).replace('</main>',panel+'</main>'+script);
}

function mountM9Room(){
  const root=document.querySelector('#m9-event');
  if(!root)return;
  const en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh;
  const event=root.dataset.event,mode=root.dataset.mode;
  const join=root.querySelector('[data-room-join]'), form=root.querySelector('[data-room-text]');
  const wave=root.querySelector('[data-room-wave]'),gesture=root.querySelector('[data-room-gesture]');
  const leave=root.querySelector('[data-room-leave]'),status=root.querySelector('[data-room-status]');
  const card=root.querySelector('[data-room-card]'),picker=root.querySelector('[data-room-cards]');
  const select=picker.querySelector('select');
  let displayedCard,opening;
  const questionOption=root.querySelector('[data-question-option]');
  const attach=questionOption.querySelector('input');
  const roster=root.querySelector('[data-room-roster]'),messages=root.querySelector('[data-room-messages]');
  const reportPanel=root.querySelector('[data-room-reports]'),reportList=reportPanel.querySelector('ul');
  const reportStatus=root.querySelector('[data-room-report-status]');
  const button=join.querySelector('button'),draft=form.querySelector('input');
  let socket,pending,gestureTimer,wasRemoved;
  const publish=form.querySelector('button');
  const rosterItems=new Map();
  function send(data){if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({event,...data}));}
  join.addEventListener('submit',e=>{
    e.preventDefault();
    if(socket)return;
    const endpoint=new URL('/world/m9-room-socket/'+event,location.href);
    endpoint.protocol=location.protocol==='https:'?'wss:':'ws:';
    wasRemoved=false;
    const peer=socket=new WebSocket(endpoint);
    button.disabled=true;
    status.textContent=t('正在连接房间…','Connecting to the room…');
    peer.addEventListener('open',()=>send({type:'m9-join',name:join.querySelector('input').value,mode,lang:en?'en':'zh'}));
    peer.addEventListener('message',({data})=>{
      const frame=JSON.parse(data);
      if(frame.event!==event)return;
      if(frame.type==='m9-state'){
        join.hidden=true;
        form.hidden=leave.hidden=wave.hidden=false;
        publish.disabled=frame.muted===true;
        status.textContent=frame.muted?t('已加入 M9，文字发言已暂停。','Joined M9. Text is muted.'):t('已加入 M9','Joined M9');
        card.textContent=frame.card?t('当前资料 · ','Current card · ')+frame.card:'';
        picker.hidden=!Array.isArray(frame.availableCards)||!frame.availableCards.length;
        if(!picker.hidden){
          if(select.options.length===0){
            select.append(new Option(t('清除当前资料','Clear current card'),''));
            for(const id of frame.availableCards)select.append(new Option(id,id));
          }
          if(displayedCard!==frame.card)select.value=frame.card??'';
        }
        displayedCard=frame.card;
        questionOption.hidden=!frame.questionsEnabled||!displayedCard;
        if(questionOption.hidden)attach.checked=false;
        const present=new Set();
        for(const member of frame.roster){
          present.add(member.id);
          let row=rosterItems.get(member.id);
          if(!row){
            const item=document.createElement('li'),name=document.createElement('span');
            name.dataset.roomName='';
            item.append(name);
            row={item,name};
            if(member.id!==frame.self){
              row.control=document.createElement('button');
              row.control.type='button';
              item.append(' ',row.control);
            }
            rosterItems.set(member.id,row);
            roster.append(item);
          }
          row.name.textContent=member.name;
          if(row.control){
            const label=member.blocked?t('解除屏蔽','Unblock'):t('屏蔽','Block');
            row.control.textContent=label;
            row.control.setAttribute('aria-label',label+' '+member.name);
            row.control.onclick=()=>{
              clearTimeout(gestureTimer);
              gesture.textContent='';
              send({type:'m9-block',target:member.id,blocked:!member.blocked});
            };
          }
        }
        for(const [id,row] of rosterItems){
          if(!present.has(id)){
            row.item.remove();
            rosterItems.delete(id);
          }
        }
        reportPanel.hidden=!Array.isArray(frame.reports);
        reportList.replaceChildren(...(frame.reports??[]).map(report=>{
          const item=document.createElement('li');
          const decisions={pending:t('待处理','Pending'),dismiss:t('已驳回','Dismissed'),
            mute:t('已禁言','Muted'),remove:t('已移出','Removed')};
          item.textContent=report.id+' · '+report.name+' · '+report.text+' · '+decisions[report.status];
          const actions=report.status==='pending'?[['dismiss',t('驳回','Dismiss report')],
            ['mute',t('禁言','Mute participant')],['remove',t('移出','Remove participant')]]:[];
          if(report.restriction)actions.push(['restore',report.restriction==='remove'?t('允许返回','Allow return'):t('解除禁言','Unmute participant')]);
          for(const [action,label] of actions){
            const control=document.createElement('button');
            control.type='button';
            control.textContent=label;
            control.onclick=()=>send({type:'m9-moderate',report:report.id,action});
            item.append(' ',control);
          }
          return item;
        }));
        messages.replaceChildren(...frame.messages.map(message=>{
          const item=document.createElement('li');
          item.textContent=message.name+' · '+message.text;
          if(message.canReport){
            const report=document.createElement('button');
            report.type='button';
            report.textContent=t('举报','Report');
            report.onclick=()=>send({type:'m9-report',message:message.id});
            item.append(' ',report);
          }
          if(message.anchored){
            const open=document.createElement('button');
            open.type='button';
            open.textContent=t('打开出处','Open source');
            open.onclick=()=>{
              opening=message.id;
              send({type:'m9-open-question',message:message.id});
            };
            item.append(' ',open);
          }
          return item;
        }));
      }else if(frame.type==='m9-reported'){
        reportStatus.textContent=t('举报编号 · ','Report reference · ')+frame.id;
      }else if(frame.type==='m9-wave'){
        clearTimeout(gestureTimer);
        gesture.textContent=frame.self?t('你挥了手。','You waved.'):
          (en?frame.name+' waved.':frame.name+' 挥了手。');
        gestureTimer=setTimeout(()=>{gesture.textContent='';},3000);
      }else if(frame.type==='m9-anchor'&&frame.message===opening){
        opening=undefined;
        const target=new URL(frame.href,location.origin);
        if(target.origin===location.origin)location.assign(target.href);
      }else if(frame.type==='m9-sent'&&frame.key===pending?.key){
        if(draft.value===pending.text)draft.value='';
        pending=null;
      }else if(frame.type==='m9-error'){
        opening=undefined;
        if(frame.code==='room_removed')wasRemoved=true;
        status.textContent=t('房间未接受这次操作。','The room rejected this action.');
        if(!join.hidden)peer.close();
      }
    });
    peer.addEventListener('close',event=>{
      socket=null;
      button.disabled=false;
      join.hidden=false;
      form.hidden=leave.hidden=picker.hidden=wave.hidden=true;
      clearTimeout(gestureTimer);
      gesture.textContent='';
      select.replaceChildren();
      displayedCard=opening=undefined;
      roster.replaceChildren();
      rosterItems.clear();
      messages.replaceChildren();
      card.textContent='';
      reportList.replaceChildren();
      reportPanel.hidden=true;
      reportStatus.textContent='';
      status.textContent=wasRemoved||event.reason==='room_removed'?t('主持已移出你。','The host removed you.'):t('房间连接已关闭。','Room connection closed.');
    });
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(publish.disabled||!draft.value.trim())return;
    const value=draft.value;
    const anchorCard=!questionOption.hidden&&attach.checked?displayedCard:undefined;
    if(pending?.text!==value||pending.anchorCard!==anchorCard)pending={text:value,key:crypto.randomUUID(),anchorCard};
    send({type:'m9-text',...pending});
  });
  picker.addEventListener('submit',e=>{
    e.preventDefault();
    if(!picker.hidden)send({type:'m9-card',card:select.value||null});
  });
  wave.addEventListener('click',()=>send({type:'m9-wave'}));
  leave.addEventListener('click',()=>{pending=null;draft.value='';socket?.close();});
  window.addEventListener('pagehide',()=>socket?.close());
}
export const m9RoomClient='('+mountM9Room.toString()+')();';
