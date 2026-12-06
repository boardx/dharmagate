import {randomUUID} from 'node:crypto';
import {campusStops} from '../../apps/web/src/earth/nalanda-campus-model.mjs';

const stops=new Set(['path',...campusStops.map(s=>s.id)]);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function campusPairRoom(){
  const rooms=new Map(),lifetime=90000;
  function expire(id,room){
    clearTimeout(room.timer);
    const now=Date.now();
    for(const [key,p] of room.people)if(p.until<=now){room.people.delete(key);room.messages=[];}
    if(!room.people.size){rooms.delete(id);return;}
    const next=Math.min(...Array.from(room.people.values(),p=>p.until));
    room.timer=setTimeout(()=>expire(id,room),Math.max(1,next-now));room.timer.unref();
  }
  return (req,res)=>{
    const reply=(code,data={})=>res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(data));
    if(req.method!=='POST')return reply(405);
    if(!['localhost','127.0.0.1','[::1]'].some(host=>req.headers.origin==='http://'+host+':'+req.socket.localPort))return reply(403);
    const h=req.headers,person=h['x-campus-member'],action=h['x-campus-action'];
    const site=h['x-campus-site']??'DG-28';
    if(!uuid.test(person||'')||!['DG-28','DG-23'].includes(site))return reply(400);
    let id=h['x-campus-invite'],room=rooms.get(id);
    if(action==='create'){
      if(rooms.size>=256)return reply(503);
      id=randomUUID();room={site,people:new Map(),messages:[],sequence:0};
    }else{
      if(room)expire(id,room);
      room=rooms.get(id);if(!room||room.site!==site)return reply(410);
    }
    if(action==='leave'){if(room.people.delete(person))room.messages=[];expire(id,room);return reply(200);}
    if(action==='message'){
      const sender=room.people.get(person);
      const target=[...room.people.values()].find(p=>p.ref===h['x-campus-target']);
      if(!sender?.direct||!target?.direct||sender===target)return reply(403);
      const kind=h['x-campus-kind'];
      if(!['greet','chat','lotus','bye'].includes(kind))return reply(400);
      let text='';
      if(kind==='chat'){
        try{text=decodeURIComponent(h['x-campus-text']||'').trim();}catch{return reply(400);}
        if(!text||[...text].length>120||/[\x00-\x1f\x7f]/.test(text))return reply(400);
      }
      const now=Date.now();
      if(now-(sender.lastSent||0)<400)return reply(429);
      sender.lastSent=now;
      const event={seq:++room.sequence,from:sender.ref,kind,text};
      room.messages.push(event);
      if(room.messages.length>24)room.messages.shift();
      return reply(200,{event});
    }
    if(!['create','join','pose'].includes(action))return reply(400);
    if(action==='pose'&&!room.people.has(person))return reply(403);
    if(room.people.size===2&&!room.people.has(person))return reply(409);
    const x=Number(h['x-campus-x']),z=Number(h['x-campus-z']),stop=h['x-campus-stop'];
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>32||(site==='DG-28'?Math.abs(z)>32:z < -205 || z > 20)||!(site==='DG-28'?stops.has(stop):['path','visit-0','visit-1'].includes(stop)))return reply(400);
    if(action==='create')room.meetAt=site==='DG-28'&&stop!=='path'?stop:null;
    if(action==='join'&&h['x-campus-meet-at']!==undefined&&h['x-campus-meet-at']!==room.meetAt)return reply(422);
    const member=room.people.get(person)||{ref:randomUUID(),direct:h['x-campus-meeting']==='direct-v1'};
    Object.assign(member,{x,z,stop,until:Date.now()+lifetime});
    room.people.set(person,member);
    rooms.set(id,room);expire(id,room);
    const partner=[...room.people].find(([key])=>key!==person)?.[1];
    return reply(200,{invite:id,...(room.meetAt?{meetAt:room.meetAt}:{}),...(member.direct?{partnerRef:partner?.direct?partner.ref:null,events:room.messages}:{}),partner:partner?{x:partner.x,z:partner.z,stop:partner.stop}:null});
  };
}
