export const manualWalkSpeed=2.34;

// Integrate the velocity ramp exactly within a frame. Its linear acceleration
// and stopping distance therefore do not depend on display refresh rate.
export function integrateWalk(motion,targetX,targetZ,seconds){
  const dx=targetX-motion.vx,dz=targetZ-motion.vz;
  const delta=Math.hypot(dx,dz);
  const reversing=targetX*motion.vx+targetZ*motion.vz<0;
  const rate=reversing?26:targetX||targetZ?13:18;
  const timeToTarget=delta/rate;
  const reached=seconds>=timeToTarget;
  const ramp=Math.min(seconds,timeToTarget);
  const nextX=reached?targetX:motion.vx+dx*ramp/timeToTarget;
  const nextZ=reached?targetZ:motion.vz+dz*ramp/timeToTarget;
  motion.dx=(motion.vx+nextX)*ramp*.5+targetX*(seconds-ramp);
  motion.dz=(motion.vz+nextZ)*ramp*.5+targetZ*(seconds-ramp);
  motion.vx=nextX;motion.vz=nextZ;
}

export function slideWalk(x,z,dx,dz,obstruction){
  if(!dx&&!dz)return {x,z};
  const reason=obstruction(x,z,x+dx,z+dz);
  if(!reason)return {x:x+dx,z:z+dz};
  // Prefer the axis carrying the most intent. The accepted slide still uses
  // the same swept collision, ground and boundary checks as direct movement.
  const first=Math.abs(dx)>=Math.abs(dz)?[dx,0]:[0,dz];
  const second=first[0]?[0,dz]:[dx,0];
  for(const [sx,sz] of [first,second])if((sx||sz)&&!obstruction(x,z,x+sx,z+sz))return {x:x+sx,z:z+sz,obstruction:reason};
  return {x,z,obstruction:reason};
}
