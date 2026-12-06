// Room poses arrive about every 135 ms. Stop exactly at the most recent received pose.
const blendMs=125;
const maxBlendDistance=1.5;
const shortestTurn=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export function displayedAvatarPose(motion,now){
  if(!motion.from||now>=motion.start+blendMs)return motion.to;
  const fraction=Math.max(0,(now-motion.start)/blendMs);
  const {from,to}=motion;
  return {x:from.x+(to.x-from.x)*fraction,z:from.z+(to.z-from.z)*fraction,
    yaw:from.yaw+shortestTurn(from.yaw,to.yaw)*fraction};
}

export function aimAvatarPose(motion,to,now,direct=false,blocked){
  const old=motion?.to;
  if(old&&to.x===old.x&&to.z===old.z&&to.yaw===old.yaw&&!direct)return motion;
  const snap={to,from:null,start:now};
  if(!old||direct)return snap;
  const from=displayedAvatarPose(motion,now);
  const distance=Math.hypot(to.x-from.x,to.z-from.z);
  if(distance>maxBlendDistance)return snap;
  if(blocked&&distance>0){
    // A shortcut between two valid samples can cross a wall or a step edge.
    const steps=Math.ceil(distance/.2);
    let x=from.x,z=from.z;
    for(let i=1;i<=steps;i++){
      const nx=from.x+(to.x-from.x)*i/steps,nz=from.z+(to.z-from.z)*i/steps;
      if(blocked(x,z,nx,nz))return snap;
      x=nx;z=nz;
    }
  }
  return {from,to,start:now};
}
