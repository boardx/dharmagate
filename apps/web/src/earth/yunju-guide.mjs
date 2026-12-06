const association='https://www.jxsfjxh.cn/a/1626119085310566401';
const monastery='https://yjsfj.pusa123.com/pusa/xlzr/';
const revision='c336b29972190d39ebbf758c6044b260b6b7d2dc';
const files='https://github.com/suttacentral/bilara-data/blob/'+revision+'/';
const path='/monastery/earth/sites/DG-12';
export const yunjuSources=[
  {id:'yunju-provincial-association',institution:'江西省佛教协会',title:'云居山真如禅寺',kind:'institutional-overview',href:association},
  {id:'yunju-temple-landmarks',institution:'云居山真如禅寺',title:'巡礼真如',kind:'monastery-official',href:monastery},
  {id:'yunju-dila',institution:'法鼓文理學院 · Dharma Drum Institute of Liberal Arts',kind:'institutional-inventory',
    title:'雲居寺（真如寺）· Yunju / Zhenru Temple · PL18914 · 寺址参考点 / temple reference point',
    href:'https://authority.dila.edu.tw/place/search.php?code=PL000000018914'}
];
const stops=[
  {id:'gate',name:['赵州关','Zhaozhou Pass'],source:monastery,
    note:['从名字看山门之外的记忆。寺方把赵州关的名称与赵州禅师来访的传统相连，并记载石壁上刻有“赵州关”三字。把这段记述和石刻辨开来读：前者讲来历，后者标识地点。',
      'The temple links the name of Zhaozhou Pass to a traditional account of a Chan master’s visit. It also records three characters cut into a rock face. The story explains the name; the inscription identifies the place.']},
  {id:'lake',name:['明月湖','Mingyue Lake'],source:monastery,
    note:['寺方以满月形容湖面，并写到湖与寺门相对。把湖和门当作一对观察对象：在山中地形围合的“莲花城”内，水面为认识寺院环境提供了一个参照。',
      'The temple describes the lake as round like a full moon and facing the temple entrance. Read the water and the gate together to understand the setting within a level basin surrounded by peaks, known as “Lotus City.”']},
  {id:'farm',name:['农禅与冬参夏学','Farm work and seasonal study'],source:association,
    note:['江西省佛教协会将近现代真如禅寺的重兴与虚云长老联系起来，记述了“农禅并重、冬参夏学”的家风。此处把耕作作为寺院生活来读；资料没有给出可供访客行走的田界或当日作务时间。',
      'The Jiangxi Buddhist Association connects the temple’s modern revival with the elder Xuyun. Its account pairs farm work with Chan practice and describes winter practice and summer study. It does not specify field boundaries or a visitor timetable.']}
];
export function yunjuGuide(url,lang,link){
  const en=lang==='en',at=Number(en),t=(zh,english)=>en?english:zh;
  const one=key=>url.searchParams.getAll(key).length===1?url.searchParams.get(key):null;
  const stop=stops.find(s=>s.id===one('landmark'))||stops[0],reading=one('reading')==='sn7.11';
  const href=(selected,read=false,l=lang)=>link(path,l)+'&amp;guide=yunju&amp;landmark='+selected.id+(read?'&amp;reading=sn7.11':'');
  const back='<a data-yunju-return href="'+href(stop)+'#observation">'+t('返回观察点：','Return to the observation: ')+stop.name[at]+'</a>';
  const verse='<section id="passage" tabindex="-1"><h2>'+t('婆罗豆婆遮耕者：耕作的譬喻','The farmer Bhāradvāja: a farming simile')+'</h2><p>SN 7.11 · sn7.11:4.1–4.2</p>'+
    '<blockquote lang="pi">Saddhā bījaṁ tapo vuṭṭhi,<br>paññā me yuganaṅgalaṁ;</blockquote>'+
    (en?'<p>English · Bhikkhu Sujato</p><blockquote>Faith is my seed, fervor my rain,<br>and wisdom is my yoke and plough.</blockquote>':
      '<p>本站据巴利文译意：信是种子，热忱如雨，智慧是我的轭与犁。</p>')+
    '<p>'+t('经文借耕作回答耕者。本导览因农禅主题选读此段；两份云居山史料均未将其列为寺院传授的经本。',
      'The verse answers a farmer through farming imagery. It accompanies the farm-work theme here. Neither Yunju source identifies it as a text taught at this temple.')+'</p>'+
    '<p><a href="'+files+'root/pli/ms/sutta/sn/sn7/sn7.11_root-pli-ms.json">'+t('固定巴利原文','Pinned Pali source')+'</a> · <a href="'+files+'translation/en/sujato/sutta/sn/sn7/sn7.11_translation-en-sujato.json">'+t('Sujato 英译','Sujato translation')+'</a> · <a href="'+files+'LICENSE.md">CC0</a></p>'+back+'</section>';
  const observation='<p>'+t('三站按主题编排。可从关、湖、农禅传统的关系认识真如禅寺，现场道路与建筑尺度仍待核实。','These three stops explore the pass, the lake and farm work around Zhenru Temple. On-site paths and building dimensions remain unverified.')+'</p><ol>'+
    stops.map(s=>'<li><a '+(s===stop?'aria-current="step" ':'')+'href="'+href(s)+'#observation">'+s.name[at]+'</a></li>').join('')+'</ol>'+
    '<section id="observation" tabindex="-1"><h2>'+stop.name[at]+'</h2><p>'+stop.note[at]+'</p><p><a href="'+stop.source+'">'+(stop.source===association?t('江西省佛教协会的寺史','Temple history at the Jiangxi Buddhist Association'):t('寺方《巡礼真如》','The temple’s landmark guide'))+'</a></p>'+
    '<a data-yunju-read href="'+href(stop,true)+'#passage">'+t('选读 SN 7.11：种子、雨与犁','Read SN 7.11: seed, rain and plough')+'</a></section>';
  const title=t('云居山真如禅寺 · 关、湖与农禅','Zhenru Temple on Mount Yunju · Pass, lake and farm work');
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>*{box-sizing:border-box}body{max-width:46rem;margin:auto;padding:1rem;color:#203a30;background:#f5f2e9;font:1.1rem/1.65 system-ui,sans-serif}a{display:inline-block;color:inherit;padding:.4rem 0}a:focus-visible{outline:3px solid #725426}blockquote{margin:1rem;border-left:3px solid #937345;padding-left:1rem}</style></head><body><main><nav><a href="'+link(path,lang,'#yunju-guide')+'">'+t('返回真如禅寺档案','Return to the Zhenru Temple archive')+'</a> · <a href="'+href(stop,reading,en?'zh':'en')+'">'+t('English','中文')+'</a></nav><h1>'+title+'</h1>'+(reading?verse:observation)+'</main></body></html>';
}
