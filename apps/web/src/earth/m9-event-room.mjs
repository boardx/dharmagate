import {createScheduledEventRooms} from './scheduled-event-room.mjs';

const initialStop='m9-court';
const modes=new Set(['3d','light']);
const text=(value,max)=>typeof value==='string'&&value.trim()&&value.trim().length<=max&&
  !/[\u0000-\u001f\u007f]/u.test(value);
const messageKey=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(value);

// The transport host supplies the M9 admission function and approved card IDs.
export function createM9EventRooms({admission,cardsForEvent,questionAnchors,clock=Date.now}){
  return createScheduledEventRooms({
    admission,clock,
    createRoom:({id})=>createM9Room(id,new Set(cardsForEvent(id)),questionAnchors,clock),
  });
}

function createM9Room(event,approvedCards,questionAnchors,clock){
  const members=new Map();
  const messages=[],reports=[];
  // Keep the preference by account within the live activity, independent of connection IDs.
  const blocks=new Map(),restrictions=new Map();
  const blocked=(a,b)=>Boolean(blocks.get(a)?.has(b)||blocks.get(b)?.has(a));
  let revision=0,card=null;
  function broadcast(){
    revision++;
    for(const {id,subject,send,mayHost} of members.values()){
      const roster=[...members.values()].map(peer=>({id:peer.id,name:peer.name,mode:peer.mode,mayHost:peer.mayHost,
        blocked:blocks.get(subject)?.has(peer.subject)??false}));
      send({type:'m9-state',event,revision,self:id,stop:initialStop,card,roster,
        ...(mayHost?{availableCards:[...approvedCards],
          reports:reports.filter(report=>report.authorSubject!==subject).map(report=>({
            id:report.id,name:report.name,text:report.text,status:report.status,
            restriction:restrictions.get(report.authorSubject)??null
          }))
        }:{}),
        muted:restrictions.get(subject)==='mute',questionsEnabled:Boolean(questionAnchors),
        messages:messages.filter(row=>!blocked(subject,row.subject)).map(row=>({id:row.id,author:row.author,name:row.name,text:row.text,anchored:Boolean(row.anchor),canReport:row.subject!==subject}))});
    }
  }
  return {connect({id,subject,reservationRevision,mayHost,request,env,ctx,send,disconnect}){
    let closed=false;
    const error=code=>{send({type:'m9-error',event,code});return false;};
    return {
      async command(data){
        if(closed)return false;
        if(!data||data.event!==event)return error('wrong_event');
        if(restrictions.get(subject)==='remove'){
          error('room_removed');
          disconnect('room_removed');
          return false;
        }
        const member=members.get(id);
        if(data.type==='m9-join'){
          if(member||!text(data.name,40)||!modes.has(data.mode))return error('invalid_join');
          members.set(id,{id,subject,name:data.name.trim(),mode:data.mode,lang:data.lang==='en'?'en':'zh',mayHost,send,disconnect});
        }else if(!member)return error('join_required');
        else if(data.type==='m9-block'){
          const target=members.get(data.target);
          if(!target||target.subject===subject||typeof data.blocked!=='boolean')return error('invalid_block');
          const hidden=blocks.get(subject)??new Set();
          if(data.blocked){
            hidden.add(target.subject);
            blocks.set(subject,hidden);
          }else{
            hidden.delete(target.subject);
            if(!hidden.size)blocks.delete(subject);
          }
        }else if(data.type==='m9-wave'){
          const now=clock();
          if(member.lastWave!==undefined&&now-member.lastWave<2000)return error('wave_rate');
          member.lastWave=now;
          for(const recipient of members.values()){
            if(!blocked(subject,recipient.subject))recipient.send({type:'m9-wave',event,name:member.name,self:recipient.id===id});
          }
          return true;
        }else if(data.type==='m9-mode'){
          if(!modes.has(data.mode))return error('invalid_mode');
          member.mode=data.mode;
        }else if(data.type==='m9-card'){
          if(!mayHost)return error('host_required');
          if(data.card!==null&&!approvedCards.has(data.card))return error('unknown_card');
          card=data.card;
        }else if(data.type==='m9-moderate'){
          if(!mayHost)return error('host_required');
          const report=reports.find(item=>item.id===data.report&&item.authorSubject!==subject);
          if(!report)return error('report_unavailable');
          const target=report.authorSubject,restriction=restrictions.get(target);
          if(data.action==='restore'){
            if(!restriction)return error('invalid_moderation');
            restrictions.delete(target);
          }else{
            if(report.status!=='pending'||!['dismiss','mute','remove'].includes(data.action))return error('invalid_moderation');
            report.status=data.action;
            if(data.action==='remove'||data.action==='mute'&&restriction!=='remove'){
              restrictions.set(target,data.action);
            }
            if(data.action==='remove'){
              const peer=[...members.values()].find(item=>item.subject===target);
              if(peer){
                peer.send({type:'m9-error',event,code:'room_removed'});
                peer.disconnect('room_removed');
                return true;
              }
            }
          }
        }else if(data.type==='m9-report'){
          const row=messages.find(item=>item.id===data.message);
          if(!row||row.subject===subject||blocked(subject,row.subject))return error('report_unavailable');
          let report=reports.find(item=>item.message===row.id&&item.reporter===subject);
          if(!report){
            if(reports.length>=100)return error('report_queue_full');
            report={id:crypto.randomUUID(),message:row.id,reporter:subject,authorSubject:row.subject,name:row.name,text:row.text,status:'pending'};
            reports.push(report);
            broadcast();
          }
          send({type:'m9-reported',event,id:report.id});
          return true;
        }else if(data.type==='m9-open-question'){
          const row=messages.find(item=>item.id===data.message);
          if(!row?.anchor||!questionAnchors||blocked(subject,row.subject))return error('anchor_unavailable');
          const result=await questionAnchors.reopen({request,env,ctx,event,anchor:row.anchor,lang:member.lang,mode:member.mode});
          if(closed)return false;
          if(result.status!=='current'||blocked(subject,row.subject))return error('anchor_unavailable');
          send({type:'m9-anchor',event,message:row.id,href:result.href});
          return true;
        }else if(data.type==='m9-text'){
          if(restrictions.get(subject)==='mute')return error('room_muted');
          if(!messageKey(data.key)||!text(data.text,240))return error('invalid_message');
          const body=data.text.trim();
          const prior=messages.find(row=>row.subject===subject&&row.reservationRevision===reservationRevision&&row.key===data.key);
          if(prior){
            if(prior.text!==body||prior.anchor?.card!==data.anchorCard)return error('message_key_conflict');
            send({type:'m9-sent',event,key:data.key,id:prior.id});
            return true;
          }
          let anchor;
          if(data.anchorCard!==undefined){
            if(!questionAnchors||!card||data.anchorCard!==card)return error('anchor_unavailable');
            const result=await questionAnchors.capture({request,env,ctx,event,card,lang:member.lang,mode:member.mode});
            if(closed)return false;
            if(result.status!=='current'||card!==data.anchorCard)return error('anchor_unavailable');
            anchor=result.anchor;
            // A retry may have arrived while the permission check was pending.
            const duplicate=messages.find(row=>row.subject===subject&&row.reservationRevision===reservationRevision&&row.key===data.key);
            if(duplicate){
              if(duplicate.text!==body||duplicate.anchor?.card!==data.anchorCard)return error('message_key_conflict');
              send({type:'m9-sent',event,key:data.key,id:duplicate.id});
              return true;
            }
          }
          const row={id:crypto.randomUUID(),author:id,name:member.name,text:body,subject,reservationRevision,key:data.key,anchor};
          messages.push(row);
          if(messages.length>100)messages.shift();
          send({type:'m9-sent',event,key:data.key,id:row.id});
        }else return error('unsupported');
        broadcast();
        return true;
      },
      leave(){
        if(closed)return;
        closed=true;
        if(members.delete(id)){
          if(!members.size)messages.length=0;
          broadcast();
        }
      },
    };
  }};
}
