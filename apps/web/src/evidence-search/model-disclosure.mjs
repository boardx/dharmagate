export const noticeVersion='question-excerpts-v1';
export function externalRecipient(provider){
  if(provider?.processingLocation!=='external'||typeof provider.recipient!=='string'||
    !provider.recipient.trim()||provider.recipient.length>100||/[\u0000-\u001f\u007f]/u.test(provider.recipient)||
    typeof provider.version!=='string'||!provider.version.trim()||provider.version.length>120||/[\u0000-\u001f\u007f]/u.test(provider.version))return null;
  return {recipient:provider.recipient,version:provider.version,notice:noticeVersion};
}
const escape=value=>String(value).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export function modelDisclosureForm(info,usageEnabled=false,localAnswer=false,quoteOnly=false){
  const usageForm=(usageEnabled?'<details><summary>查询本人任务用量</summary><form id="answer-usage" method="post" action="/resources/search"><label>任务编号<input name="task" maxlength="100" required></label><button>读取用量</button></form><p id="usage-result" role="status"></p></details>':'');
  if(!info&&(localAnswer||quoteOnly))return '<section><h2>用获准片段辅助回答</h2><form id="external-answer" method="post" action="/resources/search" data-task-base="'+crypto.randomUUID()+'" data-local="true">'+
    '<label>本次提问<input name="question" minlength="2" maxlength="160" required autocomplete="off"></label><p>'+(quoteOnly?'可用引号标出待核的原句。只显示当前获准引用的片段，此模式不调用模型。':'仅使用本机模型和获准用于回答的片段。')+'</p><button>查证回答</button></form><p id="answer-status" role="status" aria-live="polite"></p><section id="answer-claims"></section></section>'+usageForm;
  if(!info)return usageForm;
  return '<section><h2>用获准片段辅助回答</h2><form id="external-answer" method="post" action="/resources/search" data-task-base="'+crypto.randomUUID()+'" data-recipient="'+escape(info.recipient)+'" data-version="'+escape(info.version)+'" data-notice="'+escape(info.notice)+'">'+
    '<label>本次提问<input name="question" minlength="2" maxlength="160" required autocomplete="off"></label><p>接收方为 '+escape(info.recipient)+'，模型版本 '+escape(info.version)+'。发送本次问题及最多 5 段获准用于回答的原文，每段最多 360 个字符。书房笔记、账号标识、引用网址和访问凭证不在发送范围内。</p>'+
    '<label><input type="checkbox" name="consent" required style="width:auto">同意本次向该接收方发送上述内容</label><button>发送本次提问</button></form><p id="answer-status" role="status" aria-live="polite"></p><section id="answer-claims"></section></section>'+usageForm;
}
export function mountModelDisclosure(){
  const form=document.getElementById('external-answer');
  const meter=document.getElementById('answer-usage'),receipt=document.getElementById('usage-result');
  if(meter)meter.addEventListener('submit',async event=>{
    event.preventDefault();const id=meter.elements.task.value.trim();receipt.textContent='正在读取用量…';
    try{const response=await fetch('/api/evidence-search/usage',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-dg-evidence-request':'1'},
      body:JSON.stringify({taskId:id})});
      const data=await response.json();if(!response.ok||!data.usage)throw Error();
      const u=data.usage,last=u.attempts.at(-1),alert=u.alerts.at(-1);receipt.textContent='模型调用 '+u.providerCalls+' 次；应用侧已知输入 '+u.knownInputBytes+' B，已知输出 '+u.knownOutputBytes+' B。'+(alert?'第 '+alert.attempt+' 次调用异常（'+alert.code+'）。':'')+(last.providerInFlight?'供应商调用仍在途。':'')+'供应商账单和邮件回执未接入。';
    }catch{receipt.textContent='当前账户没有可读取的该任务用量，或用量服务暂时不可用。';}
  });
  if(!form)return;
  // A unique base from the no-store page keeps task retries stable even without browser Web Crypto.
  let generation=0,controller,sequence=0,timer,exhausted=false;
  const base=form.dataset.taskBase;
  if(!/^[a-f0-9-]{36}$/.test(base||'')){form.querySelector('button').disabled=true;document.getElementById('answer-status').textContent='请重新打开页面以取得任务编号。';return;}
  const nextTask=()=>base+'-'+(++sequence);
  let taskId=nextTask();
  const question=form.elements.question,consent=form.elements.consent,status=document.getElementById('answer-status'),output=document.getElementById('answer-claims');
  function clear(){clearTimeout(timer);timer=null;exhausted=false;taskId=nextTask();generation++;controller?.abort();if(consent)consent.checked=false;status.textContent='';output.replaceChildren();form.querySelector('button').disabled=false;}
  question.addEventListener('input',clear);
  window.addEventListener('pagehide',clear);
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(exhausted||timer||(!consent?.checked&&form.dataset.local!=='true')||!form.reportValidity())return;
    const ticket=++generation,button=form.querySelector('button'),text=question.value;
    button.disabled=true;if(consent)consent.checked=false;if(meter)meter.elements.task.value=taskId;controller=new AbortController();output.replaceChildren();status.textContent='正在核对引用及传输授权…';
    try{
      const response=await fetch('/api/evidence-search/answer',{method:'POST',cache:'no-store',signal:controller.signal,
        headers:{'content-type':'application/json','x-dg-evidence-request':'1'},body:JSON.stringify({question:text,taskId,...(consent?{consent:{
          recipient:form.dataset.recipient,version:form.dataset.version,notice:form.dataset.notice,question:text,mode:'keyword',filters:{}}}:{})})});
      const data=await response.json();
      if(ticket!==generation)return;
      if(!response.ok||!data.ok){
        const messages={MODEL_CITATION_INVALID:'引文未通过原句或来源核对，本次不提供回答。',MODEL_RESPONSE_INVALID:'回答包含无法核对的内容，本次不予展示。',BUDGET_DENIED:'本期新任务预算已用尽。',RETRY_LIMIT:'此任务已到重试上限。',TASK_IN_FLIGHT:'此任务的调用尚未结束。',CONCURRENT_LIMIT:'当前任务并发已满。',PROVIDER_TIMEOUT:'本次模型调用超时。',MODEL_UNAVAILABLE:'本次模型调用失败。',TASK_BACKOFF:'当前任务正在退避。',TASK_ALREADY_COMPLETED:'此任务已有处理回执。'};
        const wait=Number(data.retryAfter);
        exhausted=data.retryExhausted===true||data.error==='RETRY_LIMIT';
        status.textContent=(messages[data.error]||'本次未取得已核验的回答。')+(data.retryExhausted?' 此任务已到重试上限。':data.retryable&&wait>0?' 请在 '+wait+' 秒后重新确认并重试。':'')+' 任务编号 '+taskId;
        if(data.retryable&&wait>0&&wait<=86400){timer=setTimeout(()=>{timer=null;button.disabled=false;},wait*1000);}
        return;
      }
      if(meter&&data.taskId)meter.elements.task.value=data.taskId;
      status.textContent=data.notice||data.message||'已返回回答。';
      const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;output.append(node);return node;};
      for(const claim of data.claims||[]){
        add('h3','来源引文');
        for(const e of claim.evidence||[]){
          if(e.materialType==='machine-translation')add('p','机器译文引文 · 请另行核对原版措辞');
          if(e.materialType==='ai-guide')add('p','AI 导读引文 · 辅助说明');
          add('blockquote',e.quote);
          add('p',e.sourceContext?'来源语境：'+e.sourceContext.tradition+' · '+e.sourceContext.provenance:'此版本的传统归属尚待核实。');
          const source=add('p',e.citation.version+' · '+e.citation.locator+' · ');
          const link=document.createElement('a');link.href=e.citationLocation||e.citation.readURL;link.textContent='回到引用片段';source.append(link);
        }
        add('h3','证据范围内的解释');add('p',claim.text);
      }
      if(data.scopeNote)add('p',data.scopeNote);
      if(data.suggestion){add('h3','阅读建议');add('p',data.suggestion);}
      if(data.policyVersion&&data.taskId)add('p','系统处理编号 '+data.taskId+' · 策略 '+data.policyVersion+'。本回答未附独立人工审核回执。');
      if(data.receiptStatus==='unavailable')add('p','本次系统回执暂时无法保存。');
      if(data.indexVersion)add('p','模型：'+(data.modelVersion||'未调用')+' · 索引：'+data.indexVersion);
    }catch{if(ticket===generation)status.textContent='未能取得已核验的回答。请重新核对授权后再试。';}
    finally{if(ticket===generation&&!timer&&!exhausted)button.disabled=false;}
  });
}
