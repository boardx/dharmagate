export const boudhaSources = [
  {id:'boudha-tourism',institution:'Nepal Tourism Board',title:'Boudha · Kathmandu Valley',kind:'visitor-guide',href:'https://ntb.gov.np/en/boudha'},
  {id:'boudha-whc',institution:'UNESCO World Heritage Centre',title:'Kathmandu Valley · Bauddhanath · 121bis-005',kind:'map-reference',href:'https://whc.unesco.org/en/list/121/maps/'}
];

export function boudhaGuide(tr, readHref) {
  return '<section><h2 id="boudha-guide" tabindex="-1">'+tr('加德满都谷地的博达哈佛塔','Boudhanath Stupa in the Kathmandu Valley')+'</h2><p>'+
    tr('尼泊尔旅游局将 Boudha 佛塔定位在加德满都市中心以东约八公里，并介绍它在喜马拉雅佛教传统中的地位。查遗产名录时可用另一种拼写 Bauddhanath。','Nepal Tourism Board places Boudha about eight kilometres east of central Kathmandu and describes its role in Himalayan Buddhism. The World Heritage record uses the spelling Bauddhanath.')+
    ' <a href="#source-boudha-tourism">'+tr('读尼泊尔旅游局的地点介绍','Read Nepal Tourism Board’s Boudha entry')+'</a></p><p>'+
    tr('加德满都谷地的世界遗产由多处古迹组成。博达哈佛塔的编号是 121bis-005；名录另列斯瓦扬布古迹区。地图取博达哈这一项的参考点。绕塔步道、入口和台基高度尚待现场核对。','Kathmandu Valley comprises several heritage zones. Bauddhanath is component 121bis-005. Swayambhu has a separate listing. The directory uses the Bauddhanath reference point. The circumambulation path, entrances and platform heights await field verification.')+
    ' <a href="#source-boudha-whc">'+tr('查博达哈构成部分坐标','Check the Bauddhanath component coordinates')+'</a></p>'+
    '<a data-boudha-read href="'+readHref+'">'+tr('读巴利经文中的立塔纪念','Read a Pāli passage on commemorative stupas')+'</a></section>';
}

export function boudhaPassage(tr, back) {
  return '<article><h2 id="boudha-reading" tabindex="-1">'+tr('《大般涅槃经》 · 为何立塔','Commemorative stupas in the Mahāparinibbāna Sutta')+'</h2>'+
    '<p>Dīgha Nikāya 16 · 5.12.1–3 · SuttaCentral</p><blockquote lang="pi">Cattārome, ānanda, thūpārahā. Katame cattāro?</blockquote><p>'+
    tr('佛陀向阿难提出一个问题：哪四类人值得立塔纪念？接着列出正等觉者、独觉者、如来的弟子和转轮王。此段可帮助理解佛塔的纪念用途，博达哈本塔所藏舍利的来历须另查史料。','The Buddha asks Ānanda which four kinds of people merit a stupa. The next line names a fully awakened Buddha, a solitary Buddha, a disciple of the Tathāgata and a wheel-turning monarch. The passage explains a commemorative use of stupas. Identifying relics at Boudhanath would require separate historical evidence.')+
    '</p><a href="https://suttacentral.net/dn16/pli/ms#5.12.1">'+tr('核对 SuttaCentral 巴利本','Check the SuttaCentral Pāli edition')+'</a> · '+
    '<a data-boudha-return href="'+back+'#boudha-guide">'+tr('返回博达哈佛塔导览','Return to the Boudhanath Stupa guide')+'</a></article>';
}
