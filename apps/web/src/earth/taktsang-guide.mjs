const path='/monastery/earth/sites/DG-34';
const tourism='https://bhutan.travel/journal/editorial/why-bhutan-is-the-perfect-honeymoon-destination';
const tentative='https://whc.unesco.org/en/tentativelists/5696/';
const archive='https://www.bbs.bt/31527/';
const tibetan='https://84000.co/translation/toh21';
const chinese='https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T08/T08n0251.xml';
export const taktsangSources=[
  {id:'bt-paro-taktsang',title:'Taktsang Palphug Monastery',institution:'Bhutan Travel',kind:'visitor-guide',href:tourism},
  {id:'bt-tentative-5696',title:'Sacred Sites associated with Phajo Drugom Zhigpo and his descendants',institution:'UNESCO World Heritage Centre · Bhutan submission',kind:'institutional-inventory',href:tentative},
  {id:'bbs-guru-seybum',title:'Guru Seybum concludes at Taktshang',institution:'Bhutan Broadcasting Service',kind:'published-report',href:archive}
];
const stops=[
  {id:'cliff',title:['从帕罗谷望向崖寺','The cliff monastery above Paro Valley'],body:['不丹旅游部门以帕罗谷上方的峭壁描述塔克桑寺的位置，并讲述莲花生乘虎而至、在洞中修行的传说。读这段资料时，可分别留意可见的地貌与赋予寺名意义的宗教传统。','Bhutan Travel places the monastery on a cliff above Paro Valley and recounts the tradition of Guru Rinpoche arriving on a tigress and meditating in a cave. Read the landscape description alongside the tradition behind the name Tiger’s Nest.']},
  {id:'network',title:['名录中的 Taktshang','Finding Taktshang in the inventory'],body:['不丹向联合国教科文组织提交的预备名单将 Taktshang 列在与帕卓·竹贡·日波及其后裔有关的多处圣地之中。名录的范围跨越多个地点；本档案聚焦帕罗塔克桑寺。','Bhutan’s Tentative List submission names Taktshang among several sacred sites associated with Phajo Drugom Zhigpo and his descendants. The submission spans several places. This archive follows the monastery at Paro.']},
  {id:'gathering',title:['在虎穴寺举行过的法会','A recorded gathering at Taktshang'],body:['不丹广播电台保留了一篇关于虎穴寺 Guru Seybum 法会结束的报道。沿着报道读这座崖寺，也能看见在这里聚会修持的人。此条是历史记录；当前活动请向当地另行查询。','Bhutan Broadcasting Service records the conclusion of a Guru Seybum gathering at Taktshang. Read its account of the people who gathered at the cliff monastery. The report documents a past event.']}];
export function taktsangGuide(url,lang,link){
  const en=lang==='en', t=(zh,english)=>en?english:zh;
  const one=k=>url.searchParams.getAll(k).length===1?url.searchParams.get(k):null;
  const stop=stops.find(s=>s.id===one('landmark'))||stops[0];
  const reading=one('reading')==='T08n0251';
  const href=(s,read=false,l=lang)=>link(path,l)+'&amp;guide=taktsang&amp;landmark='+s.id+(read?'&amp;reading=T08n0251':'');
  const title=t('帕罗虎穴寺 · 崖寺、圣地名录与法会','Taktsang at Paro · Cliff, inventory and gathering');
  const nav='<nav><a data-return-archive href="'+link(path,lang,'#taktsang-guide')+'">'+t('返回虎穴寺档案','Return to the Taktsang archive')+'</a> · <a data-language href="'+href(stop,reading,en?'zh':'en')+'">'+t('English','中文')+'</a></nav>';
  const source=taktsangSources[stops.indexOf(stop)];
  const itinerary='<ol>'+stops.map(s=>'<li><a '+(s===stop?'aria-current="step" ':'')+'href="'+href(s)+'#observation">'+s.title[+en]+'</a></li>').join('')+'</ol><section id="observation" tabindex="-1"><h2>'+stop.title[+en]+'</h2><p>'+stop.body[+en]+'</p><p><a href="'+source.href+'">'+source.institution+' · '+source.title+'</a></p><a data-read-taktsang href="'+href(stop,true)+'#passage">'+t('延伸阅读：比较两种传本的《心经》咒语','Related reading: the Heart Sutra formula in two editions')+'</a></section>';
  const passage='<section id="passage" tabindex="-1"><h2>'+t('藏汉传本中的《心经》咒语','The Heart Sutra formula in Tibetan and Chinese editions')+'</h2><p>'+t('先读 84000 的藏传《心经》英译（Toh 21，第 1.15 节），再查看 CBETA 玄奘译本 T08n0251 · 0848c21，比较咒语开头的音写。这是本站选配的对读材料；上述法会报道没有记载采用这两部经本。','Read section 1.15 in 84000’s translation from the Tibetan canon (Toh 21), then find T08n0251 · 0848c21 in Xuanzang’s Chinese translation and compare how the opening sounds of the formula are written. This editorial pairing is independent of the recorded gathering.')+'</p><p><a href="'+tibetan+'" target="_blank" rel="noopener">84000 · Toh 21 §1.15</a> · <a href="'+chinese+'" target="_blank" rel="noopener">CBETA · T08n0251</a></p><p>'+t('在原句阅读器查找','In the source-line reader, search for')+' <span lang="zh-Hant">般羅揭帝般羅僧揭帝</span></p><p><a data-full-reader href="/resources/search/original/'+lang+'" target="_blank" rel="noopener">'+t('打开原句阅读器（新标签页）','Open source-line reader (new tab)')+'</a></p><a data-return-observation href="'+href(stop)+'#observation">'+t('返回：','Return to ')+stop.title[+en]+'</a></section>';
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{max-width:44rem;margin:auto;padding:1rem;background:#f5f2e9;color:#243c34;font:1.1rem/1.65 system-ui}a{color:inherit;display:inline-block;padding:.4rem 0}a:focus-visible{outline:3px solid #745328}</style></head><body><main>'+nav+'<h1>'+title+'</h1>'+(reading?passage:itinerary)+'</main></body></html>';
}
