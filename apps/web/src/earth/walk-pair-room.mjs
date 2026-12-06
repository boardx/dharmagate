// Only the two members receive an invitation. The transport supplies both session identities.
export function createWalkPairs({sessions,now,notify,blocked=()=>false,ttl=60000}){
 function clearZones(pair){
   for(const slot of pair.zones.values())clearTimeout(slot.timer);
   pair.zones.clear();
 }
 function change(pair,state){
   clearZones(pair);
   clearTimeout(pair.timer);pair.timer=null;pair.state=state;
 }
 function expired(pair){
   if(pair?.state==='pending'&&now()>=pair.expires){change(pair,'expired');return true}
   return false;
 }
 function publicView(member){
   const pair=member.walkPair;if(!pair)return null;
   expired(pair);
   const other=member.id===pair.from?pair.to:pair.from,slot=pair.zones.get(other);
   const otherZone=pair.state==='accepted'&&slot?.until>now()?slot.zone:null;
   return {otherZone,zoneExpires:otherZone?slot.until:null,id:pair.id,state:pair.state,from:pair.from,to:pair.to,expires:pair.expires,
     otherName:member.id===pair.from?pair.toName:pair.fromName};
 }
 const busy=member=>['pending','accepted'].includes(publicView(member)?.state);
 function nameOf(member){
   const ids=[...sessions.values()].filter(other=>other.name===member.name).map(other=>other.id).sort();
   return member.name+(ids.length>1?' #'+(ids.indexOf(member.id)+1):'');
 }
 function command(member,data,error){
   const pair=member.walkPair;
   if(expired(pair))notify();
   if(data.type==='walk_invite'){
     const other=sessions.get(data.target);
     if(!other||other===member||blocked(member.id,other.id))return error('walk_target');
     if(data.previous!==(pair?.id??null)||data.previousState!==(pair?.state??null))return error('walk_stale');
     if(busy(member)||busy(other))return error('walk_busy');
     member.walkAttempts=(member.walkAttempts??[]).filter(at=>now()-at<60000);
     if(member.walkAttempts.length>=3)return error('walk_rate');
     member.walkAttempts.push(now());
     const next={id:crypto.randomUUID(),from:member.id,to:other.id,fromName:nameOf(member),toName:nameOf(other),
       state:'pending',expires:now()+ttl,timer:null,zones:new Map()};
     const checkExpiry=()=>{
       if(next.state!=='pending')return;
       if(expired(next)){notify();return}
       next.timer=setTimeout(checkExpiry,Math.max(1,next.expires-now()));next.timer.unref?.();
     };
     checkExpiry();
     member.walkPair=other.walkPair=next;notify();return true;
   }
   if(!pair||data.request!==pair.id)return error('walk_stale');
   if(data.type==='walk_zone'){
     if(pair.state!=='accepted'||![null,'court','tea','hall'].includes(data.zone)||
        Object.keys(data).some(k=>!['type','request','zone','room'].includes(k)))return error('walk_stale');
     const prior=pair.zones.get(member.id);
     if(prior)clearTimeout(prior.timer);
     if(!data.zone)pair.zones.delete(member.id);
     else{
       const slot={zone:data.zone,until:now()+60000,timer:null};pair.zones.set(member.id,slot);
       const expire=()=>{
         if(pair.zones.get(member.id)!==slot)return;
         const left=slot.until-now();
         if(left>0){slot.timer=setTimeout(expire,left);slot.timer.unref?.();return}
         pair.zones.delete(member.id);notify();
       };expire();
     }
     notify();return true;
   }
   const action=data.action;
   if(pair.state==='pending'&&member.id===pair.to&&['accept','decline'].includes(action)){
     change(pair,action==='accept'?'accepted':'declined');
   }else if(pair.state==='pending'&&member.id===pair.from&&action==='cancel'){
     change(pair,'cancelled');
   }else if(pair.state==='accepted'&&action==='end'){
     change(pair,'ended');
   }else return error('walk_stale');
   notify();return true;
 }
 function leave(member){
   if(busy(member))change(member.walkPair,'departed');
 }
 function interrupt(a,b){
   const pair=sessions.get(a)?.walkPair;
   if(pair&&[pair.from,pair.to].includes(b)&&['pending','accepted'].includes(pair.state))change(pair,'ended');
 }
 return {publicView,command,leave,interrupt};
}
