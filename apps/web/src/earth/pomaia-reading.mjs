const institute='Istituto Lama Tzong Khapa';
export const pomaiaSources=[
  {id:'pomaia-map',institution:'Mapcarta · OpenStreetMap contributors',title:'Istituto Lama Tzong Khapa · OSM way 175937924',kind:'community-map',href:'https://mapcarta.com/W175937924'},
  {id:'pomaia-contact',institution:institute,title:'Contact · Pomaia',kind:'institutional-overview',href:'https://www.iltk.org/en/contatti/'},
  {id:'pomaia-visit',institution:institute,title:'Plan your visit',kind:'visitor-guide',href:'https://www.iltk.org/en/come-arrivare/'},
  {id:'pomaia-tour',institution:institute,title:'Tours and visits',kind:'visitor-guide',href:'https://www.iltk.org/en/tour-e-visite-scolastiche/'},
  {id:'pomaia-retreat',institution:institute,title:'Ritiro di meditazione sul Sutra del Cuore',kind:'institutional-overview',href:'https://www.iltk.org/en/attivita/ritiro-di-meditazione-sul-sutra-del-cuore-3/'}
];
export const pomaiaIntro={sourceId:'pomaia-contact',zh:'宗喀巴喇嘛学院坐落于意大利托斯卡纳大区圣卢切市镇波马亚村，地址为 Via Poggiberna 15。地图标出社区地图所绘的学院建筑。',en:'The Lama Tzong Khapa Institute is at Via Poggiberna 15 in Pomaia, a village in Santa Luce, Tuscany. The map pin locates the institute building mapped by OpenStreetMap contributors.'};
export const pomaiaExcerpt='是諸法空相，不生不滅，不垢不淨，不增不減。';
export function pomaiaGuide(t,href){
  return `<section id="pomaia-guide" tabindex="-1"><h2>${t('波马亚 · 从庭院到禅堂','Pomaia · From courtyard to meditation hall')}</h2>
<nav><a href="#pomaia-courtyard">${t('主庭院与纪念塔','The courtyard and stupa')}</a> · <a href="#pomaia-hall">${t('禅堂与《心经》','The gompa and the Heart Sutra')}</a></nav>
<section id="pomaia-courtyard" tabindex="-1"><h3>${t('访客在何处集合','Where visitors gather')}</h3>
<p>${t('学院把主庭院接待处前方列为导览集合处，并在耶喜喇嘛纪念塔附近安排问答。这给了我们两种观察角度：庭院是会合的地方，纪念塔是讲述学院传承的停点。','The institute lists the reception in the main courtyard as its tour meeting point and holds a question session near Lama Yeshe’s stupa. The courtyard welcomes a group, while the stupa gives visitors a place to ask about the institute’s lineage.')} <a href="#source-pomaia-tour">${t('学院的导览说明','Institute tour notes')}</a></p>
<p>${t('联系页与来访页给出的驾车坐标不同。这里采用社区地图的建筑点，无法据此确定车行入口。','The contact and visit pages give different driving coordinates. This guide uses the community-mapped building point. For the driving entrance, consult reception.')} <a href="#source-pomaia-map">OpenStreetMap</a> · <a href="#source-pomaia-contact">${t('联系页','Contact')}</a> · <a href="#source-pomaia-visit">${t('来访页','Plan your visit')}</a></p>
<a href="#pomaia-hall">${t('走向禅堂','Continue to the gompa')}</a></section>
<section id="pomaia-hall" tabindex="-1"><h3>${t('主禅堂与学习传统','The main gompa and the study programme')}</h3><p>${t('学院的来访资料列有主禅堂，课程档案另载《心经》禅修。这里选读玄奘汉译中的三组对句；课程采用的具体经本仍待核实。','The main gompa appears in the institute’s visitor guide. A separate course record describes a retreat on the Heart Sutra. Read three paired expressions from Xuanzang’s Chinese translation. The edition used at the retreat remains unverified.')} <a href="#source-pomaia-retreat">${t('学院《心经》课程','Institute Heart Sutra course')}</a></p>
<a data-pomaia-read href="${href}">${t('读“是诸法空相”','Read the passage on emptiness')}</a></section><a href="#site-title">${t('返回学院档案','Return to the institute archive')}</a></section>`;
}
export function pomaiaPassage(t,back){
  return `<article><h2 id="pomaia-reading" tabindex="-1">${t('《般若波罗蜜多心经》· 三组对句','Three paired expressions in the Heart Sutra')}</h2>
<p>CBETA · T08n0251 · 0848c09–0848c10</p><blockquote lang="lzh">${pomaiaExcerpt}</blockquote>
<p>${t('这句以“空相”为题，连续并列“生灭”“垢净”“增减”。朗读时可用三次“不……不……”辨认句子的结构。','Listen for three pairs in the Chinese text: arising and ceasing, defilement and purity, increase and decrease. Each pair repeats 不, a negation, before both terms.')}</p>
<p><a href="https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T08/T08n0251.xml" target="_blank" rel="noopener">${t('核对 CBETA 固定经本','Check the pinned CBETA edition')}</a> · <a href="https://www.cbeta.org/copyright.php">CBETA · ${t('使用条件','Terms')}</a></p>
<a data-pomaia-return href="${back}#pomaia-hall">${t('返回禅堂观察点','Return to the gompa stop')}</a></article>`;
}
