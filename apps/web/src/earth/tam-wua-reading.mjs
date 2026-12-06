export const tamWuaSources = [
  {id:'tam-wua-history',institution:'Wat Pa Tam Wua',title:'About Wat Pa Tam Wua · forest monastery',kind:'monastery-official',href:'https://www.wattamwua.com/about/'},
  {id:'tam-wua-contact',institution:'Wat Pa Tam Wua',title:'Contact · Ban Mae Suya · visitor directions',kind:'monastery-official',href:'https://www.wattamwua.com/contact/'},
  {id:'tam-wua-map',institution:'Wat Pa Tam Wua · Google Maps',title:'Get directions · monastery-published destination',kind:'map-reference',href:'https://www.google.com/maps/dir/?api=1&destination=19.5292117,98.0816168'},
  {id:'tam-wua-rules',institution:'Wat Pa Tam Wua',title:'Monastery rules · cave area',kind:'monastery-official',href:'https://www.wattamwua.com/rules/'}
];

export function tamWuaGuide(tr, readHref) {
  return '<section><h2 id="tam-wua-guide" tabindex="-1">'+tr('Wat Pa Tam Wua 的林居修学','Forest practice at Wat Pa Tam Wua')+'</h2><p>'+
    tr('寺院位于泰北夜丰颂府 Huay Pha 的 Ban Mae Suya。官网描述了溪流、洞穴和山林，也介绍了行、坐、卧三种姿势的内观修习。','The monastery is at Ban Mae Suya in Huay Pha, Mae Hong Son. Its account describes streams, caves and forested mountains, and introduces insight meditation while walking, sitting and lying down.')+
    ' <a href="#source-tam-wua-history">'+tr('读寺院介绍','Read the monastery’s introduction')+'</a></p><p>'+
    tr('地图采用寺院联系页给访客的导航目的地。到访前可在官网核对抵达安排和洞区规则。洞口位置、山径坡度及无障碍路线尚待实测。','The map uses the destination linked from the monastery’s contact page. Consult the monastery for arrival arrangements and its cave-area rules. The cave entrance, gradients and accessible routes still need an on-site survey.')+
    ' <a href="#source-tam-wua-contact">'+tr('查抵达安排','Check arrival information')+'</a> · <a href="#source-tam-wua-map">'+tr('查导航目的地','Check the map destination')+'</a> · <a href="#source-tam-wua-rules">'+tr('查洞区规则','Read the cave-area rules')+'</a></p>'+
    '<a data-tam-wua-read href="'+readHref+'">'+tr('读《念处经》中的日常正知','Read the Satipaṭṭhāna Sutta on awareness in daily actions')+'</a></section>';
}

export function tamWuaPassage(tr, back) {
  return '<article><h2 id="tam-wua-reading" tabindex="-1">'+tr('《念处经》 · 进退顾视时的正知','Clear comprehension in moving and looking')+'</h2>'+
    '<p>Majjhima Nikāya 10 · 8.1 · SuttaCentral</p><blockquote lang="pi">abhikkante paṭikkante sampajānakārī hoti, ālokite vilokite sampajānakārī hoti</blockquote><p>'+
    tr('这段巴利经文说到前行、后退、向前看和向旁看时的正知。可以留意同一词组怎样贯穿不同动作，并与寺院介绍的内观修习对读。','The passage describes clear comprehension when moving forward and back, looking ahead and looking about. Notice how the same expression links different actions, then compare it with the monastery’s account of insight practice.')+
    '</p><a href="https://suttacentral.net/mn10/pli/ms#8.1">'+tr('核对巴利原文','Check the Pāli text')+'</a> · '+
    '<a data-tam-wua-return href="'+back+'#tam-wua-guide">'+tr('返回 Wat Pa Tam Wua 导览','Return to the Wat Pa Tam Wua guide')+'</a></article>';
}
