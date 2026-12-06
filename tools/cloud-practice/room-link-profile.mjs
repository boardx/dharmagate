// Shape complete application messages in FIFO order on each WebSocket direction.
// Propagation may overlap. Transmission time consumes the configured byte budget.
export const constrainedRoomLink={delayMs:180,upBytesPerSecond:4096,downBytesPerSecond:8192};
export function createRoomLink(profile){
  const timers=new Set(),available={up:0,down:0};
  function forward(direction,bytes,deliver){
    if(!profile){deliver();return;}
    const now=performance.now(),rate=direction==='up'?profile.upBytesPerSecond:profile.downBytesPerSecond;
    available[direction]=Math.max(now,available[direction])+bytes*1000/rate;
    const timer=setTimeout(()=>{timers.delete(timer);deliver();},Math.ceil(available[direction]+profile.delayMs-now));
    timers.add(timer);
  }
  return {forward,close(){for(const timer of timers)clearTimeout(timer);timers.clear();}};
}
