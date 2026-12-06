import {createFixedPracticeRoom} from './fixed-practice-room.mjs';

// Install once in the authoritative transport host for the event's room.
// The HTTP/calendar worker supplies its trusted eventAdmission function.
export function createScheduledEventRooms({admission,clock=Date.now,createRoom}){
  const rooms=new Map();
  async function connect({id,request,env,ctx,send,disconnect}){
    if(typeof send!=='function'||typeof disconnect!=='function')throw Error('EVENT_TRANSPORT_REQUIRED');
    let grant=await admission(request,id,env,ctx);
    if(grant.capacity&&!createRoom)throw Error('EVENT_ROOM_FACTORY_REQUIRED');
    const capacity=grant.capacity??4;
    const occupied=rooms.get(id)?.people;
    const previous=occupied?.get(grant.subject);
    if(previous || occupied?.size>=capacity){
      if(previous && await previous.check())throw Error('EVENT_SEAT_IN_USE');
      if(occupied.size>=capacity)await Promise.all([...occupied.values()].map(member=>member.check()));
      grant=await admission(request,id,env,ctx);
    }
    let group=rooms.get(id);
    if(group&&!group.people.size&&group.expiresAt<=clock()){
      clearTimeout(group.expiry);
      rooms.delete(id);
      group=null;
    }
    if(!group){group={room:createRoom?createRoom({id,capacity}):createFixedPracticeRoom({now:clock}),people:new Map(),expiresAt:grant.expiresAt};rooms.set(id,group);}
    if(group.people.has(grant.subject))throw Error('EVENT_SEAT_IN_USE');
    if(group.people.size>=(grant.capacity??4))throw Error('EVENT_FULL');
    if(grant.capacity&&!grant.mayHost&&group.people.size>=grant.capacity-1&&
      ![...group.people.values()].some(person=>person.mayHost))throw Error('EVENT_HOST_SEAT_RESERVED');
    const member=group.room.connect({id:crypto.randomUUID(),mayHost:grant.mayHost,subject:grant.subject,reservationRevision:grant.reservationRevision,request,env,ctx,send,disconnect:reason=>{leave();disconnect(reason);}});
    clearTimeout(group.expiry);
    let closed=false,busy=false;
    function leave(){
      if(closed)return;
      closed=true;clearInterval(timer);group.people.delete(grant.subject);member.leave();
      if(!group.people.size){
        if(group.expiresAt>clock()){
          group.expiry=setTimeout(()=>{
            if(rooms.get(id)===group&&!group.people.size)rooms.delete(id);
          },group.expiresAt-clock());
          group.expiry.unref?.();
        }else rooms.delete(id);
      }
    }
    async function check(){
      if(closed)return false;
      try{
        const current=await admission(request,id,env,ctx);
        if(current.subject!==grant.subject||current.sessionRevision!==grant.sessionRevision||current.reservationRevision!==grant.reservationRevision||current.mayHost!==grant.mayHost||current.capacity!==grant.capacity||current.expiresAt!==grant.expiresAt)throw Error('EVENT_ACCESS_CHANGED');
        return !closed;
      }catch{if(!closed){leave();disconnect();}return false;}
    }
    const timer=setInterval(async()=>{if(!busy){busy=true;try{await check();}finally{busy=false;}}},1000);
    timer.unref?.();
    group.people.set(grant.subject,{check,mayHost:grant.mayHost});
    return {leave,checkAccess:check,async command(command){if(await check())return member.command(command);return false;}};
  }
  return {connect};
}
