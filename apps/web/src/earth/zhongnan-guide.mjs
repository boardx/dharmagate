export const zhongnanSources = [
  {id:'xian-caotang-tower',institution:'西安市文物局',title:'西安市秦岭生态环境保护区范围内国家、省级文物保护单位名单 · 鸠摩罗什舍利塔',kind:'heritage-record',
   href:'https://wwj.xa.gov.cn/xxgk/wbxx/61a43e9bf8fd1c0bdc700bfa.html'},
  {id:'shaanxi-caotang',institution:'陕西省地方志编纂委员会',title:'陕西省志 · 建设志 · 草堂寺与鸠摩罗什舍利塔',kind:'heritage-record',
   href:'https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsz/szdylpdf/201404/P020240923623109161543.pdf'},
  {id:'xian-jingye',institution:'西安市地方志办公室',title:'净业寺',kind:'heritage-record',
   href:'https://xadfz.xa.gov.cn/xadq/rwxa/1906886627418488834.html'}
];

const temples = [
  {id:'caotang',names:['草堂寺 · 鸠摩罗什舍利塔','Caotang Temple · Kumārajīva reliquary pagoda'],
   guide:['从草堂镇的草堂寺开始。西安市文物局将寺内鸠摩罗什舍利塔列为唐代建筑，省志将此地与后秦时期的译经传统相连。塔的年代与译经活动的年代不同。',
      'Start at Caotang Temple in Caotang town. Xi’an lists the pagoda commemorating Kumārajīva as a Tang monument. The provincial gazetteer connects the place with the earlier Later Qin translation tradition.'],
   sources:[0,1],title:'摩訶般若波羅蜜大明呪經',locator:'T08n0250 · 0847c09–0847c11',
   quote:'觀世音菩薩行深般若波羅蜜時，照見五陰空，度一切苦厄。',
   note:['此短本卷首传统译署为鸠摩罗什。可以对读译署与开篇用语；这一署名本身不能证明本卷在草堂寺译成。',
         'The opening attribution in this short witness names Kumārajīva. Compare the attribution with the wording of the opening. The place where this particular text was translated remains unverified.'],
   edition:'CBETA',url:'https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T08/T08n0250.xml#L87-L89'},
  {id:'jingye',names:['净业寺 · 沣峪口','Jingye Temple · Fengyu Pass'],
   guide:['净业寺在长安区滦镇沣峪口内。西安市地方志记载道宣居此著述，后世视其为律宗祖庭。由此可从律学著述理解这座山寺。',
          'Jingye Temple lies inside Fengyu Pass in Luanzhen, Chang’an District. The city gazetteer records Daoxuan’s residence and writing here and identifies the temple with the Chinese Vinaya tradition.'],
   sources:[2],title:'四分律刪繁補闕行事鈔序',locator:'T1804 · 40.0001a05–07',
   quote:'夫戒徳難思。冠超衆象。',
   note:['道宣在序文开头谈戒德。此本卷首署“京兆崇義寺沙門釋道宣撰述”，应将著者与净业寺的关系和卷首所署寺名分开阅读。',
         'The preface opens by considering the virtue of discipline. Its byline names Daoxuan of Chongyi Temple in Jingzhao. Read that affiliation alongside the separate record of his residence at Jingye.'],
   edition:'SAT',url:'https://21dzk.l.u-tokyo.ac.jp/SAT/ddb-sat2.php?mode=detail&amp;useid=1804_%2C40%2C0001'}
];

export function zhongnanStop(url,parameter='visit') {
  const entries=url.searchParams.getAll(parameter);
  return entries.length===1 ? temples.find(t=>t.id===entries[0]) : null;
}

export function zhongnanGuide(en,base) {
  const i=Number(en);
  return '<section><h2 id="zhongnan-guide" tabindex="-1">'+(en?'Two temples in the northern Zhongnan foothills':'终南山北麓两寺')+'</h2><p>'+
    (en?'Choose a temple to explore its pagoda model, heritage records and related text. Gate coordinates, measured paths between them and current access conditions await verification.':'任选一寺，可观察塔形、查阅文保资料和对读经文。两寺山门坐标、寺间步道测绘与当日开放条件待核。')+'</p>'+
    temples.map(t=>'<section><h3 id="zhongnan-'+t.id+'" tabindex="-1">'+t.names[i]+'</h3><p>'+t.guide[i]+'</p><p>'+
      t.sources.map(index=>'<a href="#source-'+zhongnanSources[index].id+'">'+zhongnanSources[index].institution+'</a>').join(' · ')+
      '</p><a data-tower-quick="'+t.id+'" href="'+base+'&amp;visit='+t.id+'&amp;tower=0w#tower-scene">'+(en?'Explore the pagoda model':'观察舍利塔构件模型')+'</a> · <a data-zhongnan-visit="'+t.id+'" href="'+base+'&amp;visit='+t.id+'#zhongnan-stop">'+(en?'Visit this observation':'进入此观察点')+'</a> · <a data-zhongnan-read="'+t.id+'" href="'+base+'&amp;reading='+t.id+'#zhongnan-reading">'+(en?'Read the related passage':'对读相关原文')+' · '+t.edition+'</a></section>').join('')+'</section>';
}

