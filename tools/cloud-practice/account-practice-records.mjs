import {randomUUID} from 'node:crypto';

export const recordsPath='/practice/account-records';
const day=86400000;
const headers={'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','vary':'Cookie',
  'referrer-policy':'same-origin','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const stamp=time=>new Date(time).toISOString().slice(0,19);
function utc(value){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value))return NaN;
  const full=value.length===16?value+':00':value,time=Date.parse(full+'Z');
  return Number.isFinite(time)&&stamp(time)===full?time:NaN;
}
export function totals(rows,from,to){
  let end=from,milliseconds=0,voices=0;
  for(const row of rows){
    if(row.kind==='chant'){
      if(row.start>=from&&row.start<to)voices+=row.amount;
      continue;
    }
    const a=Math.max(from,row.start,end),b=Math.min(row.finish,to);
    if(b>a){milliseconds+=b-a;end=b;}
  }
  return {seconds:Math.floor(milliseconds/1000),voices};
}
export function createAccountPracticeRecords({db,origin,identity,tenantId,sessionToken,formTokens,online,sitting}){
  db.exec(`CREATE TABLE IF NOT EXISTS dev_metrics_consent(tenant TEXT,owner TEXT,enabled INTEGER NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(tenant,owner));
  CREATE TABLE IF NOT EXISTS dev_metrics_event(tenant TEXT,owner TEXT,id TEXT,kind TEXT NOT NULL,start INTEGER NOT NULL,finish INTEGER NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(tenant,owner,id));`);
  const consent=db.prepare('SELECT enabled,revision FROM dev_metrics_consent WHERE tenant=? AND owner=?');
  const events=db.prepare('SELECT id,kind,start,finish,amount FROM dev_metrics_event WHERE tenant=? AND owner=? ORDER BY start,id');
  const get=(keys)=>consent.get(...keys)??{enabled:0,revision:0};
  return async request=>{
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>账户修行记录</title><main><h1>账户修行记录</h1>'+body+'<p><a href="'+recordsPath+'">重新读取账户记录</a> · <a href="/practice/chant/account-goal">个人念佛目标</a></p></main></html>',{status,headers});
    const actor=await identity.resolve(request,tenantId);
    if(!actor.authenticated)return reply(401,'<a href="/zh/login">请先登录</a>');
    const keys=[tenantId,actor.subjectId],session={user:{id:actor.subjectId},sessionId:'practice-records/'+sessionToken(request)};
    if(['GET','HEAD'].includes(request.method)){
      const token=await formTokens.issue(session),c=get(keys),now=Date.now();
      const form=(action,body,label)=>'<form method="post"'+(['chant','sit'].includes(action)?' id="'+action+'"':'')+'><input type="hidden" name="token" value="'+token+'"><input type="hidden" name="revision" value="'+c.revision+'"><input type="hidden" name="action" value="'+action+'">'+body+' <button>'+label+'</button></form>';
      if(!c.enabled)return reply(200,'<p>账户统计默认关闭。开启后仅保存你明确确认的念佛声数和未暂停静坐区间。本机历史不会自动上传。</p>'+form('on','','开启账户统计'));
      const list=events.all(...keys),today=Math.floor(now/day)*day,week=today-((new Date(today).getUTCDay()+6)%7)*day;
      const timeField=(key,title,value)=>'<label>'+title+'（UTC）<input required name="'+key+'" type="datetime-local" step="1" value="'+(value?stamp(value):'')+'"></label>';
      const inputs=(kind,row={})=>kind==='chant'?'<label>确认声数<input required name="amount" type="number" min="1" max="1000000000" value="'+(row.amount??'')+'"></label>':
        timeField('start','未暂停静坐开始',row.start)+timeField('finish','区间结束',row.finish);
      const activeSpans=online?.intervals(keys)??[];
      const autoSitting=sitting?.intervals(keys)??[];
      const combined=[...list,...autoSitting].sort((a,b)=>a.start-b.start);
      const summary=Object.entries({today,week,all:0}).map(([id,since])=>{
        const t=totals(combined,since,now+1);return '<p data-period="'+id+'">'+({today:'今天',week:'本周（周一起）',all:'累计'})[id]+' · 静坐 '+t.seconds+' 秒 · 念佛 '+t.voices+' 声 · 活跃在线 '+totals(activeSpans,since,now+1).seconds+' 秒'+(sitting?' · 自动静坐 '+totals(autoSitting,since,now+1).seconds+' 秒（已含于静坐）':'')+'</p>';
      }).join('');
      const history=list.map(row=>{
        const id='<input name="id" type="hidden" value="'+row.id+'">';
        return '<article data-kind="'+row.kind+'"><h3>'+ (row.kind==='chant'?'念佛':'静坐')+' · '+stamp(row.start)+' UTC</h3>'+
          form('edit',id+inputs(row.kind,row),'保存更正')+form('delete',id,'删除本条')+'</article>';
      }).join('');
      const automatic=(sitting?.completed(keys)??[]).map(row=>
        '<p>引导静坐 · '+stamp(row.start)+' UTC · '+Math.floor(row.elapsed/1000)+' 秒</p>'+
        form('delete-auto-sit','<input type="hidden" name="id" value="'+row.id+'">','删除此自动静坐时段')
      ).join('');
      return reply(200,'<p>按 UTC 汇总。请分开填写每段未暂停的静坐，重叠时间只计一次。念佛在主动确认时记入。在线统计另行开启。</p>'+summary+
        '<h2>记录本次练习</h2>'+form('chant',inputs('chant'),'确认本次念佛声数')+form('sit',inputs('sit'),'确认本段未暂停静坐')+
        '<h2>已保存记录</h2>'+history+automatic+(online?'<h2>活跃在线</h2><p>仅统计念佛、静坐及其记录页。前台操作后开始，离开、失焦或连续30秒无操作即停止。同账户重叠时段合并。仅保存时间及随机时段编号。</p>'+(online.enabled(keys)?form('online-off','','关闭在线统计并清除在线时段'):form('online-on','','同意统计活跃在线时段')):'')+(sitting?'<h2>引导静坐自动统计</h2><p>开启后请重新打开静坐计时页。准备和暂停不计入，切换标签跟随原计时器，离页后不补记。与手填区间重叠只计一次。</p>'+(sitting.enabled(keys)?form('sitting-off','','关闭自动静坐并清除自动时段'):form('sitting-on','','同意统计引导静坐时段')):'')+form('off','','关闭统计并删除本账户活动记录'));
    }
    if(request.method!=='POST')return reply(405,'请求方式无效。');
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return reply(403,'提交来源不符。');
    if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return reply(415,'需要表单。');
    const chunks=[];let bytes=0;
    for await(const part of request.body??[]){bytes+=part.length;if(bytes>2048)return reply(413,'表单过大。');chunks.push(part);}
    const f=new URLSearchParams(Buffer.concat(chunks).toString()),action=f.get('action');
    if(!await formTokens.verify(f.get('token')??'',session))return reply(403,'登录已变化。');
    const fresh=await identity.resolve(request,tenantId);
    if(!fresh.authenticated||fresh.subjectId!==actor.subjectId)return reply(403,'请重新登录。');
    db.exec('BEGIN IMMEDIATE');
    try{
      const c=get(keys);
      const abort=(status,text)=>{db.exec('ROLLBACK');return reply(status,text);};
      if(f.get('revision')!==String(c.revision))return abort(409,'记录已变化，请重新读取。');
      if(!['on','off','edit','delete','sit','chant',...(online?['online-on','online-off']:[]),...(sitting?['sitting-on','sitting-off','delete-auto-sit']:[])].includes(action))return abort(400,'无效操作。');
      if(action==='on'?c.enabled:!c.enabled)return abort(409,'统计开关已变化。');
      const existing=['edit','delete'].includes(action)?db.prepare('SELECT * FROM dev_metrics_event WHERE tenant=? AND owner=? AND id=?').get(...keys,f.get('id')):null;
      if(['edit','delete'].includes(action)&&!existing)return abort(404,'记录不可用。');
      const kind=existing?.kind??action;
      const fields=['token','action','revision',...(existing||action==='delete-auto-sit'?['id']:[]),...(['edit','chant','sit'].includes(action)?kind==='chant'?['amount']:['start','finish']:[])];
      if(f.size!==fields.length||fields.some(k=>f.getAll(k).length!==1))return abort(400,'表单字段无效。');
      if(action==='delete-auto-sit'&&!sitting.forgetCompleted(keys,f.get('id')))return abort(404,'记录不可用。');
      if(action==='sitting-on'){
        if(sitting.enabled(keys))return abort(409,'自动静坐统计已开启。');
        sitting.enable(keys);
      }
      if(action==='sitting-off'||action==='off')sitting?.remove(keys);
      if(action==='online-on'){
        if(online.enabled(keys))return abort(409,'在线统计已开启。');
        online.enable(keys);
      }
      if(action==='online-off'||action==='off')online?.remove(keys);
      if(action==='off')db.prepare('DELETE FROM dev_metrics_event WHERE tenant=? AND owner=?').run(...keys);
      if(action==='delete')db.prepare('DELETE FROM dev_metrics_event WHERE tenant=? AND owner=? AND id=?').run(...keys,existing.id);
      if(['sit','chant','edit'].includes(action)){
        const start=kind==='chant'?(existing?.start??Date.now()):utc(f.get('start'));
        const finish=kind==='chant'?start:utc(f.get('finish')),amount=kind==='chant'?Number(f.get('amount')):0;
        if(kind==='chant'&&(!/^[1-9]\d{0,9}$/.test(f.get('amount'))||amount>1e9))return abort(422,'请输入有效声数。');
        if(kind==='sit'&&(!Number.isSafeInteger(start)||!Number.isSafeInteger(finish)||start<0||finish<=start||finish>Date.now()||finish-start>day))return abort(422,'请核对未暂停区间，每段最多24小时。');
        db.prepare('INSERT INTO dev_metrics_event VALUES(?,?,?,?,?,?,?) ON CONFLICT(tenant,owner,id) DO UPDATE SET start=excluded.start,finish=excluded.finish,amount=excluded.amount').run(...keys,existing?.id??randomUUID(),kind,start,finish,amount);
      }
      db.prepare('INSERT INTO dev_metrics_consent VALUES(?,?,?,?) ON CONFLICT(tenant,owner) DO UPDATE SET enabled=excluded.enabled,revision=excluded.revision').run(...keys,action==='off'?0:1,c.revision+1);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    return new Response(null,{status:303,headers:{...headers,location:recordsPath}});
  };
}
