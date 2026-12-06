import {walkSeatPoints} from '../../apps/web/src/earth/walk-seat-points.mjs';

// Ephemeral single-process development room. Only occupancy leaves the room.
export function walkSeatService(now=Date.now){
  const rooms=new Map();
  return function handle(req,res,site){
    const reply=(status,body)=>{
      res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});
      res.end(JSON.stringify(body));
    };
    if(!Object.hasOwn(walkSeatPoints,site))return reply(404,{});
    const room=rooms.get(site)||new Map();rooms.set(site,room);
    for(const [id,lease] of room)if(lease.until<=now())room.delete(id);
    const view=()=>({occupied:[...room.keys()]});
    if(req.method==='GET')return reply(200,view());
    if(req.method!=='POST')return reply(405,{});
    const localOrigins=['127.0.0.1','localhost','[::1]'].map(host=>'http://'+host+':'+req.socket.localPort);
    if(!localOrigins.includes(req.headers.origin))return reply(403,{});
    const h=req.headers,owner=h['x-walk-owner'],id=h['x-walk-seat'],action=h['x-walk-action'];
    const point=walkSeatPoints[site].find(p=>p.id===id);
    if(!point||typeof owner!=='string'||!/^[0-9a-f-]{36}$/.test(owner))return reply(400,{});
    const held=room.get(id);
    if(action==='stand'){
      if(held?.owner===owner)room.delete(id);
    }else if(action==='sit'||action==='renew'){
      if(action==='renew'&&held?.owner!==owner)return reply(409,view());
      if(action==='sit'){
        const x=Number(h['x-walk-x']),z=Number(h['x-walk-z']);
        if(!Number.isFinite(x)||!Number.isFinite(z)||Math.hypot(x,z-point.z)>.85)return reply(422,view());
      }
      if((held&&held.owner!==owner)||[...room].some(([other,lease])=>other!==id&&lease.owner===owner))return reply(409,view());
      room.set(id,{owner,until:now()+18000});
    }else return reply(400,{});
    return reply(200,view());
  };
}
