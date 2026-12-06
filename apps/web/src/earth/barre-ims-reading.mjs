export const barreSources = [
  {id:'ims-directions',institution:'Insight Meditation Society',title:'Getting Here · two Barre facilities',kind:'visitor-guide',href:'https://www.dharma.org/retreats/getting-here/'},
  {id:'ims-coordinates',institution:'Insight Meditation Society',title:'Directions to the Retreat Center and Forest Refuge · July 2021 · GPS',kind:'map-reference',href:'https://www.dharma.org/wp-content/uploads/IMS_directions_RC-FR_2021.pdf'},
  {id:'ims-retreat',institution:'Insight Meditation Society',title:'Retreat Center · silent insight and lovingkindness courses',kind:'institutional-overview',href:'https://www.dharma.org/retreats/retreat-center/'},
  {id:'ims-forest',institution:'Insight Meditation Society',title:'Forest Refuge · individual practice',kind:'institutional-overview',href:'https://www.dharma.org/retreats/forest-refuge/'}
];

export function barreGuide(tr, readHref) {
  return '<section><h2 id="barre-guide" tabindex="-1">'+tr('巴雷内观禅修协会的两处中心','The two Insight Meditation Society facilities in Barre')+'</h2>'+
    '<nav><a href="#barre-retreat">Retreat Center</a> · <a href="#barre-refuge">Forest Refuge</a></nav>'+
    '<h3 id="barre-retreat">Retreat Center</h3><p>1230 Pleasant Street, Barre, MA · '+
    tr('这里的静默课程交替安排坐禅与行禅，教授内观和慈心修习。目录地图采用协会为这处中心公布的 GPS 点。','Silent courses here alternate sitting and walking meditation, with instruction in insight and lovingkindness. The directory map uses the GPS point that IMS publishes for this centre.')+
    ' <a href="#source-ims-retreat">'+tr('查课程说明','Read the course description')+'</a> · <a href="#source-ims-coordinates">'+tr('核对协会坐标','Check the IMS coordinates')+'</a></p>'+
    '<h3 id="barre-refuge">Forest Refuge</h3><p>97 Lockwood Road, Barre, MA · '+
    tr('这里由修习者与教师商定个人修学计划。协会另列参考点 42.44960, −72.12051；两处中心沿公路相距约 0.9 英里。到访时应按各自地址查阅指引，室内位置、无障碍动线和现场高程仍待核实。','Participants plan their individual practice in consultation with teachers. IMS gives this separate reference point as 42.44960, −72.12051. The facilities are about 0.9 miles apart by road. Consult the directions for the relevant address. Interior positions, accessible routes and elevations await verification.')+
    ' <a href="#source-ims-forest">'+tr('查 Forest Refuge 说明','Read about the Forest Refuge')+'</a> · <a href="#source-ims-directions">'+tr('比较两处抵达指引','Compare the arrival directions')+'</a></p>'+
    '<a data-barre-read href="'+readHref+'">'+tr('读《慈经》中关于无限慈心的偈','Read a verse on boundless goodwill')+'</a></section>';
}

export function barrePassage(tr, back) {
  return '<article><h2 id="barre-reading" tabindex="-1">'+tr('《慈经》 · 慈心遍及世间','Goodwill towards the whole world')+'</h2>'+
    '<p>Sutta Nipāta 1.8 · SuttaCentral</p><blockquote lang="pi">Mettañca sabbalokasmi,<br>Mānasaṁ bhāvaye aparimāṇaṁ</blockquote><p>'+
    tr('这两句把慈心的范围推及整个世间，并以“无量”形容应培养的心。此处选用巴利《经集》作为慈心修习的读经背景；各期课程的用书应查 IMS 的具体安排。','These lines extend goodwill to the whole world and describe the mind to be developed as boundless. This Pāli reading provides context for lovingkindness practice. Consult IMS for materials used on a particular course.')+
    '</p><a href="https://suttacentral.net/snp1.8/pli/ms">'+tr('核对 SuttaCentral 巴利原文','Read the SuttaCentral Pāli edition')+'</a> · <a data-barre-return href="'+back+'#barre-guide">'+tr('返回巴雷两处禅修中心导览','Return to the guide to both Barre centres')+'</a></article>';
}
