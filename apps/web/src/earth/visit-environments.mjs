// Art-directed daylight and original surface samples. Values describe the model,
// not measured local weather, rock composition or botanical species.
export const visitDaylight={
  'DG-30':{sky:[.78,.84,.83],faces:[.86,.73,.70,.93,1,.64]},
  'DG-25':{sky:[.81,.86,.89],faces:[.89,.74,.72,.96,1,.68]},
  'DG-24':{sky:[.79,.85,.89],faces:[.90,.75,.72,.96,1,.66]},
  'DG-59':{sky:[.77,.84,.88],faces:[.87,.74,.72,.94,1,.63]},
  'DG-52':{sky:[.76,.82,.85],faces:[.84,.70,.69,.94,1,.59]},
  'DG-23':{sky:[.77,.85,.84],faces:[.92,.72,.78,.87,1,.65]},
  'DG-61':{sky:[.78,.86,.93],faces:[.89,.74,.69,.97,1,.64]},
  'DG-71':{sky:[.69,.83,.93],faces:[.96,.64,.65,.92,1,.58]},
  'DG-01':{sky:[.82,.86,.84],faces:[.91,.80,.78,.94,1,.70]},
};
export const summitDaylight={sky:[.70,.80,.89],faces:[.92,.72,.69,.98,1,.63]};

export function visitTile(size=64){
  const texels=new Uint8Array(size*size*4),period=2*size;
  // Each sample lies on a half-texel grid. Integer harmonics repeat at this
  // period; compute the trigonometric values once per row/column phase.
  const sine=new Float64Array(period),cosine=new Float64Array(period);
  const rippleCos=new Float64Array(period),rippleSin=new Float64Array(period);
  for(let i=0;i<period;i++){
    const angle=Math.PI*i/size;
    sine[i]=Math.sin(angle);cosine[i]=Math.cos(angle);
    rippleCos[i]=Math.cos(.8*sine[i]);rippleSin[i]=Math.sin(.8*sine[i]);
  }
  // Opposite texel centres have opposite red relief and equal blue/wood relief.
  // Noise is independent at each centre, so retain both original LCG samples.
  const paired=size===16||size===64;
  const seeds=paired?new Uint32Array(size*size):null;
  let seed=31415;
  if(paired)for(let i=0;i<seeds.length;i++)seeds[i]=seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  for(let y=0;y<(paired?size/2:size);y++){
    const v=2*y+1,stone=4*v%period;
    const grainCos=Math.cos(.63*sine[v]),grainSin=Math.sin(.63*sine[v]);
    for(let x=0;x<size;x++){
      seed=paired?seeds[y*size+x]:(Math.imul(seed,1664525)+1013904223)>>>0;
      const u=2*x+1,diagonal=(u+v)%period,grain=6*u%period,index=(y*size+x)*4;
      const fleck=(seed/4294967296-.5)*68;
      const red=21*sine[(2*u+v)%period]*cosine[(period+3*v-u)%period];
      const blue=30*(cosine[stone]*rippleCos[diagonal]-sine[stone]*rippleSin[diagonal]);
      texels[index]=128+fleck+red;
      texels[index+2]=128+.4*fleck+blue;
      let wood=128+40*(cosine[grain]*grainCos-sine[grain]*grainSin)+10*cosine[(11*u+2*v)%period];
      // Preserve truncation at exact integer boundaries on odd-sized custom tiles.
      if(Math.abs(wood-Math.round(wood))<1e-10){
        const a=2*Math.PI*(x+.5)/size,b=2*Math.PI*(y+.5)/size;
        wood=128+40*Math.cos(6*a+.63*Math.sin(b))+10*Math.cos(11*a+2*b);
      }
      texels[index+3]=wood;
      if(paired){
        const opposite=seeds.length-1-y*size-x,other=4*opposite;
        const noise=(seeds[opposite]/4294967296-.5)*68;
        texels[other]=128+noise-red;texels[other+2]=128+.4*noise+blue;texels[other+3]=wood;
      }
    }
  }
  return {size,texels};
}
export function visitSurface(block,face,point){
  const [x,y,z]=point;
  // Drum sides carry two endpoints. Numeric comparisons would stringify both
  // endpoints for every vertex, even on blocks with no applied finish.
  const curved=Array.isArray(face);
  const u=curved?x+z:face<2||face>=4?x:z;
  const v=curved||face<4?y:z;
  if(block.finish==='gravel')return [u/.55,v/.55,1];
  if(block.finish==='foliage')return [u/1.8,v/1.4,1];
  if(block.finish==='rock')return [u/1.3,v/1.1,2];
  if(block.finish==='gate-particles'&&!curved&&face<2)return [(x-block.x)/.36,(y-block.base)/.36,4];
  if(block.finish==='gate-particles'||block.finish==='wood')return [u/.55,v/2,3];
  return [0,0,0];
}
