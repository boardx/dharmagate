// Original, seamless surface samples authored for this schematic walk. Channels share one
// power-of-two tile and one hardware mip pyramid. No external images or surveys are sampled.
export function campusMaterialTile(){
  const size=128,texels=new Uint8Array(size*size*4),turn=2*Math.PI;
  const edge=t=>Math.min(t-Math.floor(t),1-(t-Math.floor(t)));
  // Periodic value noise gives stone an irregular granular surface without woven lines.
  function noiseGrid(count,seed){
    const grid=new Float32Array(count*count);
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      grid[i]=seed/2147483648-1;
    }
    return (u,v)=>{
      const col=u*count,row=v*count,i=Math.floor(col),j=Math.floor(row);
      const smooth=t=>t*t*(3-2*t);
      const tx=smooth(col-i),ty=smooth(row-j);
      const at=(x,y)=>grid[(y%count)*count+x%count];
      const lower=at(i,j)*(1-tx)+at(i+1,j)*tx;
      const upper=at(i,j+1)*(1-tx)+at(i+1,j+1)*tx;
      return lower*(1-ty)+upper*ty;
    };
  }
  const broadStone=noiseGrid(6,1039),stoneGrain=noiseGrid(34,7067);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size,row=Math.floor(v*8);
    const brickX=4*u+(row%2)/2,brick=Math.floor(brickX)%4;
    const joint=Math.min(edge(brickX)*.28,edge(v*8)*.08);
    const tone=Math.sin((brick*7+row*13)*2.17);
    const fleck=Math.sin(turn*(u*12+v*4))*Math.cos(turn*(v*15-u*3));
    const slabX=u*2+(Math.floor(v*2)%2)/2;
    const stoneEdge=Math.min(edge(slabX)*.72,edge(v*2)*.48);
    const stone=24*broadStone(u,v)+22*stoneGrain(u,v);
    const grain=Math.cos(turn*(u*9+.18*Math.sin(turn*(v+u))+.09*Math.sin(turn*2*v)));
    const index=4*(x+y*size);
    texels[index]=Math.round(128+tone*19+fleck*10);
    texels[index+1]=Math.round(255*Math.max(0,Math.min(1,(.007-joint)/.004)));
    texels[index+2]=Math.round(128+stone-62*Math.max(0,1-stoneEdge/.016));
    texels[index+3]=Math.round(128+grain*45+12*Math.cos(turn*(u*3-v)));
  }
  return {size,texels};
}

// Face axes are in world units. Drum sides use arc length, so equally sized masonry
// retains its scale at corners. Horizontal faces use the actual sloped face length.
export function campusSurface(block,face,point,arc=0){
  const [x,y,z]=point;
  let u,v;
  if(Array.isArray(face)){
    const [a,c]=face,dx=c[0]-a[0],dz=c[2]-a[2];
    u=arc+((x-a[0])*dx+(z-a[2])*dz)/Math.hypot(dx,dz);v=y;
  }else if(face<2){u=x;v=y;}
  else if(face<4){u=z;v=y;}
  else{u=x;v=z*Math.hypot(1,face===4?(block.rise||0)/block.depth:0);}
  if(block.material==='brick')return [u/1.12,v/.64,1];
  if(block.material==='stone')return [u/1.44,v/.96,2];
  if(block.material==='wood'){
    const span=face<2||face>=4?block.width:block.depth;
    const other=face<4?block.height:block.depth;
    if(span>other)[u,v]=[v,u];
    return [u/.45,v/1.8,3];
  }
  return [0,0,0];
}

// Bake visibility of the morning sky on a horizontal receiver just above the M9
// paving. Each texel tests a ray toward the east-southeast against authored solids.
// This inexpensive approximation is used only close to the ground; high faces
// retain their own orientation lighting. Both quality settings use the same map.
export function campusMorningShadow(blocks,limits){
  const size=256,texels=new Uint8Array(size*size).fill(255);
  const [west,east,north,south]=limits,dx=(east-west)/size,dz=(south-north)/size;
  const sunX=1.05,sunZ=.36,receiver=.19;
  for(const b of blocks){
    const top=b.base+b.height;
    if(top<=receiver || !b.solid && b.height<.5)continue;
    const left=b.x-b.width/2,right=b.x+b.width/2,far=b.z-b.depth/2,near=b.z+b.depth/2;
    const t0=Math.max(0,b.base-receiver),t1=top-receiver;
    const x0=Math.max(0,Math.floor((left-sunX*t1-west)/dx)),x1=Math.min(size-1,Math.ceil((right-sunX*t0-west)/dx));
    const z0=Math.max(0,Math.floor((far-sunZ*t1-north)/dz)),z1=Math.min(size-1,Math.ceil((near-sunZ*t0-north)/dz));
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const x=west+(i+.5)*dx,z=north+(j+.5)*dz;
      if(Math.max(t0,(left-x)/sunX,(far-z)/sunZ)<=Math.min(t1,(right-x)/sunX,(near-z)/sunZ))texels[j*size+i]=0;
    }
  }
  return {size,texels};
}
