const centre='https://plumvillage.org/practice-centre/plum-village-monastery/';
export const plumVisitor='https://plumvillage.org/retreats/visiting-us';
export const lowerHamletCue=[
  '从浅色田间路沿进入，经过两侧田垄。脚下转为深色落叶土时，向左看林边的长凳，在路旁停步。',
  'Follow the pale field margin between the planted rows. When the surface turns to darker leaf litter, look left for the bench at the woodland edge and pause beside the path.',
];
export function hamletMap(lang){
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  const nodes=[['upper',238,30,t('上村','Upper Hamlet'),'Thénac'],['lower',181,77,t('下村','Lower Hamlet'),'Loubès-Bernac'],['new',46,103,t('新村','New Hamlet'),'Dieulivol']];
  return '<section id="hamlet-map" tabindex="-1"><h3>'+t('法国梅村 · 三村关系图','Plum Village France · three-hamlet map')+'</h3>'+
    '<svg viewBox="0 0 310 145" role="group" aria-label="'+t('三村关系示意图，不按比例','Relationship between the hamlets, not to scale')+'" style="display:block;width:100%;max-width:32rem;background:#e8eddf"><path d="M46 103L181 77 238 30" fill="none" stroke="#65795c" stroke-width="2" stroke-dasharray="4 3"/>'+
    nodes.map(([id,x,y,label,commune])=>'<a href="'+(id==='lower'?'#lower-hamlet-walk':centre+id+'-hamlet')+'"><circle fill="'+(id==='lower'?'#986233':'#345944')+'" cx="'+x+'" cy="'+y+'" r="6"/><text text-anchor="middle" x="'+x+'" y="'+(y-9)+'" font-size="12" style="paint-order:stroke;stroke:#e8eddf;stroke-width:3" fill="#21382b">'+label+'</text><text text-anchor="middle" x="'+x+'" y="'+(y+19)+'" font-size="10" fill="#314d3d">'+commune+'</text></a>').join('')+
    '</svg><p>'+t('数字步道设在下村，含田边与林边两个停点。上村和新村可查阅各自的寺方地点页。','The digital walk covers two stops at Lower Hamlet, from the field margin to the woodland edge. Upper and New Hamlets have separate official visitor pages.')+'</p><p>'+t('官网记载新村和下村相距约 18 公里。英国梅村手册记载下村至上村的路线约 3.1 公里。图示只表示三村关系。','Plum Village places New and Lower Hamlets about 18 km apart. The UK practice manual describes a 3.1 km route from Lower to Upper Hamlet. This diagram shows their relationship.')+
    ' <a href="https://plumvillage.org/about/plum-village/hamlet">'+t('三村官方资料','Official hamlet guide')+'</a> · <a href="https://plumvillage.uk/wp-content/uploads/2020/11/Manual-of-Practice-Section-5-iv.pdf">'+t('手册 · 第 12 页','Practice manual · page 12')+'</a></p><nav>'+
    '<a data-enter-lower href="#lower-hamlet-walk">'+t('进入下村田间步道','Enter the Lower Hamlet field path')+'</a> <a href="'+centre+'upper-hamlet">'+t('上村 · 官方地点页','Upper Hamlet · official site page')+'</a> <a href="'+centre+'new-hamlet">'+t('新村 · 官方地点页','New Hamlet · official site page')+'</a> <a data-plum-visitor href="'+plumVisitor+'">'+t('梅村官方访客入口','Official Plum Village visitor information')+'</a></nav></section>';
}

export function lowerHamletBlocks(){
  const grass=[.50,.58,.33],wood=[.44,.32,.21],earth=[.48,.37,.26],litter=[.50,.41,.27];
  const finishes=new Map([[grass,'foliage'],[wood,'wood'],[earth,'gravel'],[litter,'foliage']]);
  const box=(x,z,width,depth,height,color,solid=true,base=0)=>({x,z,width,depth,height,color,solid,base,finish:finishes.get(color)});
  const blocks=[box(2,1,25,29,.05,grass,false,-.08),
    box(0,7,2.5,12,.04,[.79,.70,.51],false,-.04),
    box(0,-3,2.5,8,.04,litter,false,-.04),
    box(-2.18,-4.3,2.45,2.3,.04,litter,false,-.04),
    box(-3.1,-4.25,.72,1.55,.12,wood,true,.38),
    box(-3.39,-4.25,.11,1.55,.24,wood,true,.66),
    ...[-4.85,-3.65].flatMap(z=>[box(-3.38,z,.12,.14,.70,wood),box(-2.84,z,.12,.14,.38,wood)])];
  for(const x of [-4.9,5.1]){
    blocks.push(box(x,6,5.7,11,.08,earth,false,-.08));
    for(const z of [1,3,5,7,9,11]){
      blocks.push({...box(x,z,5.3,.43,.19,[.56,.63,.32]),finish:'foliage'});
    }
  }
  for(const [x,z,h] of [[-3.7,-1.7,2.9],[-4.5,-5.6,3.1],[-2.1,-8.2,2.7],[3.8,-3,2.8],[4.8,-6.8,3.1],[1.1,-9.7,2.8]]){
    blocks.push(box(x,z,.36,.38,h,wood),{...box(x,z,2.25,2.05,1.0,[.33,.46,.29],true,h-.72),shape:'drum',finish:'foliage'},
      {...box(x,z,1.62,1.55,.65,[.40,.51,.32],true,h+.28),shape:'drum',finish:'foliage'});
  }
  for(const [x,z] of [[-.8,.8],[.66,.3],[.22,-1.25],[-.65,-1.7],[.76,-2.4],[-.48,-4.9],[.86,-5.8]]){
    blocks.push(box(x,z,.21,.11,.008,[.61,.51,.30],false));
  }
  for(const z of [6,-4])blocks.push(box(1.6,z,.16,.16,1.5,wood),
    box(1.6,z,.85,.12,.36,[.90,.72,.32],true,1.18));
  return blocks;
}

export function lowerHamletReading(lang,index){
  const en=lang==='en';
  const stops=[
    {line:'0848c07',source:centre+'lower-hamlet',label:en?'Lower Hamlet · Cam Lộ Temple':'下村 · 甘露寺寺方资料',
     note:en?'The Lower Hamlet site identifies Cam Lộ Temple in Loubès-Bernac. The field rows and path here are an original digital scene.':'下村寺方地点页将甘露寺列在 Loubès-Bernac。本段田垄与小径为原创数字场景。'},
    {line:'0848c15',source:plumVisitor,label:en?'Plum Village visitor information':'梅村寺方参访须知',
     note:en?'Pause at the woodland edge. Consult the monastery’s visitor information for registration and available dates.':'在林边停步。实际来访的登记方式与可选日期请查寺方参访须知。'}
  ];
  const stop=stops[index];if(!stop)return '';
  return '<aside data-lower-reading><p>'+stop.note+' <a rel="noreferrer" href="'+stop.source+'">'+stop.label+'</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A'+stop.line+'">'+
    (en?'Independent reading · Xuanzang’s Chinese Heart Sutra':'自选阅读 · 玄奘译《般若波羅蜜多心經》')+' · CBETA '+stop.line+(en?' (new tab)':'（新标签页）')+
    '</a></p><p>'+(en?'DharmaGate selected this passage for optional reading. Close the reading tab to resume at this stop.':'本段由达摩之门选作延伸阅读。关闭阅读标签页即可回到原停点。')+'</p></aside>';
}
