export const stokesAlmsSource = {id:'stokes-teara',institution:'Te Ara · The Encyclopedia of New Zealand',title:'Bodhinyanarama monastery · Caren Wilton, 2011',kind:'heritage-record',href:'https://teara.govt.nz/en/photograph/28134/bodhinyanarama-monastery'};
export const stokesAddressMap = {id:'stokes-navigation',institution:'Waze',title:'Bodhinyanarama Buddhist Monastery · 17 Rakau Grove, Lower Hutt',kind:'community-map',href:'https://www.waze.com/live-map/directions/nz/wellington-region/lower-hutt/bodhinyanarama-buddhist-monastery?to=place.ChIJuaJsJuFUR20RI2_5TdFmzaA'};

export function stokesGuide(tr, readHref) {
  return '<section><h2 id="stokes-guide" tabindex="-1">'+tr('斯托克斯谷的会堂与供养传统','The meeting hall and lay support in Stokes Valley')+'</h2><p>'+
    tr('Forest Sangha 将访客聚会的公共区域与林中供僧众独修的住处分开介绍。到访前可用新西兰公民咨询局的名录核对地址，再向寺方确认安排。','Forest Sangha describes a public gathering area and separate forest lodgings for monastic seclusion. The New Zealand Citizens Advice Bureau directory gives the address. Confirm visit arrangements directly with the monastery.')+
    ' <a href="#source-stokes-forest-sangha">Forest Sangha</a> · <a href="#source-stokes-cab">Citizens Advice Bureau</a></p><p>'+
    tr('2011 年的新西兰百科全书条目记述了当地在家信众把食物带到寺院供养的做法。可将这一地方记录与《法句经》论布施的偈句对读。','In a 2011 account for Te Ara, Caren Wilton describes local lay supporters bringing food to the monastery. Read that account alongside a Dhammapada verse about giving.')+
    ' <a href="#source-stokes-teara">'+tr('查 Te Ara 记录','Read the Te Ara account')+'</a></p><p>'+
    tr('地图服务收录的目的地与寺院名录均列 17 Rakau Grove。寺院参考点的数值坐标、会堂入口与林间步道尚待核实。','The directions listing and monastery directory both identify 17 Rakau Grove. Numeric coordinates, the meeting hall entrance and forest paths still await verification.')+
    ' <a href="#source-stokes-navigation">'+tr('查地址导航来源','Check the address on the map service')+'</a></p>'+
    '<a data-stokes-read href="'+readHref+'">'+tr('读《法句经》第224偈','Read Dhammapada verse 224')+'</a></section>';
}

export function stokesPassage(tr, back) {
  return '<article><h2 id="stokes-reading" tabindex="-1">'+tr('《法句经》 · 所有虽少，仍可布施','Giving even a little')+'</h2>'+
    '<p>Dhammapada 224 · SuttaCentral</p><blockquote lang="pi">Saccaṁ bhaṇe na kujjheyya,<br>dajjā appampi yācito;</blockquote><p>'+
    tr('这半偈将说实话、不生气与应求而施并列。即使能给的不多，也能有所分享。这里选读巴利《法句经》，寺院当天的诵念与活动另由寺方安排。','This half verse puts truthful speech and freedom from anger alongside giving when asked, even when the gift is small. It provides a canonical reading alongside the account from New Zealand. The monastery determines its own programme.')+
    '</p><a href="https://suttacentral.net/dhp221-234/pli/ms#dhp224:1">'+tr('核对巴利原文','Check the Pāli text')+'</a> · <a data-stokes-return href="'+back+'#stokes-guide">'+tr('返回斯托克斯谷寺院导览','Return to the Stokes Valley guide')+'</a></article>';
}