export function zhongnanVisit(t,en,base){
  const i=Number(en),other=temples.find(place=>place!==t);
  const route=id=>base+'&amp;visit='+id+'#zhongnan-stop';
  const sources=t.sources.map(index=>{
    const s=zhongnanSources[index];
    return '<li><a href="'+s.href+'">'+s.institution+' · '+s.title+'</a></li>';
  }).join('');
  const observation=t.id==='caotang'?
    '<p>'+(en?'The protection list distinguishes the nationally listed Tang pagoda from the provincial designation of Caotang Temple. The provincial gazetteer places the temple at the northern foot of Guifeng Mountain and describes an octagonal stone pagoda 2.33 metres high (Construction Gazetteer, p. 126). The 2015 photograph shows the entrance.':'文保名录分别记录了全国重点文物保护单位唐代舍利塔和省级文物保护单位草堂寺。《陕西省志·建设志》第 126 页将寺址记在圭峰山北麓，记载舍利塔为八角形石塔，通高 2.33 米。寺门照片拍摄于 2015 年。')+'</p>'+
    '<p><a data-zhongnan-photo href="https://commons.wikimedia.org/w/index.php?title=File:Caotang_Temple.JPG&amp;oldid=1113010422">'+(en?'View the gate photograph':'查看寺门照片')+'</a> · Acstar · 2015-02-22 · <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>':
    '<p>'+(en?'The city gazetteer locates Jingye inside Fengyu Pass. Shaanxi Normal University links the temple to the Nanshan Vinaya tradition.':'西安市地方志将净业寺定位在沣峪口内；陕西师范大学的资料将它与南山律宗联系起来。')+'</p>'+
    '<p><a data-zhongnan-institution href="https://crs.snnu.edu.cn/info/1067/2129.htm">'+(en?'Shaanxi Normal University · Jingye Temple and the Vinaya tradition':'陕西师范大学 · 律宗祖庭——净业寺')+'</a></p>';
  return '<article><h2 id="zhongnan-stop" tabindex="-1">'+t.names[i]+'</h2><p>'+t.guide[i]+'</p>'+observation+
    '<p><a data-tower-entry href="'+base+'&amp;visit='+t.id+'&amp;tower=0w#tower-scene">'+(en?'Explore the pagoda model':'观察舍利塔构件模型')+'</a></p>'+
    '<p><a data-zhongnan-read="'+t.id+'" href="'+base+'&amp;visit='+t.id+'&amp;reading='+t.id+'#zhongnan-reading">'+(en?'Read the related passage':'对读相关原文')+' · '+t.locator+'</a></p>'+
    '<h3>'+(en?'Heritage records':'遗产与地方志记录')+'</h3><ul>'+sources+'</ul><p>'+(en?'The two text observations cover separate places. Gate coordinates, a measured connecting route and current visitor access await verification.':'两个文字观察点分别对应两处寺院。山门坐标、寺间实测线路及当日开放情况待核。')+'</p>'+
    '<nav><a data-zhongnan-next href="'+route(other.id)+'">'+(en?'Visit ':'参访')+other.names[i]+'</a> <a data-zhongnan-overview href="'+base+'#zhongnan-guide">'+(en?'Return to the two-temple overview':'返回两寺总览')+'</a></nav></article>';
}

export function zhongnanPassage(t,en,base,fromVisit=false,tower=null) {
  const i=Number(en);
  return '<article><h2 id="zhongnan-reading" tabindex="-1" lang="lzh">'+t.title+'</h2><p>'+t.edition+' · '+t.locator+'</p><blockquote lang="lzh">'+t.quote+
    '</blockquote><p>'+t.note[i]+'</p><p><a href="'+t.url+'">'+(en?'Check the source edition':'核对来源版本')+'</a></p><a data-zhongnan-return href="'+base+(fromVisit?'&amp;visit='+t.id+(tower?'&amp;tower='+tower+'#tower-scene':'#zhongnan-stop'):'#zhongnan-'+t.id)+'">'+
    (en?'Return to ':'返回')+t.names[i]+'</a></article>';
}

export const zhongnanReading=url=>zhongnanStop(url,'reading');
