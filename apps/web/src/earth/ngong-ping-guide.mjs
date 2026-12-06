const path='/monastery/earth/sites/DG-22';
const temple='https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Po+Lin+Monastery+and+The+Big+Buddha';
const columns='https://www.tourism.gov.hk/wisdompath/en/index.html';
const edition='https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T08/T08n0251.xml';
export const ngongPingSources=[
  {id:'hk-polin-mukyue',institution:'香港民政事务总署 · Home Affairs Department',title:'Po Lin Monastery and The Big Buddha',kind:'visitor-guide',href:temple},
  {id:'hk-wisdom-columns',institution:'香港旅游事务署 · Tourism Commission',title:'The Wisdom Path',kind:'institutional-overview',href:columns}
];
const observations=[
  {id:'halls',title:['宝莲禅寺的殿堂序列','The halls of Po Lin Monastery'],source:temple,
    body:['香港政府的地区导览从山门说起，依次列出韦驮殿、大雄宝殿与万佛宝殿。读这一站时，沿殿名理解寺院中轴，辨别寺门内的礼佛空间。',
      'The district guide begins at the mountain gate, then names the Hall of Skanda Bodhisattva, the Main Shrine Hall and the Grand Hall of Ten Thousand Buddhas. Follow the sequence of names to read the monastery’s central axis.']},
  {id:'buddha',title:['木鱼峰上的天坛大佛','The Big Buddha on Mount Muk Yue'],source:temple,
    body:['天坛大佛坐落在寺院前方的木鱼峰上。把视线从殿堂移向峰顶，就能区分寺内的建筑序列与山上的独立地标。本导览没有记录台阶落差或现场通行情况。',
      'The Tian Tan Buddha sits on Mount Muk Yue in front of the monastery. The shift from the halls to the summit distinguishes the temple axis from a hilltop landmark. Step heights and current access conditions have not been surveyed here.']},
  {id:'columns',title:['昂坪心经简林','The Wisdom Path at Ngong Ping'],source:columns,
    body:['凤凰山山麓的心经简林，将饶宗颐的《心经》书法刻在木柱上。旅游事务署说明，最高处一柱留白，以表现“空”。读到这里，可以比较山坡上的书写布局与书页上的经行。',
      'At the foot of Lantau Peak, the Wisdom Path sets Jao Tsung-I’s calligraphy of the Heart Sutra on timber columns. The Tourism Commission explains that the highest column was left blank to suggest emptiness. Compare the arrangement on the slope with a line on a page.']}
];
export function ngongPingGuide(url,lang,link){
  const en=lang==='en',at=Number(en),t=(zh,english)=>en?english:zh;
  const one=key=>url.searchParams.getAll(key).length===1?url.searchParams.get(key):null;
  const stop=observations.find(s=>s.id===one('landmark'))||observations[0],reading=one('reading')==='T08n0251';
  const href=(s,read=false,l=lang)=>link(path,l)+'&amp;guide=ngong-ping&amp;landmark='+s.id+(read?'&amp;reading=T08n0251':'');
  const title=t('昂坪 · 从寺院殿堂到心经简林','Ngong Ping · From monastery halls to the Wisdom Path');
  const nav='<nav><a data-return-archive href="'+link(path,lang,'#ngong-ping-guide')+'">'+t('返回宝莲禅寺与昂坪档案','Return to the Po Lin and Ngong Ping archive')+'</a> · <a data-language href="'+href(stop,reading,en?'zh':'en')+'">'+t('English','中文')+'</a></nav>';
  const passage='<section id="passage" tabindex="-1"><h2>'+t('对读玄奘译《般若波罗蜜多心经》','Read a source line from Xuanzang’s Heart Sutra')+'</h2><p>T08n0251 · 0848c08</p>'+
    '<p>'+t('参读本为《大正藏》玄奘译本。木柱展出的是饶宗颐的书法；此处的行号属于经本，不能用来推定哪一根柱子刻有这句。',
      'The reference line belongs to Xuanzang’s Chinese translation in the Taishō edition. The columns exhibit Jao Tsung-I’s calligraphy. The edition’s line number does not identify a particular column.')+'</p>'+
    '<p>'+t('在原句阅读器输入','In the source-line reader, search for')+' <span lang="zh-Hant">色即是空空即是色</span>。</p>'+
    '<p><a data-full-reader href="/resources/search/original/'+lang+'" target="_blank" rel="noopener">'+t('打开原句阅读器（新标签页）','Open the source-line reader (new tab)')+'</a> · <a href="'+edition+'" target="_blank" rel="noopener">'+t('核对 CBETA 固定版本','Check the pinned CBETA edition')+'</a></p>'+
    '<a data-return-observation href="'+href(stop)+'#observation">'+t('回到观察点：','Return to the observation: ')+stop.title[at]+'</a></section>';
  const guide='<p>'+t('在资料中比较三个地点：寺院中轴、寺前山峰与凤凰山山麓的木刻。三站为文字参访顺序。','Compare the monastery axis, the hill in front of it and the timber installation at the foot of Lantau Peak. The three stops form a reading itinerary.')+'</p><ol>'+
    observations.map(s=>'<li><a '+(s===stop?'aria-current="step" ':'')+'href="'+href(s)+'#observation">'+s.title[at]+'</a></li>').join('')+'</ol>'+
    '<section id="observation" tabindex="-1"><h2>'+stop.title[at]+'</h2><p>'+stop.body[at]+'</p><p><a href="'+stop.source+'">'+(stop.source===columns?t('香港旅游事务署 · 心经简林','Hong Kong Tourism Commission · The Wisdom Path'):t('香港民政事务总署 · 宝莲禅寺及天坛大佛','Hong Kong Home Affairs Department · Po Lin and the Big Buddha'))+'</a></p>'+
    '<a data-read-ngong href="'+href(stop,true)+'#passage">'+t('对读《心经》原行','Compare the Heart Sutra source line')+'</a></section>';
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>*{box-sizing:border-box}body{max-width:46rem;margin:auto;padding:1rem;color:#203a30;background:#f5f2e9;font:1.1rem/1.65 system-ui,sans-serif}a{color:inherit;display:inline-block;padding:.4rem 0}a:focus-visible{outline:3px solid #725426}</style></head><body><main>'+nav+'<h1>'+title+'</h1>'+(reading?passage:guide)+'</main></body></html>';
}
