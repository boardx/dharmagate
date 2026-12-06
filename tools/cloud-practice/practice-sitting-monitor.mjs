// Installed only on the account's opted-in guided timer. The timer owns pause, clock checks and restoration.
export function monitorSitting() {
  const script=document.querySelector('script[data-practice-sitting]');
  if(!script)return;
  const description=document.getElementById('intro-description');
  if(description)description.textContent='选择与完整练习历史保存在当前浏览器。你已同意把引导静坐的未暂停时段记入本人账户，可在账户修行记录中关闭并清除。';
  let span,denied=false,previous=null;
  function send(current,ms,finish){
    current.pending=current.pending.then(async()=>{
      if(denied||current.failed)return;
      const response=await fetch('/practice/account-sitting',{
        method:'POST',credentials:'same-origin',mode:'same-origin',referrerPolicy:'origin',keepalive:true,
        body:new URLSearchParams({grant:script.dataset.practiceSitting,id:current.id,ms:String(ms),finish:finish?'1':'0'})
      });
      if(!response.ok){
        current.failed=true;
        if([401,403].includes(response.status)){
          denied=true;
          delete window.dgPracticeSittingSample;
          if(description)description.textContent='本页账户静坐记录已停止。请在账户修行记录中查看授权状态。';
        }
      }
    }).catch(()=>{current.failed=true;});
  }
  window.dgPracticeSittingSample=(running,elapsed)=>{
    if(denied||!Number.isFinite(elapsed)||elapsed<0)return;
    const prior=previous;
    previous=elapsed;
    if(span?.failed)span=null;
    if(!span){
      if(!running)return;
      // A snapshot can land just after the start/preparation boundary.
      // Do not import restored progress or an earlier session.
      const base=Math.max(elapsed-500,Math.min(elapsed,prior??(elapsed<=500?0:elapsed)));
      const lead=Math.floor(elapsed-base);
      span={id:crypto.randomUUID(),base,last:lead,pending:Promise.resolve(),failed:false};
      send(span,lead,false);return;
    }
    const ms=Math.max(0,Math.floor(elapsed-span.base));
    if(!running||ms-span.last>=5000){
      send(span,ms,!running);span.last=ms;
      if(!running)span=null;
    }
  };
}
