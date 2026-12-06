// Original explanatory walk. Only the gate/hall/ordination-platform relationships
// and platform dimensions are source-backed. Approach lengths and gate elevations are interpretive.
export const tongdosaCue=[
  '穿过前门，在石阶上升三步，经第二座门进入上院。沿主殿外侧望向双层石台上的钟形舍利塔。请在栏外观望。',
  'Walk through the first gate, climb three stone steps and pass the second gate into the upper court. Look past the main hall to the bell-shaped reliquary on the two-tier stone platform. View it from outside the rail.',
];

export function tongdosaCourts(){
  const gravel=[.73,.68,.54],stone=[.58,.58,.53],wood=[.53,.27,.18],eave=[.19,.31,.25],tile=[.26,.29,.30],plaster=[.78,.70,.52],pine=[.28,.40,.27];
  const finish=new Map([[gravel,'gravel'],[stone,'rock'],[wood,'wood'],[eave,'wood'],[pine,'foliage']]);
  const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid,finish:finish.get(color)});
  const blocks=[{...box(2,-3,25,38,.1,[.50,.56,.40],-.15,false),limits:[-7.94,14.24,-20.1,13.34]},box(0,7.5,10,13,.12,gravel,-.12,false)];
  for(let i=0;i<3;i++){
    const top=(i+1)*.14;
    blocks.push(box(0,3.625-.75*i,6.8,.75,top,stone,0,false));
  }
  blocks.push(box(0,-9.25,13.5,22,.42,gravel,0,false));
  function gate(z,base,width){
    for(const side of [-1,1]){
      const x=side*1.28;
      blocks.push(box(x,z,.46,.53,.20,stone,base),
        box(x,z,.33,.40,2.18,wood,base+.20),
        box(side*(width/4+.76),z,width/2-1.52,.40,1.45,plaster,base),
        box(side*(width/4+.76),z,width/2-1.52,.55,.12,tile,base+1.45));
    }
    blocks.push(box(0,z,3.3,.52,.25,wood,base+2.36),
      box(0,z,3.8,1.24,.22,eave,base+2.59),
      box(0,z,4.26,1.60,.18,tile,base+2.80),
      box(0,z,3.84,1.07,.19,tile,base+2.97),
      box(0,z,3.36,.55,.19,tile,base+3.15));
  }
  gate(7.6,0,8.8);
  gate(.75,.42,10);
  // Hall front borders the observation court and stands alongside the relic precinct.
  blocks.push(box(-4.25,-5.3,3.25,4.6,.28,stone,.42),
    box(-4.25,-5.3,3.02,4.34,2.05,plaster,.70),
    box(-4.25,-5.3,3.52,4.78,.24,eave,2.75),
    box(-4.25,-5.3,3.94,5.08,.20,tile,2.98),
    box(-4.25,-5.3,3.35,4.55,.27,tile,3.17));
  for(const z of [-7.2,-5.9,-4.6,-3.3])blocks.push(box(-2.72,z,.18,.18,2.06,wood,.70));
  // Two stone terraces and a tapering bell; the rail encloses the digital precinct.
  const axis=-13.45,floor=.42;
  blocks.push(box(0,axis,9.6,9.6,.97,stone,floor),box(0,axis,7,7,.41,stone,floor+.97));
  // The study reports 1.76 m for the combined pedestal and reliquary.
  // Individual mouldings and their widths are original schematic subdivisions.
  let base=floor+1.38;
  for(const [width,height] of [[1.7,.18],[1.45,.12],[1.61,.16],[1.3,.28],
    [1.2,.42],[.98,.24],[.64,.16],[.36,.1],[.2,.1]]){
    blocks.push({...box(0,axis,width,width,height,stone,base),shape:'drum'});
    base+=height;
  }
  for(const [x,z,w,d] of [[0,axis+5.3,10.6,.13],[0,axis-5.3,10.6,.13],[-5.3,axis,.13,10.6],[5.3,axis,.13,10.6]]){
    blocks.push(box(x,z,w,d,.13,wood,.99));
  }
  for(const x of [-5.3,-2.65,0,2.65,5.3])for(const z of [axis-5.3,axis+5.3])blocks.push(box(x,z,.19,.19,.77,stone,.42));
  for(const [x,z] of [[-5.2,9.3],[5.7,8.9],[5.9,-4.4],[6.3,-10.5]]){
    const base=z<0?.42:-.05;
    blocks.push(box(x,z,.35,.38,2.4,wood,base),{...box(x,z,1.92,1.8,1.2,pine,base+1.72),shape:'drum'});
  }
  return blocks;
}
