// Local north is -z and east is +x. Distances along the garden walk are illustrative.
export const gardenPath=[[0,12],[0,6],[0,-14],[-10,-32],[-10,-44]];
export const tower={x:5,z:-60,height:50,wall:11};
export const bodhi={x:-14,z:-60};
export const gardenCue=[
  '入园看前方七层收分的主塔；沿浅色步道向左绕行，在低栏外停下。西侧树冠与东侧主塔可以同框观察。打开此处资料可查阅世界遗产记录。',
  'Use the seven-stage tapering tower ahead to orient yourself. Follow the pale path left to the low rail. Look toward the canopy on the west and the temple on the east, then open the observation to read the World Heritage record.'
];
export function gardenBlocks(){
  const paving=[.77,.66,.47],garden=[.45,.54,.34],brick=[.70,.53,.37],trim=[.80,.67,.47],wood=[.41,.29,.19],leaf=[.26,.44,.26];
  const finishes=new Map([[paving,'gravel'],[garden,'foliage'],[brick,'rock'],[trim,'rock'],[wood,'wood'],[leaf,'foliage']]);
  const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid,finish:finishes.get(color)});
  const parts=[{...box(0,-29,66,93,.08,garden,-.10,false),limits:[-32,32,-75,16]}];
  for(let i=1;i<gardenPath.length;i++){
    const [ax,az]=gardenPath[i-1],[bx,bz]=gardenPath[i];
    parts.push({...box(ax,(az+bz)/2,3.8,az-bz,.08,paving,-.08,false),farOffsetX:bx-ax});
  }
  parts.push(box(0,14,3.8,4,.08,paving,-.08,false),box(-10,-45,8,2,.08,paving,-.08,false));
  const {x,z,height,wall}=tower;
  // WHC records a 50 m temple and an average 11 m wall; ASI describes seven stages.
  // Widths, subsidiary towers and allocation of the remaining height are interpreted.
  parts.push(box(x,z,15.4,15.4,1.0,trim),box(x,z,14,14,wall-1,brick,1));
  for(let i=0;i<7;i++){
    for(let j=0;j<5;j++){
      const k=i*5+j,w=10.8-8.5*k/34;
      parts.push(box(x,z,w,w,1,brick,wall+k));
    }
    const w=11.1-8.5*(i*5)/34;
    parts.push(box(x,z,w,w,.33,trim,wall+i*5));
  }
  parts.push({...box(x,z,3.2,3.2,1.3,trim,46),shape:'drum'},
    {...box(x,z,1.45,1.45,1.7,trim,47.3),shape:'drum'},
    {...box(x,z,.54,.54,height-49,trim,49),shape:'drum'});
  for(const dx of [-5.85,5.85])for(const dz of [-5.85,5.85]){
    for(let j=0;j<5;j++)parts.push(box(x+dx,z+dz,2.05-j*.34,2.05-j*.34,.8,trim,wall+j*.8));
  }
  parts.push(box(bodhi.x,bodhi.z,1.5,1.4,5.6,wood));
  for(const [dx,dz,y,w] of [[0,0,4.6,7],[-2.1,.5,4.3,4.7],[2.1,-.3,4.5,4.8],[0,-1,6.2,5.1]]){
    parts.push({...box(bodhi.x+dx,bodhi.z+dz,w,w*.83,2.2,leaf,y),shape:'drum'});
  }
  for(const xx of [-19,-16,-13,-10,-7])parts.push(box(xx,-54,.19,.19,1.05,trim));
  parts.push(box(-13,-54,12.2,.15,.14,wood,.65));
  return parts;
}
