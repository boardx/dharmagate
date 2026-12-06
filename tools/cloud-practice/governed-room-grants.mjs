// Trusted loopback fixture only. The room checks a scoped decision, never age or guardian identity.
import {readFileSync,statSync} from 'node:fs';
import {fixedPracticeRoom} from '../../apps/web/src/earth/fixed-practice-room.mjs';

export function governedRoomGrants(file,{now=Date.now}={}){
  let entries=new Map(),last=-Infinity;
  return subject=>{
    const at=now();
    if(at<last||at-last>=1000){
      last=at;
      const next=new Map();
      try{
        const info=file&&statSync(file);
        if(!info||!info.isFile()||info.size>65536)throw Error();
        const data=JSON.parse(readFileSync(file,'utf8'));
        if(!data||Object.keys(data).sort().join(',')!=='grants,purpose,room'||data.room!==fixedPracticeRoom||data.purpose!=='development-reviewed-participation'||
           !Array.isArray(data.grants)||data.grants.length>256)throw Error();
        for(const row of data.grants){
          if(!row||Object.keys(row).sort().join(',')!=='expiresAt,mayHost,subject'||typeof row.subject!=='string'||!row.subject||row.subject.length>160||next.has(row.subject)||
             !Number.isSafeInteger(row.expiresAt)||typeof row.mayHost!=='boolean')throw Error();
          next.set(row.subject,{expiresAt:row.expiresAt,mayHost:row.mayHost});
        }
        entries=next;
      }catch{entries=new Map();}
    }
    const grant=entries.get(subject);
    return grant&&grant.expiresAt>at?grant:null;
  };
}
