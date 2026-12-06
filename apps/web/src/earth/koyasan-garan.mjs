// Original exterior silhouette for the public approach. The temple's guide
// identifies Konpon Daito as a two-storey pagoda. No surveyed lengths or assets.
export function koyasanGaran(){
  const gravel=[.74,.70,.61],vermilion=[.72,.20,.12],roof=[.30,.32,.31],plaster=[.88,.80,.66],stone=[.53,.52,.48];
  const finishes=new Map([[gravel,'gravel'],[stone,'rock'],[vermilion,'wood']]);
  const box=(x,z,width,depth,height,color,solid=true,base=0)=>({x,z,width,depth,height,color,solid,base,finish:finishes.get(color)});
  const towerZ=-8.9;
  const blocks=[box(3,1,25,29,.06,[.40,.51,.34],false,-.07),
    box(0,7,2.7,13,.03,gravel,false,-.03),box(0,-2,11,12,.04,gravel,false,-.04),
    box(0,towerZ,5.6,5.2,.42,stone),box(0,towerZ,4.45,4.2,1.65,plaster,true,.42)];
  // Square lower storey and exposed vermilion framework around the light infill.
  for(const x of [-2.14,-1.05,0,1.05,2.14]){
    blocks.push(box(x,towerZ+2.14,.16,.18,1.68,vermilion,true,.42));
  }
  for(const x of [-2.26,2.26])for(const dz of [-1.9,0,1.9]){
    blocks.push(box(x,towerZ+dz,.16,.18,1.68,vermilion,true,.42));
  }
  blocks.push(box(0,towerZ,4.8,4.55,.24,vermilion,true,1.96));
  function eaves(width,base){
    for(let i=0;i<5;i++)blocks.push(box(0,towerZ,width-i*.55,width-i*.55,.15,roof,true,base+.14*i));
  }
  eaves(5.9,2.2);
  blocks.push({...box(0,towerZ,3.05,3.05,1.65,vermilion,true,2.90),shape:'drum'});
  eaves(4.9,4.55);
  blocks.push(box(0,towerZ,.18,.18,1.15,roof,true,5.25));
  for(let i=0;i<4;i++)blocks.push(box(0,towerZ,.48-i*.06,.48-i*.06,.07,roof,true,5.44+i*.18));
  // Low edge stones show where the pedestrian way opens into the Garan.
  for(const x of [-1.5,1.5])blocks.push(box(x,8.5,.16,9,.13,stone));
  for(const x of [-5.7,5.7])blocks.push(box(x,-1,.25,9,.3,stone));
  // Evergreen silhouettes frame the mountain approach outside the gravel plaza.
  for(const [x,z,h] of [[-4.4,7.4,3.9],[4.7,5,4.4],[-6.3,-3.6,5.2],[6.2,-5.8,4.8],[-4.8,-10.7,5.6]]){
    blocks.push({...box(x,z,.34,.36,h,[.34,.27,.20]),finish:'wood'});
    for(let tier=0;tier<3;tier++){
      const span=2.1-tier*.45;
      blocks.push({...box(x,z,span,span,.85,[.22+tier*.035,.36+tier*.025,.27]),shape:'drum',finish:'foliage',base:h-2+tier*.73});
    }
  }
  return blocks;
}

export const koyasanCue=[
  '从公共步道向前望，伽蓝广场尽头有朱色双层根本大塔。沿浅色步道走到塔前停点，转身可循原路返回。',
  'From the public path, look ahead to the vermilion two-storey Konpon Daito beyond the Garan plaza. Follow the pale path to the pagoda forecourt, then turn back toward the entrance.',
];

export function koyasanReading(lang){
  const en=lang==='en';
  const guide=en?'Kongobu-ji visitor guide':'金刚峰寺参访导览';
  const note=en?'This outdoor route ends in front of Konpon Daito in Danjo Garan. The temple guide describes the pagoda. UNESCO lists Mount Koya within the wider Kii Mountain Range property. The digital route covers only the Garan approach.':
    '步道止于坛上伽蓝的根本大塔前庭。寺方导览介绍大塔，世界遗产档案将高野山列入更广的纪伊山地遗产范围。本段数字步道只涵盖伽蓝外部。';
  const read=en?'Read the Heart Sutra in Chinese · CBETA T08n0251 (new tab)':'阅读玄奘译《般若波罗蜜多心经》 · CBETA T08n0251（新标签页）';
  const back=en?'Optional reading selected by DharmaGate. Close the reading tab to return to this stop.':'此经由本站选作延伸阅读。关闭阅读标签页即可回到当前停点。';
  return '<aside data-koyasan-reading><p>'+note+' <a href="#source-koyasan-highlights">'+guide+'</a> · <a href="https://whc.unesco.org/en/list/1142/">UNESCO</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A0848c06">'+read+'</a></p><p>'+back+'</p></aside>';
}
