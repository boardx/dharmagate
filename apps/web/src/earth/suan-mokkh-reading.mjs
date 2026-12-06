export const hermitagePosition={latitude:9.35394,longitude:99.185,sourceId:'suan-hermitage-map'};
export const hermitageSources=[
  {id:'suan-travel',kind:'visitor-guide',institution:'Suan Mokkh International Dharma Hermitage',title:'Getting to Suan Mokkh',href:'https://www.suanmokkh-idh.org/idh-travel.html'},
  {id:'suan-study',kind:'institutional-overview',institution:'Suan Mokkh International Dharma Hermitage',title:'General information · Mindfulness with Breathing',href:'https://www.suanmokkh-idh.org/idh-general.html'},
  {id:'suan-registration',kind:'visitor-guide',institution:'Suan Mokkh International Dharma Hermitage',title:'Retreat registration',href:'https://www.suanmokkh-idh.org/idh-registration.html'},
  {id:'suan-hermitage-map',kind:'community-map',institution:'Mapcarta · © OpenStreetMap contributors',title:'Suan Mokkh International Meditation Retreat · OSM node 5494800821',href:'https://mapcarta.com/N5494800821'}
];
export const hermitageIntro={sourceId:'suan-travel',zh:'DG-40 收录泰国素叻他尼府猜亚的解脱园国际禅修中心。主寺 Wat Suan Mokkh 与英语禅修活动所在的中心分处公路两侧。',en:'This entry covers the Suan Mokkh International Dharma Hermitage in Chaiya, Surat Thani, Thailand. The main monastery, Wat Suan Mokkh, and the English-language retreat centre are on opposite sides of the highway.'};
export const suanPassage='Ānāpānassati, bhikkhave, bhāvitā bahulīkatā cattāro satipaṭṭhāne paripūreti.';
export function hermitageGuide(tr,readHref){
  return '<section id="suan-guide" tabindex="-1"><h2>'+tr('解脱园 · 国际中心参访与阅读','Suan Mokkh · visiting and reading')+'</h2><nav><a href="#suan-arrival">'+tr('辨认国际中心','Locate the International Hermitage')+'</a> · <a href="#suan-study">'+tr('英语禅修与安般念','English-language retreats and mindfulness of breathing')+'</a></nav>'+
    '<section id="suan-arrival" tabindex="-1"><h3>'+tr('公路两侧的两个地点','Two places on opposite sides of the highway')+'</h3><p>'+
    tr('中心的交通说明把主寺列在 41 号公路西侧，把国际中心列在公路东侧的小山后方，两处相距约 1.5 公里。地图点对应国际中心。登记安排请查运营方当前说明。','The operator places the main monastery west of Highway 41 and the International Hermitage east of it, behind a hill, about 1.5 km away. The map marks the International Hermitage. Check the operator’s current registration arrangements before visiting.')+
    ' <a href="#source-suan-travel">'+tr('中心交通说明','Operator directions')+'</a> · <a href="#source-suan-registration">'+tr('登记说明','Registration information')+'</a> · <a href="#source-suan-hermitage-map">'+tr('社区地图参考点','Community map reference')+'</a></p><a href="#suan-study">'+tr('下一站 · 课程主题','Next · retreat subject')+'</a></section>'+
    '<section id="suan-study" tabindex="-1"><h3>'+tr('课程主题 · 安般念','Retreat subject · ānāpānasati')+'</h3><p>'+
    tr('运营方在英语课程介绍中把修习主题称作 Mindfulness with Breathing。可在此读一行《入出息念经》，比较课程所用名称与巴利词 ānāpānassati。','The centre calls its practice “Mindfulness with Breathing” in its English retreat information. Read a line of the Ānāpānassati Sutta to compare the course terminology with the Pāli word ānāpānassati.')+
    ' <a href="#source-suan-study">'+tr('中心课程说明','Retreat information')+'</a></p><a data-suan-read href="'+readHref+'">'+tr('阅读 MN 118 §15.2','Read MN 118 §15.2')+'</a></section><a href="#site-title">'+tr('返回地点档案','Return to site archive')+'</a></section>';
}
export function hermitagePassage(tr,back){
  return '<article><h2 tabindex="-1" id="suan-reading">'+tr('《入出息念经》· 安般念与四念处','Ānāpānassati Sutta · mindfulness of breathing and the four establishments of mindfulness')+'</h2><p>Majjhima Nikāya 118 · 15.2 · '+tr('巴利原文','Pāli source')+'</p><blockquote lang="pi">'+suanPassage+'</blockquote><p>'+
    tr('这句话把安般念与四念处联系起来。此处为本站自选读经；实际课程内容请以中心说明为准。','This sentence connects mindfulness of breathing with the four establishments of mindfulness. DharmaGate selected the passage for reading. Consult the centre for its actual curriculum.')+
    '</p><p>SuttaCentral · <a href="https://suttacentral.net/mn118/pli/ms#15.2">'+tr('经文定位','Passage')+'</a> · <a href="https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/mn/mn118_root-pli-ms.json#L59">'+tr('固定原件','Pinned source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('权利说明','Licensing')+'</a></p><a data-suan-return href="'+back+'#suan-study">'+tr('返回国际中心课程介绍','Return to the Hermitage retreat information')+'</a></article>';
}
