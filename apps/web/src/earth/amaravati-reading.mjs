export const amaravatiSources = [
  {id:'amaravati-visit',institution:'Amaravati Buddhist Monastery',title:'Visiting · temple, sala and retreat centre',kind:'monastery-official',href:'https://amaravati.org/visiting/'},
  {id:'amaravati-directions',institution:'Amaravati Buddhist Monastery',title:'Getting here · Great Gaddesden, Hertfordshire',kind:'visitor-guide',href:'https://amaravati.org/visiting/getting-here/'},
  {id:'amaravati-chant',institution:'Amaravati Buddhist Monastery',title:'Chanting · chants and reflections',kind:'monastery-official',href:'https://amaravati.org/teachings/chanting/'},
  {id:'amaravati-map',institution:'OpenStreetMap contributors · Mapcarta',title:'Amaravati Buddhist Monastery · OSM way 92085180',kind:'community-map',href:'https://mapcarta.com/W92085180'}
];

export function amaravatiGuide(tr, readHref) {
  return '<section><h2 id="amaravati-guide" tabindex="-1">'+tr('赫特福德郡的阿玛拉瓦蒂林居寺院','Amaravati Buddhist Monastery in Hertfordshire')+'</h2><p>'+
    tr('这处上座部寺院位于英国 Great Gaddesden 附近。寺方的访客说明将佛殿与公共集会厅（sala）分列，并为参加住宿禅修的人提供禅修中心的独立指引。','This Theravāda community is near Great Gaddesden in England. Its visitor guide distinguishes the temple from the main sala, or meeting hall. Residential retreats have their own information through the retreat centre.')+
    ' <a href="#source-amaravati-visit">'+tr('查日间参访与禅修安排','Compare visits and residential retreats')+'</a> · <a href="#source-amaravati-directions">'+tr('查寺方抵达说明','Read the monastery’s directions')+'</a></p><p>'+
    tr('地图采用社区登记的寺院片区点。佛殿门口、禅修中心报到处和无障碍动线仍待实测。寺方的诵念资料列有《慈经》，可与下方巴利原文对读。','The community map marks the monastery grounds. The temple entrance, retreat reception and accessible routes await field verification. The monastery lists the Mettā Sutta in its chanting materials. The Pāli passage below can be read alongside them.')+
    ' <a href="#source-amaravati-map">'+tr('查寺院地图点','Check the monastery map point')+'</a> · <a href="#source-amaravati-chant">'+tr('查寺方诵念资料','Read the monastery’s chanting resources')+'</a></p>'+
    '<a data-amaravati-read href="'+readHref+'">'+tr('读《慈经》中的祝愿','Read a wish for all beings in the Mettā Sutta')+'</a></section>';
}

export function amaravatiPassage(tr, back) {
  return '<article><h2 id="amaravati-reading" tabindex="-1">'+tr('《慈经》 · 愿一切众生安乐','A wish for the well-being of all beings')+'</h2>'+
    '<p>Sutta Nipāta 1.8 · SuttaCentral</p><blockquote lang="pi">Sukhino va khemino hontu,<br>Sabbasattā bhavantu sukhitattā.</blockquote><p>'+
    tr('这两句愿众生安稳、内心安乐。随后经文将祝愿展开到远处与近处、可见与不可见的生命。这里采用 SuttaCentral 的巴利文本，寺院编订的诵本可从导览另查。','The lines wish safety and happiness for all beings. The following verses extend that wish to lives near and far, seen and unseen. This reading follows the SuttaCentral Pāli text. The guide also links to the monastery’s own chanting resources.')+
    '</p><a href="https://suttacentral.net/snp1.8/pli/ms">'+tr('核对巴利原文','Check the Pāli text')+'</a> · <a data-amaravati-return href="'+back+'#amaravati-guide">'+tr('返回英国阿玛拉瓦蒂寺导览','Return to the Amaravati monastery guide')+'</a></article>';
}
