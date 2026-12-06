const sitePath='/monastery/earth/sites/DG-04';
const listing='https://whc.unesco.org/en/list/1279/';
const bilara='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/';
const stops=[
  {
    title:['台怀片区的范围','The Taihuai component'],
    text:['在遗产地图的组成部分表中找到台怀（1279-001）。DG-04 对应台怀镇目录入口。表中的参考点指向片区；从这里无法确定某座殿堂的门口、海拔或步行距离。',
      'Find Taihuai (1279-001) in the components table on the heritage map page. DG-04 opens the Taihuai town archive. The listed position locates a component. A doorway, elevation or walking distance would require a different source.'],
    source:listing+'maps/'
  },
  {
    title:['五座台顶与寺院景观','Five summits and the monastic landscape'],
    text:['联合国教科文组织的遗产说明把五个平坦的山顶和山间寺院放在同一文化景观中。读到“五台”时，观察名称所指的地形尺度，再把注意力收回台怀片区。',
      'The heritage description places the five flat summits and the monasteries within one cultural landscape. Read the name “Five Terraces” at the scale of the mountain, then return your attention to the Taihuai component.'],
    source:listing
  },
  {
    title:['对照佛光寺东大殿','Compare the East Main Hall of Foguang Temple'],
    text:['遗产说明以佛光寺东大殿为唐代木构实例。打开组成部分表，可见佛光寺单列为 1279-002。本观察点在资料中作建筑比较，未给出台怀到佛光寺的实地路线。',
      'The heritage listing identifies the East Main Hall as an example of Tang timber construction. The components table lists Foguang Temple separately as 1279-002. This stop compares the records. Travel directions from Taihuai would require separate evidence.'],
    source:listing+'maps/'
  }
];
export function wutaiGuide(url,lang,link){
  const en=lang==='en',at=Number(en),t=(zh,english)=>en?english:zh;
  const values=k=>url.searchParams.getAll(k);
  const selected=values('observation');
  const index=selected.length===1&&/^[123]$/.test(selected[0])?Number(selected[0])-1:0;
  const read=values('reading').length===1&&values('reading')[0]==='dhp81';
  const href=(i,reading=false,l=lang)=>link(sitePath,l)+'&amp;guide=taihuai&amp;observation='+(i+1)+(reading?'&amp;reading=dhp81':'');
  const stop=stops[index],section=read?t('《法句》第八十一偈','Dhammapada, verse 81'):stop.title[at];
  const heading=t('五台山 · 台怀遗产导览','Mount Wutai · Taihuai heritage guide');
  const nav='<nav><a href="'+link(sitePath,lang,'#wutai-guide')+'">'+t('返回台怀档案','Return to the Taihuai archive')+'</a> · <a href="'+href(index,read,en?'zh':'en')+'">'+t('English','中文')+'</a></nav>';
  const passage='<p>'+t('围绕山石意象选读的巴利经典。此处未登记该偈与台怀寺院仪轨的历史关联。','This Pali verse accompanies the rock imagery in the guide. A historical connection to ritual in the Taihuai temples has not been established here.')+'</p>'+
    '<blockquote lang="pi">Selo yathā ekaghano,<br>vātena na samīrati;<br>Evaṁ nindāpasaṁsāsu,<br>na samiñjanti paṇḍitā.</blockquote>'+
    (en?'<p>English translation · Bhikkhu Sujato</p><blockquote lang="en">As the wind cannot stir<br>a solid mass of rock,<br>so too blame and praise<br>do not affect the wise.</blockquote>':
      '<p>本站据巴利文译意：如同坚整的岩石不为风所动，智者面对毁誉也不动摇。</p>')+
    '<p>Dhp 81 · dhp81:1–4 · <a href="'+bilara+'root/pli/ms/sutta/kn/dhp/dhp76-89_root-pli-ms.json">'+t('固定巴利原文','Pinned Pali source')+'</a> · <a href="'+bilara+'translation/en/sujato/sutta/kn/dhp/dhp76-89_translation-en-sujato.json">'+t('Sujato 英译','Sujato translation')+'</a> · <a href="'+bilara+'LICENSE.md">CC0</a></p>'+
    '<a data-return-observation href="'+href(index)+'#observation">'+t('回到观察点：','Return to the observation: ')+stop.title[at]+'</a>';
  const guide='<p>'+t('按资料范围依次阅读三个观察点。','Read the three observations in order of geographic scope.')+'</p><ol>'+
    stops.map((s,i)=>'<li><a '+(i===index?'aria-current="step" ':'')+'href="'+href(i)+'#observation">'+s.title[at]+'</a></li>').join('')+
    '</ol><section id="observation" tabindex="-1"><h2>'+stop.title[at]+'</h2><p>'+stop.text[at]+'</p><p><a href="'+stop.source+'">'+t('联合国教科文组织世界遗产中心：查阅依据','Evidence at the UNESCO World Heritage Centre')+'</a></p>'+
    '<p><a data-read-wutai href="'+href(index,true)+'#passage">'+t('读一偈：《法句》第八十一偈','Read Dhammapada verse 81')+'</a></p></section>';
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+section+' · '+heading+'</title><style>*{box-sizing:border-box}body{margin:auto;max-width:46rem;padding:1rem;color:#203a30;background:#f5f2e9;font:1.1rem/1.65 system-ui,sans-serif}a{color:inherit;display:inline-block;padding:.4em 0}a:focus-visible{outline:3px solid #715124}blockquote{margin:1rem;border-left:3px solid #937345;padding-left:1rem}</style></head><body>'+nav+'<main><h1>'+heading+'</h1>'+
    (read?'<section id="passage" tabindex="-1"><h2>'+section+'</h2>'+passage+'</section>':guide)+'</main></body></html>';
}
