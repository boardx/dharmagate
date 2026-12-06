// Compare walkable routes to authored stop centres. Direct sight alone is insufficient at a wall or a ledge.
// Search a half-unit lattice only when the nearest centre has no direct walkable segment.
export function routeToSafeStop(x,z,stops,terrain,centreline){
  const canWalk=(a,b)=>!terrain.obstruction(a.x,a.z,b.x,b.z);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const origin={x,z};
  const sites=stops.map(stop=>{
    const [west,east,north,south]=stop.bounds;
    return {x:(west+east)/2,z:(north+south)/2,stop};
  }).filter(site=>Number.isFinite(terrain.ground(site.x,site.z)) && canWalk(site,site));
  if(!sites.length)return;
  // Long curved paths supply their walkable centreline. Recover to a reachable
  // point on it and use its tangent, avoiding a search across the entire valley.
  if(centreline){
    const points=centreline.map(([x,z,,along])=>({x,z,along}));
    const closestPoint=target=>points.reduce((best,p)=>distance(target,p)<distance(target,best)?p:best);
    const entrance=[...points].sort((a,b)=>distance(origin,a)-distance(origin,b)).find(p=>canWalk(origin,p));
    if(!entrance)return;
    const site=sites.reduce((best,s)=>Math.abs(closestPoint(s).along-entrance.along)<Math.abs(closestPoint(best).along-entrance.along)?s:best);
    const direction=Math.sign(closestPoint(site).along-entrance.along);
    const next=points[points.indexOf(entrance)+direction];
    return {site,aim:next && canWalk(origin,next)?next:entrance};
  }
  const heuristic=node=>Math.min(...sites.map(site=>distance(node,site)));
  const start={...origin,i:0,j:0,g:0,f:heuristic(origin)};
  const open=[start],costs=new Map([['0,0',0]]);
  const step=.5;
  let best=Infinity,goal,via;
  while(open.length){
    let lowest=0;
    for(let i=1;i<open.length;i++)if(open[i].f<open[lowest].f)lowest=i;
    const node=open.splice(lowest,1)[0];
    if(node.f>=best-1e-7)break;
    if(node.g>costs.get(node.i+','+node.j))continue;
    for(const site of sites){
      const cost=node.g+distance(node,site);
      if(cost<best && canWalk(node,site)){best=cost;goal=site;via=node;}
    }
    if(best<=node.f+1e-7)continue;
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
      if(!di&&!dj)continue;
      const i=node.i+di,j=node.j+dj,key=i+','+j;
      const g=node.g+step*Math.hypot(di,dj);
      if(g>=(costs.get(key)??Infinity)-1e-7)continue;
      const next={x:x+i*step,z:z+j*step,i,j,g,prev:node};
      next.f=g+heuristic(next);
      if(next.f>=best || !canWalk(node,next))continue;
      costs.set(key,g);open.push(next);
    }
  }
  if(!goal)return;
  let aim=goal;
  while(via && !canWalk(origin,aim)){aim=via;via=via.prev;}
  return {site:goal,aim};
}

export function walkRecoveryControls(tr){
  return '<div class="walk-tools" role="group" aria-label="'+tr('步行定位','Walking orientation')+'">'+
    '<button type="button" id="visit-return">'+tr('回到最近安全站点','Return to nearest safe stop')+'</button> '+
    '<button type="button" id="visit-face">'+tr('恢复步道朝向','Face the path')+'</button>'+
    '</div><p id="walk-recovery-status" role="status" aria-live="polite"></p>';
}
