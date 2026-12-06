// Import the authored collision primitives into render-only scene chunks.
// The stable collision terrain and named-stop bounds do not change with LOD.
export function importWalkChunks(blocks){
  const chunks=[{id:'grounds',near:blocks.filter(b=>!b.chunk)}];
  for(const id of ['temple-3','m9']){
    const near=blocks.filter(b=>b.chunk===id);
    if(!near.length)continue;
    const bounds=[Math.min(...near.map(b=>b.x-b.width/2)),Math.max(...near.map(b=>b.x+b.width/2)),
      Math.min(...near.map(b=>b.z-b.depth/2)),Math.max(...near.map(b=>b.z+b.depth/2))];
    // Keep the terrace and corner silhouettes. From afar, represent each stepped
    // corner tower by one block with the combined height of its authored pieces.
    const far=id==='temple-3'?near.filter(b=>['temple-3-plinth','temple-3-corner'].includes(b.part)).map(b=>{
      if(b.part!=='temple-3-corner')return b;
      const cap=near.find(p=>p.shape==='drum'&&p.x===b.x&&p.z===b.z);
      return {...b,height:cap.base+cap.height-b.base};
    }):near.filter(b=>b.part==='m9-gallery-roof'||b.part==='m9-cell-roof'||b.part==='m9-gate-head'||
      (b.solid&&b.height>=1.9&&Math.max(b.width,b.depth)>2));
    // The raised terrace remains a landmark over a longer range than the low court walls.
    chunks.push({id,bounds,near,far,farLimit:id==='temple-3'?16:10.5});
  }
  return chunks;
}

export function walkDetail(chunk,x,z,previous){
  if(!chunk.bounds)return 'near';
  const [west,east,north,south]=chunk.bounds;
  const d=Math.hypot(Math.max(west-x,0,x-east),Math.max(north-z,0,z-south));
  // Hysteresis avoids rebuilding at the boundary during a turn or a small step.
  if(d<=(previous==='near'?6:5))return 'near';
  if(d<=chunk.farLimit-(previous==='off'?1:0))return 'far';
  return 'off';
}
