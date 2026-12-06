import {monitorSitting} from './practice-sitting-monitor.mjs';
// Only loaded on participating practice pages after the account explicitly opts in.
function monitor() {
  const config=document.querySelector('script[data-practice-online]');
  if(!config)return;
  let run=null,lastInput=0,timer,denied=false;
  const visible=()=>!document.hidden&&document.hasFocus();
  function pulse(r,ms,finish=false){
    // Order the initial handshake and subsequent measurements even on a slow connection.
    r.pending=r.pending.then(async()=>{
      if(denied||r.failed)return;
      const response=await fetch('/practice/account-activity',{
        method:'POST',credentials:'same-origin',mode:'same-origin',referrerPolicy:'origin',keepalive:true,
        body:new URLSearchParams({grant:config.dataset.practiceOnline,id:r.id,ms:String(ms),finish:finish?'1':'0'})
      });
      if(!response.ok){r.failed=true;if([401,403].includes(response.status))denied=true;}
    }).catch(()=>{r.failed=true;});
  }
  function begin(now){
    run={id:crypto.randomUUID(),start:now,pending:Promise.resolve(),failed:false};
    pulse(run,0);timer=setTimeout(measure,5000);
  }
  function measure(stop=false){
    clearTimeout(timer);
    if(!run)return;
    const now=performance.now(),end=Math.min(now,lastInput+30000);
    const final=stop||!visible()||now>=lastInput+30000||run.failed||denied;
    const rollover=!final&&end-run.start>=300000;
    pulse(run,Math.max(0,Math.floor(end-run.start)),final||rollover);
    if(final)run=null;
    else if(rollover)begin(now);
    else timer=setTimeout(measure,5000);
  }
  function active(event){
    if(!event.isTrusted||!visible()||denied)return;
    const now=performance.now();
    if(run&&(run.failed||now>lastInput+30000))measure(true);
    lastInput=now;
    if(!run)begin(now);
  }
  for(const event of ['pointerdown','keydown','wheel'])document.addEventListener(event,active,{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)measure(true);});
  window.addEventListener('blur',()=>measure(true));window.addEventListener('pagehide',()=>measure(true));
}
export const activityPath='/practice/account-activity';
export const sittingPath='/practice/account-sitting';
export function createPracticeOnline({db,identity,tenantId,sessionToken,origin,formTokens},mode='online'){
  if(!['online','sitting'].includes(mode))throw new Error('Unknown practice metric');
  const sitting=mode==='sitting';
  const path=sitting?sittingPath:activityPath;
  const marker=sitting?'data-practice-sitting':'data-practice-online';
  const script=sitting?monitorSitting:monitor;
  const maxElapsed=sitting?180*60000:330000;
  db.exec(`CREATE TABLE IF NOT EXISTS dev_${mode}_consent(tenant TEXT,owner TEXT,epoch TEXT NOT NULL,PRIMARY KEY(tenant,owner));
    CREATE TABLE IF NOT EXISTS dev_${mode}_span(tenant TEXT,owner TEXT,id TEXT,start INTEGER NOT NULL,elapsed INTEGER NOT NULL,closed INTEGER NOT NULL,PRIMARY KEY(tenant,owner,id))`);
  const consent=db.prepare(`SELECT epoch FROM dev_${mode}_consent WHERE tenant=? AND owner=?`);
  const grant=(request,owner,epoch)=>({user:{id:owner},sessionId:'practice-'+mode+'/'+sessionToken(request)+'/'+epoch});
  const headers={'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'};
  function remove(keys){
    db.prepare(`DELETE FROM dev_${mode}_consent WHERE tenant=? AND owner=?`).run(...keys);
    db.prepare(`DELETE FROM dev_${mode}_span WHERE tenant=? AND owner=?`).run(...keys);
  }
  return {
    enabled:keys=>!!consent.get(...keys),remove,
    enable:keys=>db.prepare(`INSERT INTO dev_${mode}_consent VALUES(?,?,?)`).run(...keys,crypto.randomUUID()),
    intervals:keys=>db.prepare(`SELECT start,start+elapsed AS finish FROM dev_${mode}_span WHERE tenant=? AND owner=? AND elapsed>0 ORDER BY start`).all(...keys),
    completed:keys=>db.prepare(`SELECT id,start,elapsed FROM dev_${mode}_span WHERE tenant=? AND owner=? AND closed=1 AND elapsed>0 ORDER BY start DESC`).all(...keys),
    // Keep only the closed id until consent is cleared: delayed start/final pulses cannot recreate the interval.
    forgetCompleted:(keys,id)=>db.prepare(`UPDATE dev_${mode}_span SET start=0,elapsed=0 WHERE tenant=? AND owner=? AND id=? AND closed=1 AND elapsed>0`).run(...keys,id).changes===1,
    async decorate(request,response){
      if(!response.ok||request.method!=='GET')return response;
      const actor=await identity.resolve(request,tenantId);
      if(!actor.authenticated)return response;
      const c=consent.get(tenantId,actor.subjectId);if(!c)return response;
      const token=await formTokens.issue(grant(request,actor.subjectId,c.epoch));
      const html=(await response.text()).replace('</head>','<script type="module" '+marker+'="'+token+'" src="'+path+'.js"></script></head>');
      const h=new Headers(response.headers);
      h.set('cache-control','private, no-store');h.set('vary','Cookie');
      // In the local chant-only preview the newly consented activity call is its only same-origin request.
      h.set('content-security-policy',h.get('content-security-policy').replace("connect-src 'none'","connect-src 'self'"));
      return new Response(html,{status:response.status,headers:h});
    },
    async fetch(request){
      const response=status=>new Response(null,{status,headers});
      if(new URL(request.url).pathname===path+'.js'){
        if(!['GET','HEAD'].includes(request.method))return response(405);
        return new Response(request.method==='HEAD'?null:'('+script.toString()+')();',{headers:{...headers,'content-type':'text/javascript; charset=utf-8'}});
      }
      if(request.method!=='POST')return response(405);
      if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return response(403);
      if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return response(415);
      const actor=await identity.resolve(request,tenantId);if(!actor.authenticated)return response(401);
      const keys=[tenantId,actor.subjectId],before=consent.get(...keys);
      if(!before)return response(403);
      let bytes=0;const chunks=[];
      for await(const part of request.body??[]){bytes+=part.length;if(bytes>2048)return response(413);chunks.push(part);}
      const f=new URLSearchParams(Buffer.concat(chunks).toString());
      if(f.size!==4||['grant','id','ms','finish'].some(k=>f.getAll(k).length!==1))return response(400);
      const id=f.get('id'),ms=Number(f.get('ms')),finished=f.get('finish');
      if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||!/^\d{1,8}$/.test(f.get('ms'))||ms>maxElapsed||!['0','1'].includes(finished))return response(422);
      if(!await formTokens.verify(f.get('grant'),grant(request,actor.subjectId,before.epoch)))return response(403);
      const fresh=await identity.resolve(request,tenantId);
      if(!fresh.authenticated||fresh.subjectId!==actor.subjectId)return response(403);
      db.exec('BEGIN IMMEDIATE');
      try{
        if(consent.get(...keys)?.epoch!==before.epoch){db.exec('ROLLBACK');return response(403);}
        const now=Date.now(),row=db.prepare(`SELECT * FROM dev_${mode}_span WHERE tenant=? AND owner=? AND id=?`).get(...keys,id);
        if(!row){
          if(ms>(sitting?500:0)||finished==='1'){db.exec('ROLLBACK');return response(409);}
          db.prepare(`INSERT INTO dev_${mode}_span VALUES(?,?,?,?,?,0)`).run(...keys,id,now-ms,ms);
        }else if(!row.closed&&ms>=row.elapsed){
          // Receipt jitter can put the timer's confirmed end just before this server's start.
          // Shift the inferred start by at most half a second, keeping the end at or before now.
          const start=sitting&&finished==='1'?Math.max(row.start-500,Math.min(row.start,now-ms)):row.start;
          const elapsed=Math.min(ms,Math.max(0,now-start));
          if(!sitting&&(now-row.start-row.elapsed>35000||elapsed-row.elapsed>30000)){db.exec('ROLLBACK');return response(409);}
          db.prepare(`UPDATE dev_${mode}_span SET start=?,elapsed=?,closed=? WHERE tenant=? AND owner=? AND id=?`).run(start,Math.max(elapsed,row.elapsed),Number(finished),...keys,id);
        }
        db.exec('COMMIT');return response(204);
      }catch(e){db.exec('ROLLBACK');throw e;}
    }
  };
}
