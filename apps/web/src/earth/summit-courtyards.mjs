// An original summit blockout: axial gate, open court and hall; tea garden on
// the east branch. The four-zone map uses the same topology, not surveyed units.
export const summitZones=[
  {id:'gate',zh:'山门',en:'Gate',x:0,z:-6.7},
  {id:'court',zh:'前庭',en:'Forecourt',x:0,z:-12},
  {id:'hall',zh:'静殿',en:'Quiet hall',x:0,z:-17.5},
  {id:'tea',zh:'茶庭',en:'Tea garden',x:5,z:-12}
];
export function summitCourtBlocks(box){
  const pad=[.66,.65,.57],wall=[.52,.54,.49],roof=[.39,.42,.41],post=[.48,.43,.36];
  const g=.96,parts=[{...box(2.4,-15.6,11,9.6,1,pad,false,-.04),limits:[-7.94,14.24,-20.3,13.34]}];
  // Open south face and central aisle. Solid posts carry a raised lintel.
  for(const x of [-1.6,1.6])parts.push(box(x,-16.6,.28,.28,2.5,post,true,g),box(x,-19.1,.35,2.7,2.55,wall,true,g));
  parts.push(box(0,-19.9,3.6,.32,2.5,wall,true,g),box(0,-18.1,4.2,4.1,.34,roof,true,g+2.5));
  for(const x of [4,6])for(const z of [-13.7,-11.1])parts.push(box(x,z,.18,.18,2.1,post,true,g));
  parts.push(box(5,-12.4,2.7,3.1,.23,roof,true,g+2.1),box(5,-13.4,1.3,.4,.53,wall,true,g),
    box(5,-14.6,3.7,.25,.55,wall,true,g));
  return parts;
}
export function summitZoneNavigation(en){
  return '<fieldset id="summit-zones"><legend>'+(en?'Go to a courtyard zone':'跳转到院落区域')+'</legend>'+
    summitZones.map(z=>'<button type="button" data-summit-zone="'+z.id+'" data-x="'+z.x+'" data-z="'+z.z+'">'+(en?z.en:z.zh)+'</button>').join(' ')+
    '<p role="status" data-current-zone></p></fieldset>';
}

export function summitTextWalk(en){
  const routes={
    gate:[['court'],'穿过两根门柱进入前庭。','Pass between the gateposts to reach the forecourt.'],
    court:[['hall','tea','gate'],'继续直行可至静殿，右侧支路通往茶庭。沿来路可出山门。','Continue straight to the quiet hall or take the east branch to the tea garden. Retrace the entrance path to leave through the gate.'],
    hall:[['court'],'沿中央步道原路返回前庭。','Return to the forecourt along the central path.'],
    tea:[['court'],'沿西侧小径原路返回前庭。','Retrace the path west to the forecourt.']
  };
  const label=zone=>en?zone.en:zone.zh;
  const link=zone=>'<a href="#summit-text-'+zone.id+'">'+label(zone)+'</a>';
  const exit='<a href="#emei-region">'+(en?'Return to the mountain area diagram':'返回山体片区图')+'</a>';
  const sections=summitZones.map(zone=>{
    const [neighbors,zh,english]=routes[zone.id];
    const onward=neighbors.map(id=>link(summitZones.find(item=>item.id===id)));
    return '<section id="summit-text-'+zone.id+'" tabindex="-1"><h4>'+label(zone)+'</h4><p>'+(en?english:zh)+'</p><p>'+[...onward,exit].join(' · ')+'</p></section>';
  });
  return '<details id="summit-text-walk"><summary>'+(en?'Explore the four zones in text':'四区文字步道')+'</summary><nav aria-label="'+(en?'Select a courtyard zone':'选择院落区域')+'">'+summitZones.map(link).join(' · ')+'</nav>'+sections.join('')+'</details>';
}
