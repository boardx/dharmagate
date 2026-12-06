// Elevation bands and views are qualitative. Coordinates below are diagram layout,
// not surveyed elevations, bearings or a route connecting the three places.
export const emeiRegions=[
  {point:'baoguo',area:'foothill',band:['山麓 · 低处林缘','Foothills · lower forest edge'],short:['山麓','Foothills'],
   view:['沿浅色步道前进，在第一块金色路标向左望林缘后的上升山坡。','Follow the pale path to the first gold sign. Look left across the forest edge toward the rising hillside.']},
  {point:'wannian',area:'mid-slope',band:['山腰 · 万年寺附近林道','Mid-slope · wooded Wannian approach'],short:['山腰','Mid-slope'],
   view:['阅读两处山腰观察资料，对照较低的林缘与较高的山脊。','Read the two mid-slope observations and compare the lower forest edge with the upper ridge.']},
  {point:'huazang',area:'summit',band:['金顶 · 高处山脊','Golden Summit · upper ridge'],short:['金顶','Summit'],
   view:['沿浅色山脊步道到第二块金色路标，向右越过步台边缘，俯看近处岩脊。','Follow the pale ridge path to the second gold sign. Look right beyond the raised path and down at the near rocky ridge.']},
];

export function emeiMountainMap(point,lang,base){
  const n=lang==='en'?1:0,t=(zh,en)=>n?en:zh;
  const active=emeiRegions.find(r=>r.point===point)||emeiRegions[0];
  const locations=[[40,100],[147,65],[252,27]];
  function target(r){return base+'&amp;point='+r.point+(r.area==='mid-slope'?'&amp;area=mid-slope&amp;stop=1#observation-title':'#first-walk');}
  const markers=emeiRegions.map((r,i)=>{
    const [x,y]=locations[i];
    return '<a href="'+target(r)+'" aria-label="'+r.band[n]+'"><circle cx="'+x+'" cy="'+y+'" r="7" fill="'+(r===active?'#965b23':'#315d49')+'" stroke="white" stroke-width="2"/><text x="'+x+'" y="'+(y-12)+'" text-anchor="middle" font-size="13" fill="#203a30">'+r.short[n]+'</text></a>';
  }).join('');
  return '<figure id="emei-region" tabindex="-1" data-current-area="'+active.area+'" style="margin:1em 0"><figcaption><strong>'+t('峨眉山片区与相对高程','Mount Emei areas and relative elevation')+'</strong></figcaption>'+
    '<svg role="group" aria-label="'+t('由低至高的三处片区','Three areas from lower to higher ground')+'" viewBox="0 0 300 128" style="display:block;width:100%;max-width:32rem;background:#edf1e6"><path d="M0 117 40 100 73 94 96 81 123 77 147 65 175 72 195 51 215 47 236 30 252 27 280 47 300 42V128H0Z" fill="#b5c6ab"/>'+markers+'</svg>'+
    '<p>'+t('当前片区','Current area')+' · <strong>'+active.band[n]+'</strong>'+t('。 ','. ')+t('图中高度为相对层次。山麓和金顶各有独立样段，可直接切换；山腰收录万年寺资料。','Heights show relative elevation. Switch directly between the separate foothill and summit walks, or read the Wannian mid-slope notes.')+'</p><p>'+t('世界遗产档案记载峨眉山的垂直高差约 2,600 米，植被随高度从常绿阔叶林过渡到亚高山针叶林。','The World Heritage record describes about 2,600 metres of elevation difference on Mount Emei, with vegetation ranging from evergreen broadleaved to subalpine conifer forest.')+' <a href="https://whc.unesco.org/en/list/779/" rel="noreferrer">'+t('世界遗产中心 · 标准（x）','World Heritage Centre · criterion (x)')+'</a></p><nav>'+
    emeiRegions.map(r=>'<a data-region-target="'+r.area+'" href="'+target(r)+'">'+(r.area==='mid-slope'?t('查阅山腰资料','Read mid-slope notes'):t('直达样段','Go to walk')+' · '+r.short[n])+'</a>').join(' ')+'</nav></figure>';
}
