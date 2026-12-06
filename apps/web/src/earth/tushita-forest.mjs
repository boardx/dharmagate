// Original alignment in model metres. The centre describes a wooded slope;
// the brief supplies the length, and neither gives a surveyed walking track.
const layout=[[0,0,0],[0,39,2],[15,74,4],[-2,108,7],[-25,155,10],[-7,187,12],
  [19,223,14],[25,259,17],[5,300,20],[-11,340,22],[0,380,25],[0,405,25]];
const length=layout.slice(1).reduce((d,b,i)=>d+Math.hypot(...b.map((v,j)=>v-layout[i][j])),0);
const scale=443/length;
export const forestTrail=layout.map(([x,along,h])=>[x*scale,12-along*scale,h*scale,0]);
for(let i=1;i<forestTrail.length;i++){
  const a=forestTrail[i-1],b=forestTrail[i];b[3]=a[3]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
}
export const forestCue=[
  '沿浅色林径上坡，弯处木牌的赭色一面朝向上山来客。到开阔平台的长凳与公告栏停步。回程看木牌背面的蓝色条带，循下坡林径回入口。',
  'Climb the pale forest path. Ochre trail boards face uphill walkers at the bends. Pause at the bench and noticeboard on the open study terrace. On the way back, blue bands on the reverse of the boards mark the descent to the entrance.',
];
export function tushitaForest(){
  const soil=[.43,.42,.29],gravel=[.79,.68,.49],bank=[.45,.50,.32],wood=[.38,.27,.19],pine=[.22,.38,.27],rock=[.59,.57,.48];
  const finishes=new Map([[soil,'gravel'],[gravel,'gravel'],[bank,'foliage'],[wood,'wood'],[pine,'foliage'],[rock,'rock']]);
  const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid,finish:finishes.get(color)});
  const last=forestTrail.at(-1),blocks=[
    {...box(0,14.3,86,4.6,.12,soil,-.13,false),limits:[-43,43,last[1]-9,16.6]},
    box(0,14.3,3.8,4.6,.08,gravel,-.08,false),
    box(0,last[1]-4.5,86,9,.1,soil,last[2]-.12,false)];
  function tree(x,z,h,base){
    blocks.push(box(x,z,.40,.43,h,wood,base),
      {...box(x,z,2.65,2.45,1.32,pine,base+h-1.04),shape:'drum'},
      {...box(x,z,1.86,1.69,1.12,pine,base+h+.24),shape:'drum'});
  }
  for(let i=1;i<forestTrail.length;i++){
    const [ax,az,ay]=forestTrail[i-1],[bx,bz,by]=forestTrail[i],depth=az-bz,rise=by-ay;
    const strip=(offset,width,color,height,top=0)=>({...box(ax+offset,(az+bz)/2,width,depth,height,color,ay+top-height,false),rise,farOffsetX:bx-ax});
    blocks.push({...box(0,(az+bz)/2,86,depth,.10,soil,ay-.13,false),rise},strip(0,3.8,gravel,.08),
      {...strip(-7,8,bank,.12,-.03),leftRise:2.1},strip(4.5,1.15,rock,.06,-.025));
    for(let j=0;j<4;j++){
      const t=(j+.4)/4,x=ax+(bx-ax)*t,z=az-depth*t,h=ay+rise*t;
      // Place trunks on the visible bank and lower forest floor, off the walking strip.
      tree(x-7,z,3.35+(i+j)%3*.42,h+1.02);
      tree(x+6+(j%2)*1.3,z-.2,3.4+(i+j)%2*.68,h-.03);
    }
    const side=bx>=ax?-1:1,markerX=ax+side*2.35;
    blocks.push(box(markerX,az,.17,.17,1.28,wood,ay-.04),
      box(markerX,az+.091,.65,.045,.35,[.86,.64,.27],ay+.78),
      box(markerX,az-.091,.65,.045,.35,[.36,.55,.69],ay+.78));
  }
  const [x,z,h]=last;
  blocks.push(box(x,z-2.6,10,5.2,.08,gravel,h-.08,false),
    box(x-2.6,z-1,.70,2,.14,wood,h+.4),box(x-2.92,z-1,.12,2,.38,wood,h+.54));
  for(const off of [-.7,.7])blocks.push(box(x-2.6,z-1+off,.47,.22,.4,rock,h));
  for(const dx of [-.85,.85])blocks.push(box(x+dx,z-3.5,.16,.20,1.77,wood,h));
  blocks.push(box(x,z-3.5,1.83,.17,.85,[.76,.67,.46],h+.8),
    box(x,z-3.5,2.1,.65,.14,wood,h+1.75));
  // A simple exterior marks the study area without reconstructing a particular building.
  blocks.push(box(x+4.2,z-4.8,3.2,3.5,2.55,[.78,.69,.52],h),
    box(x+4.2,z-4.8,3.74,3.94,.28,[.41,.32,.27],h+2.55));
  return blocks;
}
