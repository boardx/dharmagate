// Original faceted meshes generated in scene units, shared by all three views.
const slotX=[-2.8,0,2.8];
function ring(radius,y,sides=8,offset=0,zScale=1){
  return Array.from({length:sides},(_,i)=>{
    const a=offset+2*Math.PI*i/sides;
    return [radius*Math.cos(a),y,radius*zScale*Math.sin(a)];
  });
}
function shell(lower,upper,colors){
  return lower.map((p,i)=>{
    const next=(i+1)%lower.length;
    return {vertices:[p,lower[next],upper[next],upper[i]],color:colors[i%colors.length]};
  });
}
function cap(vertices,color){return {vertices,color};}
function model(type){
  if(type==='pine'){
    const trunk=shell(ring(.15,0),ring(.12,1.6),['#81583c','#6c4932']);
    const branches=[[1.05,.6,2.1],[.79,1.35,2.65],[.54,1.95,3.0]];
    return [...trunk,...branches.flatMap(([radius,base,top])=>shell(ring(radius,base),ring(.01,top),['#497457','#365f47','#568464','#31563e']))];
  }
  if(type==='stone'){
    const base=ring(1.02,.04,7,.22,.76),mid=ring(.83,.75,7,.1,.68),high=ring(.32,1.07,7,-.2,.65);
    return [...shell(base,mid,['#8e978c','#737f77','#a7a89b']),...shell(mid,high,['#a9afa1','#9aa79d','#929f95']),cap(high,'#bfc5b5')];
  }
  if(type==='pool'){
    const edge=ring(1.12,.16,20,0,.79),water=ring(.93,.18,20,0,.78);
    return [...shell(ring(1.16,0,20,0,.79),edge,['#818e82','#8c9a8e']),cap(edge,'#c5c2a3'),{...cap(water,'#63999b'),water:true}];
  }
  return [];
}
const views=[['south','南侧',0],['west','西侧',-.78],['east','东侧',.78]];
function paint(layout,angle){
  const objects=[];
  function add(vertices,color,x=0,z=0,kind='ground'){
    const projected=vertices.map(([lx,y,lz])=>{
      const wx=lx+x,wz=lz+z;
      const across=wx*Math.cos(angle)-wz*Math.sin(angle),depth=wx*Math.sin(angle)+wz*Math.cos(angle);
      const d=13-depth*.9-y*.35;
      return [240+across*470/d,135+(depth*.45-y*.9)*470/d,d];
    });
    objects.push({kind,color,depth:projected.reduce((v,p)=>v+p[2],0)/projected.length,
      points:projected.map(([u,v])=>u.toFixed(2)+','+v.toFixed(2)).join(' ')});
  }
  const floor=[[-5,-.06,-2.8],[5,-.06,-2.8],[5,-.06,2.8],[-5,-.06,2.8]];
  add(floor,layout.theme==='night'?'#495847':'#a6b28b');
  for(const [i,key] of ['left','middle','right'].entries()){
    const kind=layout[key];
    for(const face of model(kind))add(face.vertices,face.color,slotX[i],i===1?-.6:.4,face.water?'water':kind);
  }
  // The ground always lies below every mesh; paint faces back to front above it.
  const [ground,...faces]=objects;
  return [ground,...faces.sort((a,b)=>b.depth-a.depth)].map(o=>'<polygon class="facet-'+o.kind+'" fill="'+o.color+'" points="'+o.points+'"/>').join('');
}
export const gardenSceneStyle=`
.garden-views{margin:1rem 0}.garden-views input{margin-left:.75rem}.garden-views label{display:inline-flex;align-items:center;min-height:44px;margin:0 .5rem 0 .15rem}.garden-views svg{display:none;width:100%;height:auto;border-radius:.6rem;background:linear-gradient(#c4dfdd,#f2e7bc)}.garden-views.night svg{background:linear-gradient(#152c44,#44536a)}.garden-views.night polygon:not(.facet-ground){filter:brightness(.81)}.garden-views input:checked+label{font-weight:bold;text-decoration:underline}.garden-views #garden-south:checked~.south,.garden-views #garden-west:checked~.west,.garden-views #garden-east:checked~.east{display:block}
@media(prefers-reduced-motion:no-preference){.garden-views.breeze .facet-water{animation:garden-ripple 6s ease-in-out infinite alternate}@keyframes garden-ripple{from{fill:#63999b}to{fill:#8bbbb9}}}
`;
export function renderGardenScene(layout,description){
  const choices=views.map(([id,label],i)=>'<input type="radio" name="view" id="garden-'+id+'"'+(i?'':' checked')+'><label for="garden-'+id+'">'+label+'</label>').join('');
  const pics=views.map(([id,label,angle])=>'<svg class="'+id+'" role="img" aria-label="'+label+'视角：'+description+'" viewBox="0 0 480 245"><circle cx="395" cy="33" r="12" fill="'+(layout.theme==='night'?'#e2e6e9':'#f6dfa3')+'"/><g>'+paint(layout,angle)+'</g></svg>').join('');
  return '<fieldset class="garden-views '+layout.theme+' '+layout.motion+'"><legend>观景位置</legend>'+choices+pics+'</fieldset><p>'+description+'</p><a href="/study/garden">返回园景布置</a>';
}
