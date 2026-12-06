import {fail} from './model.mjs';
export const intakePath='/admin/workbench/intake';
const states={pending:'待处理',backoff:'等待重试',blocked:'已阻断',verified:'已校验'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unitPattern=/^[A-Z]{1,3}\d{2,3}n[A-Za-z0-9_.-]{1,40}$/;
function usageText(label,measure){
  const fields=['processingUnits','knownReturnedBodyBytes','attemptsWithoutBodyMeasurement','hashedBytes','attemptsWithoutTiming'];
  if(!measure || !fields.every(key=>Number.isSafeInteger(measure[key])&&measure[key]>=0) ||
    !(measure.knownProcessingMicros===null || Number.isSafeInteger(measure.knownProcessingMicros)&&measure.knownProcessingMicros>=0))fail(503,'INVALID_INTAKE_SNAPSHOT');
  const duration=measure.knownProcessingMicros===null?'尚无耗时记录':'已测处理耗时 '+measure.knownProcessingMicros+' 微秒';
  return '<p>'+label+'：'+measure.processingUnits+' 次处理；已知返回 '+measure.knownReturnedBodyBytes+' B；返回字节未知 '+measure.attemptsWithoutBodyMeasurement+
    ' 次；校验输入 '+measure.hashedBytes+' B；'+duration+'；无耗时记录 '+measure.attemptsWithoutTiming+' 次</p>';
}
export async function intakeView(request,{binding,principal,sameActor,origin,headers,digest,env,ctx}){
  const url=new URL(request.url),write=request.method==='POST';
  if(!binding?.fetch)fail(503,'INTAKE_NOT_CONFIGURED');
  if(url.origin!==origin)fail(400,'INVALID_INTAKE_REQUEST');
  const query=url.searchParams;
  let command={action:'list'};
  if(url.search){
    const unit=query.get('unit'),revision=Number(query.get('revision'));
    if(write||query.size!==2||!unitPattern.test(unit||'')||!Number.isSafeInteger(revision)||revision<1||
      String(revision)!==query.get('revision'))fail(400,'INVALID_INTAKE_REQUEST');
    command={action:'readback',unit,revision};
  }
  if(!write&&!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
  if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||
    !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||'')))fail(403,'CSRF_REJECTED');
  const action=write?'intake.manage':'intake.read';
  const who=await principal(request,action,undefined,env,ctx);
  if(who.scope!=='all')fail(403,'ACTION_DENIED');
  // Session token and browser cookies never cross the service binding.
  const session=await digest([origin,'intake',who.subject,who.sessionRevision]);
  if(write){
    const reader=request.body?.getReader();if(!reader)fail(400,'INVALID_INTAKE_REQUEST');
    let size=0,text='';const dec=new TextDecoder();
    try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;
      if(size>768){await reader.cancel();fail(413,'INVALID_INTAKE_REQUEST');}text+=dec.decode(value,{stream:true});}
    }finally{reader.releaseLock();}
    const fields=new URLSearchParams(text+dec.decode()),revision=Number(fields.get('revision')),unit=fields.get('unit'),op=fields.get('action');
    if(fields.size!==4||fields.get('session')!==session||!unitPattern.test(unit||'')||!Number.isSafeInteger(revision)||revision<1||
      !['replay','withdraw'].includes(op))fail(400,'INVALID_INTAKE_REQUEST');
    command={action:op,revision,unit};
  }
  const result=await binding.fetch(new Request('https://intake.internal/operations',{method:'POST',signal:request.signal,headers:{'content-type':'application/json'},
    body:JSON.stringify({subject:who.subject,session,...command})}));
  if(!result.ok)fail([403,404,409].includes(result.status)?result.status:503,'INTAKE_REQUEST_REJECTED');
  const payload=write?null:await result.json();
  if(!sameActor(who,await principal(request,action,undefined,env,ctx)))fail(403,'AUTH_CHANGED');
  if(write)return new Response(null,{status:303,headers:{...headers,location:intakePath}});
  if(command.action==='readback'){
    const labels={acknowledged:'原件与写入回执一致',verified_bytes:'原件与采集指纹一致，本修订无写入回执',mismatch:'原件或写入回执与采集指纹不一致'};
    if(payload?.unit!==command.unit||payload.revision!==command.revision||!Object.hasOwn(labels,payload.state))
      fail(503,'INVALID_INTAKE_READBACK');
    let detail='';
    if(payload.state!=='mismatch'){
      if(!/^[a-f0-9]{64}$/.test(payload.sha256)||!Number.isSafeInteger(payload.bytes)||payload.bytes<1||payload.bytes>32000000)
        fail(503,'INVALID_INTAKE_READBACK');
      detail='<p>'+payload.bytes+' 字节 · SHA-256 <code>'+payload.sha256+'</code></p>';
    }
    const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>原件核对</title><main><a href="'+intakePath+'">返回采集队列</a><h1>'+esc(command.unit)+' · 修订 '+command.revision+'</h1><p>'+labels[payload.state]+'</p>'+detail+'</main></html>';
    return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
  }
  const {records,missingCount=0,invalidCount=0}=payload;
  if(!Array.isArray(records)||records.length>500||![missingCount,invalidCount].every(n=>Number.isSafeInteger(n)&&n>=0)||records.length+missingCount+invalidCount>500)fail(503,'INVALID_INTAKE_SNAPSHOT');
  const cards=records.map(r=>{
    if(!unitPattern.test(r.unit)||!Object.hasOwn(states,r.state)||!Number.isSafeInteger(r.revision)||r.revision<1)fail(503,'INVALID_INTAKE_SNAPSHOT');
    if(r.attempts!==undefined&&(!Number.isSafeInteger(r.attempts)||r.attempts<0))fail(503,'INVALID_INTAKE_SNAPSHOT');
    const attempts=r.attempts===undefined?'':' · 已尝试 '+r.attempts+' 次';
    let retry='';
    if(r.state==='backoff'&&r.retryAt!=null){
      if(!Number.isSafeInteger(r.retryAt)||r.retryAt<0||r.retryAt>8640000000000||typeof r.retryDue!=='boolean')fail(503,'INVALID_INTAKE_SNAPSHOT');
      const at=new Date(r.retryAt*1000).toISOString();
      retry='<p>'+ (r.retryDue?'已到重试时间':'最早重试时间')+'：<time datetime="'+at+'">'+at+'</time></p>';
    }
    let usage='';
    if(r.storedBodyBytes!==undefined){
      if(!Number.isSafeInteger(r.storedBodyBytes)||r.storedBodyBytes<0)fail(503,'INVALID_INTAKE_SNAPSHOT');
      usage='<p>当前保留 '+r.storedBodyBytes+' B</p>';
    }
    if(r.usage)usage+=usageText('本修订',r.usage.revision)+usageText('任务累计',r.usage.allMeteredRevisions);
    else usage+='<p>暂无任务用量记录。</p>';
    const controls=r.canManage===true?`<form method="post"><input type="hidden" name="session" value="${session}"><input type="hidden" name="unit" value="${esc(r.unit)}"><input type="hidden" name="revision" value="${r.revision}">${r.canReplay?'<button name="action" value="replay">重放</button> ':''}${r.canWithdraw?'<button name="action" value="withdraw">撤回本地副本</button>':''}</form>`:'';
    const receipt=r.state==='verified'&&r.readbackAvailable===true?
      '<a href="'+intakePath+'?unit='+r.unit+'&amp;revision='+r.revision+'">核对原件与写入回执</a>':'';
    return `<article><h2>${esc(r.unit)}</h2><p>${states[r.state]} · 修订 ${r.revision}${attempts}</p>${retry}<p>${esc(r.reason||'')}</p>${usage}${receipt}${controls}</article>`;
  });
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>采集队列</title><main><a href="/admin/workbench">返回运营工作台</a><h1>采集队列</h1>'+(missingCount||invalidCount?'<p role="status">已授权任务中，未找到 '+missingCount+' 项，记录不完整 '+invalidCount+' 项。</p>':'')+(cards.join('')||(missingCount||invalidCount?'':'<p>当前没有获准查看的采集任务。</p>'))+'</main></html>';
  return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'content-type':'text/html;charset=utf-8'}});
}
