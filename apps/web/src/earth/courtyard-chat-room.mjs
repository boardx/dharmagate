// Per-room temporary text. Each delivery retains its admitted audience, never a public backlog.
export function createCourtyardChat({sessions,host,now,room,onBlock,onBlocksExpired=()=>{},reportStore=null}){
  const rows=new Map(),reports=new Map((reportStore?.load(now())??[]).map(row=>[row.id,row])),limits=new Map(),blocks=new Map(),mutes=new Map(),removals=new Map();
  for(const {author,action,until} of reportStore?.loadRestrictions?.(now())??[]){
    (action==='mute'?mutes:removals).set(author,{until});
  }
  const ttl=600000,interval=3000;
  let cleanup;
  function sweep(){
    const before=blocks.size;
    for(const table of [rows,reports,limits,blocks,mutes,removals]){
      for(const [id,row] of table)if(row.until<=now())table.delete(id);
    }
    if(blocks.size!==before)onBlocksExpired();
  }
  function schedule(){
    clearTimeout(cleanup);sweep();
    const times=[rows,reports,limits,blocks,mutes,removals].flatMap(table=>[...table.values()].map(row=>row.until));
    if(times.length){cleanup=setTimeout(()=>{schedule();refresh()},Math.max(1,Math.min(...times)-now()));cleanup.unref?.()}
  }
  const blockKey=(viewer,author)=>JSON.stringify([viewer,author]);
  function blocked(a,b){
    return (blocks.get(blockKey(a,b))?.until??0)>now()||(blocks.get(blockKey(b,a))?.until??0)>now();
  }
  function block(a,b){
    blocks.set(blockKey(a,b),{until:now()+ttl});
    onBlock?.(a,b);schedule();refresh();
  }
  function refresh(){
    sweep();
    for(const member of sessions.values()){
      if(!member.chatZone&&host()!==member.id)continue;
      const messages=[...rows.values()].filter(row=>member.chatZone===row.zone&&row.audience.has(member.id)&&!blocked(member.id,row.author))
        .map(({id,author,name,text})=>({id,author,name,text}));
      const queue=host()===member.id?[...reports.values()].filter(row=>row.author!==member.id).map(({id,name,text,zone})=>({id,name,text,zone})):[];
      member.send({type:'zone_view',room,...(onBlock?{interactionBlock:'ten-minute-v1'}:{}),zone:member.chatZone??null,self:member.id,messages,reports:queue,muted:mutes.has(member.id),quietSelf:member.socialQuiet===true,isHost:host()===member.id});
    }
  }
  function command(member,data,error){
    sweep();
    if(data.type==='zone_select'){
      if(![null,'tea','court'].includes(data.zone))return error('zone_invalid');
      member.chatZone=data.zone;
      if(!data.zone)member.send({type:'zone_clear',room});
    }else if(data.type==='zone_write'){
      if(!member.chatZone||member.chatZone!==data.zone)return error('zone_changed');
      if(mutes.has(member.id))return error('zone_muted');
      if(limits.has(member.id))return error('zone_rate');
      if(typeof data.text!=='string'||!data.text.trim()||[...data.text].length>240||/[\u0000-\u001f\u007f]/u.test(data.text))return error('zone_text');
      const audience=new Set([...sessions.values()].filter(p=>p.chatZone===member.chatZone&&!blocked(p.id,member.id)).map(p=>p.id));
      const row={id:crypto.randomUUID(),zone:member.chatZone,author:member.id,name:member.name,text:data.text.trim(),audience,reportedBy:new Set(),until:now()+ttl};
      if(rows.size>=100)rows.delete(rows.keys().next().value);
      rows.set(row.id,row);member.send({type:'zone_sent',room,zone:row.zone,text:row.text});limits.set(member.id,{until:now()+interval});
    }else if(data.type==='zone_block'||data.type==='zone_report'){
      const row=rows.get(data.message);
      if(!row||row.zone!==member.chatZone||!row.audience.has(member.id)||row.author===member.id)return error('zone_unavailable');
      if(data.type==='zone_block'){
        block(member.id,row.author);return true;
      }else{
        if(!row.reportedBy.has(member.id)){
          if(!reports.has(row.id)){
            if(reports.size>=100)return error('zone_queue_full');
            const report={id:row.id,author:row.author,name:row.name,text:row.text,zone:row.zone,until:now()+ttl};
            try{reportStore?.save(report)}catch{return error('zone_report_store')}
            reports.set(row.id,report);
          }
          // Remember a successful submission only for the lifetime of the original message.
          row.reportedBy.add(member.id);
        }
        member.send({type:'zone_reported',room,zone:row.zone});
      }
    }else if(data.type==='zone_resolve'){
      if(member.id!==host())return error('host_required');
      const item=reports.get(data.report);
      if(!item||!['dismiss','mute','remove'].includes(data.action))return error('zone_unavailable');
      if(item.author===member.id)return error('zone_unavailable');
      const restriction=data.action==='dismiss'?null:{action:data.action,until:now()+ttl};
      try{reportStore?.remove(item.id,restriction)}catch{return error('zone_report_store')}
      reports.delete(item.id);
      if(data.action!=='dismiss'){
        rows.delete(item.id);
        (data.action==='mute'?mutes:removals).set(item.author,{until:restriction.until});
        if(data.action==='remove'){
          const target=sessions.get(item.author);
          if(target){target.send({type:'zone_removed',room});target.disconnect()}
        }
      }
    }else return error('unsupported');
    schedule();refresh();return true;
  }
  if(reports.size||mutes.size||removals.size)schedule();
  return {command,refresh,block,blocked,removed(id){sweep();return removals.has(id)}};
}
