const temple = 'https://www.fgs.org.tw/en/templetour/Index/6';
const museum = 'https://www.fgsbmc.org.tw/en/about-origin.aspx';
const manuscripts = 'https://www.fgsbmc.org.tw/en/activity.aspx?serno=233';
const cbeta = 'https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T08/T08n0251.xml#L149-L150';

export function museumVisit(tr, readHref) {
  return '<section><h2 id="fgs-guide" tabindex="-1">'+tr('佛光山寺与佛陀纪念馆','The monastery and the Buddha Museum')+'</h2>'+
    '<h3>'+tr('佛光山寺 · 大雄宝殿','Fo Guang Shan Monastery · Main Shrine')+'</h3><p>'+
    tr('寺方介绍，大雄宝殿以释迦牟尼佛居中，两侧供奉药师佛与阿弥陀佛。此处提供殿堂文字导览。',
       'The monastery describes Śākyamuni at the center of its Main Shrine, flanked by the Medicine Buddha and Amitābha. This section is a text guide to the shrine.')+
    ' <a href="'+temple+'">'+tr('寺方大雄宝殿导览','Monastery guide to the Main Shrine')+'</a></p>'+
    '<h3>'+tr('佛陀纪念馆 · 成佛大道','Buddha Museum · central avenue')+'</h3><p>'+
    tr('地球参考点标在纪念馆。原创步行示意从礼敬大厅沿四对塔到大照台，远望本馆和大佛。寺院内部、展厅和两地间的实地路线仍待测绘。',
       'The map reference point marks the museum. The interpreted walk follows the four pairs of pagodas from the Front Hall to the Grand Photo Terrace, looking towards the Main Hall and the Big Buddha. The monastery interiors, exhibition rooms and crossing between the two sites await survey.')+
    ' <a href="'+museum+'">'+tr('纪念馆建筑资料','Museum architecture')+'</a></p><a href="#first-walk">'+tr('进入纪念馆中轴步行示意','Enter the museum avenue walk')+'</a> · <a data-fgs-read href="'+readHref+'">'+tr('读《心经》开篇','Read the opening of the Heart Sutra')+'</a></section>';
}

export function museumPassage(tr, back, observation) {
  return '<article><h2 tabindex="-1" id="fgs-reading">'+tr('《般若波罗蜜多心经》开篇','Opening of the Heart Sutra')+'</h2><p>'+
    tr('馆方记载有共同书写《心经》的活动。这里选用传世汉文版本供对读，馆藏手抄本的版式和异文另待查证。',
       'The museum documents a collective Heart Sutra copying project. This reading uses a published Chinese witness. The layout and readings of the museum manuscripts require separate study.')+
    ' <a href="'+manuscripts+'">'+tr('馆方抄经活动记录','Museum account of the copying project')+'</a></p>'+
    '<blockquote lang="lzh">觀自在菩薩行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。</blockquote><p>'+
    tr('阅读提示：留意这一句中，菩萨的名字、所行的般若与所见的五蕴如何依次出现。',
       'Reading note: follow the order of the opening sentence. It names Avalokiteśvara, describes the practice of wisdom, then turns to the five aggregates.')+
    '</p><p>CBETA · T08n0251 · 0848c06–0848c07 · <a href="'+cbeta+'">'+tr('核对固定版本的原件与出版说明','Check the pinned edition and publisher’s notice')+'</a></p>'+
    '<a data-fgs-return href="'+back+(observation?'#observation-title':'#fgs-guide')+'">'+(observation?
      tr('返回刚才的纪念馆观察点','Return to the museum observation stop'):tr('返回佛光山与纪念馆导览','Return to the monastery and museum guide'))+'</a></article>';
}
