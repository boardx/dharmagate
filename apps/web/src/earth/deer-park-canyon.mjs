// An authored valley path in model metres. Its length is the project target.
// The monastery documents chaparral mountains and oak habitat, not this alignment.
export const canyonPath=[];
for(let i=0;i<=64;i++){
  const t=i/64,x=17*Math.sin(4*Math.PI*t)*(1-Math.exp(-15*t)),z=12-395.2*t,h=12*t;
  const p=canyonPath.at(-1);
  canyonPath.push([x,z,h,p?p[3]+Math.hypot(x-p[0],z-p[1],h-p[2]):0]);
}
export const canyonCue=['沿浅色经行小径上行。较高的岩坡在去程左侧，低处浅沟在右侧；弯前的金色木桩和地面边线指向下一段。终点旁的橡树林设有歇脚处。','Walk uphill along the pale meditation path. On the outward walk the higher rocky bank is on the left and the shallow wash on the right. Gold trail posts and the path edge lead into the bends. The oak grove marks the resting place.'];
export function canyonBlocks(){
  const soil=[.62,.52,.35],path=[.85,.74,.52],rock=[.56,.46,.34],sage=[.47,.51,.32],wood=[.43,.30,.2],gold=[.89,.69,.32];
  const finishes=new Map([[soil,'gravel'],[path,'gravel'],[rock,'rock'],[sage,'foliage'],[wood,'wood']]);
  const box=(x,z,width,depth,height,color,solid=true,base=0)=>({x,z,width,depth,height,color,solid,base,finish:finishes.get(color)});
  const last=canyonPath.at(-1);
  const blocks=[{...box(0,(last[1]+12)/2,78,395.2,.10,soil,false,-.15),rise:12,limits:[-38,38,last[1]-7,15]},
    box(0,13.55,78,3.1,.10,soil,false,-.15),box(0,last[1]-3.55,78,7.1,.10,soil,false,11.85),
    box(0,13.55,4.6,3.1,.04,path,false,-.04)];
  for(let i=1;i<canyonPath.length;i++){
    const [ax,az,ay]=canyonPath[i-1],[bx,bz,by]=canyonPath[i];
    const strip=(offset,width,height,finish,top,solid=false)=>({
      ...box(ax+offset,(az+bz)/2,width,az-bz,height,finish,solid,ay+top-height),farOffsetX:bx-ax,rise:by-ay});
    blocks.push(strip(0,4.6,.05,path,0),strip(5.4,1.4,.06,[.71,.64,.48],-.035),
      {...strip(-9.0,6,.12,rock,-.045),leftRise:2.8},
      {...strip(-15,6,.12,[.48,.43,.32],2.755),leftRise:3.4});
    // Interrupted chaparral patches leave the shallow wash and the path visible.
    if(i%3===1){
      const offset=i%2?4.15:7.35;
      blocks.push({...box(ax+offset,az+.14,1.18,.94,.49,sage,true,ay-.05),shape:'drum'},
        {...box(ax+offset+.68,az-.3,.84,.73,.34,[.55,.54,.33],true,ay-.05),shape:'drum',finish:'foliage'});
    }
    if(i%4===1){
      const side=bx>ax?-1:1;
      blocks.push(box(ax+side*2.65,az,.18,.18,1.02,wood,true,ay-.04),
        box(ax+side*2.65,az,.21,.21,.25,gold,true,ay+.98),
        box(ax+8.45,az,1.4,1.15,.63,sage,true,ay-.05));
    }
  }
  const [x,z,h]=last;
  blocks.push(box(x,z-2.4,6.4,4.8,.09,path,false,h-.09),
    box(x-2.4,z-1.6,.62,1.55,.16,wood,true,h+.34),
    box(x-2.4,z-2.1,.36,.23,.34,rock,true,h),box(x-2.4,z-1.1,.36,.23,.34,rock,true,h));
  for(const [dx,dz] of [[-3.4,-1.7],[4.4,-3.2],[2.3,-5.2]]){
    blocks.push(box(x+dx,z+dz,.5,.52,3,wood,true,h-.05),box(x+dx,z+dz,3.15,2.6,1.25,sage,true,h+2.45));
  }
  return blocks;
}
