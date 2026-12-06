/** Foreground-only single-flight polling, stale-response protection and bounded retry. */
export function createLiveUpdater({read,onData,onState=()=>{},visible=()=>true,online=()=>true,setTimer=setTimeout,clearTimer=clearTimeout,interval=3000}={}){
 let timer=null,controller=null,generation=0,enabled=false,failures=0;
 const cancel=()=>{if(timer!==null)clearTimer(timer);timer=null;controller?.abort();controller=null;generation++};
 function schedule(ms){if(enabled&&visible())timer=setTimer(()=>{timer=null;void run()},ms)}
 async function run(){if(!enabled||!visible())return;if(!online()){onState('offline');return}const version=++generation,abort=new AbortController();controller=abort;onState('updating');let timeout=setTimer(()=>abort.abort(),12000),delay=interval;
 try{const value=await read(abort.signal);if(!enabled||version!==generation||!visible())return;await onData(value);if(version!==generation)return;failures=0;onState('live',value.serverTime)}catch(error){if(version!==generation||!enabled)return;failures++;delay=error?.status===401?30000:Math.min(30000,interval*2**Math.min(failures-1,4));onState(error?.status===401?'login':online()?'retry':'offline',error)}finally{clearTimer(timeout);if(version===generation){controller=null;schedule(delay)}}
 }
 return {refresh(){enabled=true;cancel();failures=0;return run()},start(){if(enabled)return;enabled=true;void run()},stop(){enabled=false;cancel();onState('paused')},get active(){return enabled}};
}
