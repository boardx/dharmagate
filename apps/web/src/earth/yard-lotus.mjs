// An in-page, non-paid gift. Retrying is allowed only inside the same authenticated
// room instance and within its advertised service's idempotency window.
export function bindYardLotus({confirm,retry,status,send,current,tr}){
  let epoch=null,attempt=null,scope=null,timer,expiry;
  const seen=new Set();
  const valid=id=>typeof id==='string'&&id.length===32&&/^[0-9a-f]+$/.test(id);
  function reset(){
    clearTimeout(timer);clearTimeout(expiry);attempt=null;
    confirm.hidden=true;retry.hidden=true;
  }
  function expired(){
    reset();status.textContent=tr('赠礼确认时间已过。如未收到回执，请先与对方核对。','The gift confirmation window expired. Check with the recipient before sending another.');
  }
  const uncertainMessage=()=>tr('无法确认对方是否已收到。请先与对方核对，本次赠礼不会重发。','Delivery could not be confirmed. Check with the recipient. This gift will not be resent.');
  function refresh(){
    const ctx=current();
    confirm.hidden=true;retry.hidden=true;
    if(!epoch||!attempt)return;
    if(performance.now()-attempt.started>=90000){expired();return;}
    if(attempt.phase==='choose'){
      if(attempt.to!==ctx.target||!ctx.allowed(attempt.to)){reset();status.textContent='';return;}
      confirm.textContent=tr('确认免费赠给 ','Confirm free gift to ')+ctx.name(attempt.to);
      confirm.hidden=false;
    }else if(attempt.phase==='retry'&&ctx.canRetry(attempt.to)){
      retry.textContent=tr('重试给 ','Retry gift to ')+(ctx.name(attempt.to)||attempt.name)+tr(' 的原赠礼','');
      retry.hidden=false;
    }
  }
  function submit(){
    const ctx=current();
    if(!epoch||!attempt)return;
    if(attempt.phase==='choose'? !ctx.allowed(attempt.to):attempt.phase!=='retry'||!ctx.canRetry(attempt.to))return;
    if(performance.now()-attempt.started>=90000){expired();return;}
    attempt.phase='pending';refresh();status.textContent=tr('正在等待赠礼回执。','Waiting for the gift receipt.');
    const id=attempt.id;
    const fail=()=>{if(attempt?.id===id&&attempt.phase==='pending'){
      attempt.phase='retry';status.textContent=tr('赠礼尚未确认，可重试原赠礼。','Gift not yet confirmed. Retry the same gift.');refresh();
    }};
    timer=setTimeout(fail,5000);
    try{if(send({type:'yard_lotus',to:attempt.to,requestId:id,epoch}))return;}catch{}
    clearTimeout(timer);fail();
  }
  confirm.addEventListener('click',submit);retry.addEventListener('click',submit);
  return {
    refresh,
    join(room,self,cap){
      const next=cap?.protocol==='yard-lotus-receipt-v1'&&valid(cap.epoch)?cap.epoch:null;
      const nextScope=JSON.stringify([room,self,next]);
      if(scope!==nextScope){
        const uncertain=Boolean(attempt&&attempt.phase!=='choose');
        reset();seen.clear();
        if(uncertain)status.textContent=tr('原赠礼不能在此连接重试，请先核对回执。','This connection cannot retry the earlier gift. Check its receipt first.');
      }
      scope=nextScope;epoch=next;refresh();
      if(attempt?.phase==='uncertain')status.textContent=uncertainMessage();
    },
    disconnect(temporary){
      epoch=null;clearTimeout(timer);
      if(!temporary){reset();scope=null;seen.clear();}
      else if(attempt?.phase==='choose')reset();
      else if(attempt&&attempt.phase!=='uncertain')attempt.phase='retry';
      confirm.hidden=true;retry.hidden=true;
    },
    choose(){
      if(!epoch)return false;
      const ctx=current();
      if(!ctx.allowed(ctx.target))return true;
      if(attempt&&attempt.phase!=='choose'){
        status.textContent=tr('待核对原赠礼：','An earlier gift still needs confirmation: ')+attempt.name;
        refresh();return true;
      }
      reset();
      attempt={phase:'choose',to:ctx.target,name:ctx.name(ctx.target),id:crypto.randomUUID().replaceAll('-',''),started:performance.now()};
      expiry=setTimeout(expired,90000);
      status.textContent=tr('莲花免费。请确认收礼人。','The lotus is free. Confirm its recipient.');
      refresh();confirm.focus();return true;
    },
    receive(event){
      if(!epoch||event.epoch!==epoch||!valid(event.requestId))return false;
      const ctx=current();
      if(event.room!==ctx.room)return true;
      if(event.type==='yard_lotus'&&event.to===ctx.self&&event.sender!==ctx.self&&ctx.present(event.sender)){
        const key=JSON.stringify([event.sender,event.requestId]);
        if(seen.has(key))return true;
        seen.add(key);if(seen.size>256)seen.delete(seen.values().next().value);
        status.textContent=tr('收到 ','Received a private lotus from ')+ctx.name(event.sender)+tr(' 私下送来的莲花。','.');
      }else if(attempt&&event.requestId===attempt.id&&event.to===attempt.to){
        if(event.type==='yard_lotus'&&event.sender===ctx.self){
          status.textContent=tr('已私下送莲花给 ','Lotus sent privately to ')+attempt.name;reset();
        }else if(event.type==='yard_lotus_error'){
          clearTimeout(timer);
          if(event.code==='uncertain'){
            attempt.phase='uncertain';
            status.textContent=uncertainMessage();
            refresh();return true;
          }
          attempt.phase='retry';
          status.textContent=event.code==='unavailable'?tr('该访客目前无法接收。','That visitor is unavailable.'):
            tr('赠礼未完成，请稍后重试原赠礼。','Gift not completed. Retry the same gift shortly.');
          refresh();
        }
      }
      return true;
    },
  };
}
