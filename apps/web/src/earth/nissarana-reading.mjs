export const nissaranaSources = [
  {id:'nissarana-monastery',institution:'Mitirigala Nissarana Vanaya',title:'About Us · monastery history',kind:'monastery-official',href:'https://www.nissarana.lk/about-us/'},
  {id:'nissarana-centre',institution:'Mitirigala Nissarana Vanaya',title:'Meditate With Us · monastery and retreat centre',kind:'monastery-official',href:'https://www.nissarana.lk/meditate-with-us/'},
  {id:'nissarana-resources',institution:'Mitirigala Nissarana Vanaya',title:'Useful Resources · sitting, walking and daily activities',kind:'monastery-official',href:'https://www.nissarana.lk/meditate-with-us/useful-resources/'},
  {id:'nissarana-map',institution:'OpenStreetMap contributors · Mapcarta',title:'Nissaraṇa Forest Monastery · OSM node 1571683688',kind:'community-map',href:'https://mapcarta.com/N1571683688'}
];

export function nissaranaGuide(tr, readHref) {
  return '<section><h2 id="nissarana-guide" tabindex="-1">'+tr('米提里加拉林居寺院与山麓禅修中心','The Mitirigala forest monastery and its foothill retreat centre')+'</h2><p>'+
    tr('寺院记载，Asoka Weeraratna 于1967年创建这处林居道场，最初由 Mātara Sri Ñānārāma 指导禅修。寺院与山麓禅修中心分别运作；中心有自己的住宿设施和禅堂。','The monastery records that Asoka Weeraratna founded it in 1967 and that Mātara Sri Ñānārāma was its first meditation teacher. The retreat centre at the foot of the hill operates separately, with its own accommodation and meditation hall.')+
    ' <a href="#source-nissarana-monastery">'+tr('查寺院沿革','Read the monastery history')+'</a> · <a href="#source-nissarana-centre">'+tr('查两处修学安排','Compare the two practice settings')+'</a></p><p>'+
    tr('寺院的入门资料介绍坐禅、行禅及日常活动中的正念。地图标出社区登记的寺院参考点，禅修中心报到处的位置、山径通行及高程尚待现场核对。','The monastery’s introductory materials cover sitting, walking and mindfulness in daily life. The map marks a community reference point for the monastery. The retreat reception point, trail access and elevation await on-site confirmation.')+
    ' <a href="#source-nissarana-resources">'+tr('读寺院修学资料','Find the monastery’s practice resources')+'</a> · <a href="#source-nissarana-map">'+tr('查寺院参考点','Check the monastery map point')+'</a></p>'+
    '<a data-nissarana-read href="'+readHref+'">'+tr('读《念处经》中的行与住','Read the Satipaṭṭhāna Sutta on walking and standing')+'</a></section>';
}

export function nissaranaPassage(tr, back) {
  return '<article><h2 id="nissarana-reading" tabindex="-1">'+tr('《念处经》 · 行时知行','Knowing when one is walking')+'</h2>'+
    '<p>Majjhima Nikāya 10 · 6.1 · SuttaCentral</p><blockquote lang="pi">gacchanto vā ‘gacchāmī’ti pajānāti, ṭhito vā ‘ṭhitomhī’ti pajānāti</blockquote><p>'+
    tr('这两句分别讲行走时知道自己在行走、站立时知道自己在站立。原段随后还列出坐与卧，可与寺院公开的行禅资料对读。','The passage describes knowing that one is walking when walking, and standing when standing. Sitting and lying down follow in the same paragraph. Read it alongside the monastery’s public introduction to walking meditation.')+
    '</p><a href="https://suttacentral.net/mn10/pli/ms#6.1">'+tr('核对巴利《念处经》','Check the Pāli Satipaṭṭhāna Sutta')+'</a> · '+
    '<a data-nissarana-return href="'+back+'#nissarana-guide">'+tr('返回林居寺院导览','Return to the forest monastery guide')+'</a></article>';
}
