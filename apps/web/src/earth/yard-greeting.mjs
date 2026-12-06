// Directed greetings have a separate capability. An older room can still offer its public wave.
export function bindYardGreeting({button,retry,status,tr,current,send,received}){
  let enabled=false,selection;
  const attempts=new Map();
  const arrivals=new Set();
  const valid=id=>typeof id==='string'&&id.length===32&&/^[0-9a-f]+$/.test(id);
  const inform=text=>{status.textContent=text;};
  function refresh(){
    const room=current();
    button.hidden=!enabled;
    button.disabled=!enabled||!room.canGreet(room.target);
    const previous=attempts.get(selection);
    for(const [to,item] of attempts){
      if(!room.present(to)){
        clearTimeout(item.timer);
        attempts.delete(to);
      }
    }
    const attempt=attempts.get(room.target);
    if(selection!==room.target||previous&&!room.present(previous.to)){
      const left=previous&&!room.present(previous.to)&&!room.target;
      inform(left?previous.name+tr(' 已离开，无法继续问候。',' has left the courtyard.'):(attempt?.message||''));
    }
    selection=room.target;
    retry.hidden=!(enabled&&attempt?.phase==='failed'&&room.canGreet(room.target));
  }
  function report(attempt,message){
    attempt.message=message;
    if(current().target===attempt.to)inform(message);
  }
  function fail(attempt,message){
    clearTimeout(attempt.timer);
    attempt.phase='failed';
    report(attempt,message);refresh();
  }
  function submit(isRetry){
    const room=current();
    if(!enabled||!room.canGreet(room.target))return;
    let attempt=attempts.get(room.target);
    const sameFailure=attempt?.phase==='failed'&&room.target===attempt.to;
    if(isRetry&&!sameFailure)return;
    if(!isRetry&&sameFailure){
      report(attempt,tr('问候尚未确认。可用“重试问候”重发同一请求。','The greeting is unconfirmed. Use Retry greeting to retry this request.'));return;
    }
    if(attempt?.phase==='pending'){
      report(attempt,tr('正在等待问候确认：','Waiting for confirmation from the room for ')+attempt.name);return;
    }
    if(attempt?.to===room.target&&attempt.phase==='confirmed'&&performance.now()-attempt.confirmedAt<1000){
      report(attempt,tr('刚刚已向 ','Already greeted ')+attempt.name+tr(' 问候。','.'));return;
    }
    if(!attempt||attempt.to!==room.target||attempt.phase!=='failed'){
      attempt={requestId:crypto.randomUUID().replaceAll('-',''),to:room.target,name:room.name(room.target)};
      attempts.set(room.target,attempt);
    }
    attempt.phase='pending';refresh();
    report(attempt,tr('正在向 ','Sending a greeting to ')+attempt.name+tr(' 发送问候。','.'));
    const id=attempt.requestId;
    attempt.timer=setTimeout(()=>{
      if(attempts.get(attempt.to)===attempt&&attempt.phase==='pending')
        fail(attempt,tr('尚未收到对 ','No confirmation yet for the greeting to ')+attempt.name+tr(' 的问候确认，可重试。','. You can retry.'));
    },5000);
    try{
      if(send({type:'yard_greet',to:attempt.to,requestId:id}))return;
    }catch{}
    fail(attempt,tr('问候发送失败，可重试。','The greeting could not be sent. You can retry.'));
  }
  button.addEventListener('click',()=>submit(false));
  retry.addEventListener('click',()=>submit(true));
  return {
    reset(allowed){
      for(const item of attempts.values())clearTimeout(item.timer);
      attempts.clear();arrivals.clear();selection=undefined;enabled=allowed;
      button.hidden=!allowed;button.disabled=true;retry.hidden=true;inform('');
    },
    refresh,
    receive(event){
      const room=current();
      if(!enabled||room.id!==event.room||!valid(event.requestId))return;
      if(event.type==='yard_greeting'){
        if(event.to!==room.self||!room.present(event.from)||event.from===room.self)return;
        const key=event.from+'\u0000'+event.requestId;
        if(arrivals.has(key))return;
        arrivals.add(key);
        if(arrivals.size>256)arrivals.delete(arrivals.values().next().value);
        received(event.from);return;
      }
      const attempt=attempts.get(event.to);
      if(event.type!=='yard_greet_receipt'||!attempt||event.to!==attempt.to||event.requestId!==attempt.requestId||
        attempt.phase==='confirmed')return;
      if(event.code==='delivered'){
        clearTimeout(attempt.timer);attempt.phase='confirmed';attempt.confirmedAt=performance.now();
        report(attempt,tr('已向 ','Greeting sent to ')+attempt.name+tr(' 发送问候。','.'));refresh();
      }else if(event.code==='cooldown')fail(attempt,tr('问候太频繁，请稍后重试。','Too many greetings. Try again shortly.'));
      else if(event.code==='unavailable')fail(attempt,tr('对方目前无法接收问候，可稍后重试。','The visitor is unavailable. Try again later.'));
    },
  };
}
