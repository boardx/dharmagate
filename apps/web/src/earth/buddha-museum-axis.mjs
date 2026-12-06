// Original, condensed exterior study. The museum documents four pairs of pagodas,
// the 37 terrace steps and the ordering of the halls. Local spacing is schematic.
export const museumAxis={rows:[5,-4,-13,-22],frontHall:15,stairStart:-28,steps:37,tread:.54,riser:.10,outlook:-50,mainHall:-68};
export const museumCue=[
  '沿礼敬大厅前的中轴走过四对塔，登大照台，在上方眺望菩提广场、本馆与大佛。回身时，让两列塔框住礼敬大厅的入口。',
  'Follow the axis from the Front Hall past four pairs of pagodas. Climb the Grand Photo Terrace to look over the Bodhi Wisdom Concourse towards the Main Hall and Big Buddha. Turn around and sight the Front Hall opening between the rows.',
];
export function museumBlocks(){
  const paving=[.82,.74,.60],granite=[.59,.56,.51],ivory=[.86,.77,.59],tile=[.48,.30,.18],sandstone=[.69,.56,.39],bronze=[.84,.64,.28],tree=[.33,.47,.31];
  const finishes=new Map([[paving,'rock'],[granite,'rock'],[sandstone,'rock'],[tile,'rock'],[tree,'foliage']]);
  const box=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid,finish:finishes.get(color)});
  const drum=(...args)=>({...box(...args),shape:'drum'});
  const deck=museumAxis.steps*museumAxis.riser,end=museumAxis.stairStart-museumAxis.steps*museumAxis.tread;
  const blocks=[{...box(0,-28,36,94,.18,[.56,.57,.39],-.2,false),limits:[-17.5,17.5,-73.8,18.4]},
    box(0,-5.5,15,45,.12,paving,-.12,false)];
  for(const z of museumAxis.rows){
    for(const side of [-1,1]){
      const x=side*7.6;
      blocks.push(box(x,z,4.15,4.15,.28,granite),box(x,z,3.48,3.48,1.52,ivory,.28));
      // Repeated body-and-eave silhouettes serve as paired wayfinding landmarks.
      for(let tier=0;tier<5;tier++){
        const width=3.87-tier*.48,base=1.8+tier*.61;
        blocks.push(box(x,z,width,width,.15,tile,base),
          box(x,z,width-.53,width-.53,.18,sandstone,base+.15),
          box(x,z,width-.84,width-.84,.28,ivory,base+.33));
      }
      blocks.push(drum(x,z,.57,.57,.38,tile,4.85),drum(x,z,.20,.20,.39,bronze,5.23));
    }
  }
  for(const x of [-7.45,7.45]){
    blocks.push(box(x,-8,.40,38,.40,granite),box(x,-8,.56,38,.12,sandstone,.40));
    for(const z of [8,-1,-10,-19,-25])blocks.push(box(x*1.62,z,.47,.50,2.61,tile),
      drum(x*1.62,z,2.48,2.37,1.32,tree,2.15));
  }
  // An open rectangular portal and broad roof give the entrance a different profile from the seated Buddha.
  for(const x of [-4.8,4.8])blocks.push(box(x,museumAxis.frontHall,5.9,2.3,2.64,ivory));
  blocks.push(box(0,museumAxis.frontHall,15.8,2.82,.37,sandstone,2.64),
    box(0,museumAxis.frontHall,16.8,3.24,.22,tile,3.01),box(0,museumAxis.frontHall,15.3,2.64,.32,ivory,3.23));
  for(let i=0;i<museumAxis.steps;i++){
    const top=(i+1)*museumAxis.riser,z=museumAxis.stairStart-(i+.5)*museumAxis.tread;
    blocks.push(box(0,z,13,museumAxis.tread,top,i%2?ivory:paving,0,false));
  }
  blocks.push(box(0,(end-73.8)/2,25,end+73.8,deck,paving,0,false));
  const z=museumAxis.mainHall;
  blocks.push(box(0,z,12.4,7.4,.45,granite,deck),box(0,z,11.7,7.0,3.2,ivory,deck+.45),
    box(0,z,12.5,7.8,.39,tile,deck+3.65),box(0,z,10.6,6.7,.68,sandstone,deck+4.04));
  // A seated figure, knees and head mark the far end, on a stepped pedestal.
  blocks.push(drum(0,z,6.2,4.95,.77,sandstone,deck+4.72),drum(0,z,5.6,4.39,.88,sandstone,deck+5.49),
    drum(0,z+.1,4.28,2.94,.91,bronze,deck+6.37),drum(0,z,2.48,1.87,1.49,bronze,deck+7.28),
    drum(0,z,2.22,1.61,1.04,bronze,deck+8.77),drum(0,z,.68,.69,.31,bronze,deck+9.81),
    drum(0,z,1.18,1.07,1.03,bronze,deck+10.12),drum(0,z,.94,.87,.42,bronze,deck+11.15),
    drum(0,z,.44,.44,.31,bronze,deck+11.57));
  return blocks;
}

export function museumDiagram(){
  const y=z=>126-(12-z)*1.66;
  const wings=museumAxis.rows.flatMap(z=>[-1,1].map(s=>'<rect x="'+(150+s*25-4)+'" y="'+(y(z)-4)+'" width="8" height="8" fill="#956f4f"/>')).join('');
  return '<rect x="136" y="'+y(museumAxis.stairStart)+'" width="28" height="60" fill="#ddcfb2"/>'+wings+
    '<path d="M128 132h15m14 0h15" stroke="#805d46" stroke-width="5"/><rect x="131" y="18" width="38" height="21" fill="#b8ad93"/>';
}
