const textKey='nalaka-lumbini',zoneKey='nalaka-monastic',anchor='lumbini-reading';
export const lumbiniSources=[
  {id:'lumbini-trust-plan',institution:'Lumbini Development Trust',kind:'institutional-overview',title:'Lumbini · Sacred Garden and Monastic Zone',href:'https://lumbinidevtrust.gov.np/page/2_667f837e0eee3'},
  {id:'lumbini-trust-map',institution:'Lumbini Development Trust',kind:'map-reference',title:'Lumbini Tour Map · Master Plan Site Map',href:'https://lumbinidevtrust.gov.np/upload_file/files/post/1719639358_1560622720_Greater%20Lumbni%20English.pdf'}
];
const file='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/snp/vagga3/snp3.11_root-pli-ms.json#L22';
export const lumbiniLine='Sakyāna gāme janapade lumbineyye,';
function guide(tr,readHref){
  const second=readHref.replace('reading='+textKey+'#','reading='+zoneKey+'#');
  return '<section id="lumbini-guide" tabindex="-1"><h2>'+tr('蓝毗尼 · 两处文字导览','Lumbini · two places to explore')+'</h2><nav><a href="#lumbini-sacred">'+tr('圣园与摩耶夫人寺','Sacred Garden and Maya Devi Temple')+'</a> · <a href="#lumbini-monastic">'+tr('国际寺院区','International Monastic Zone')+'</a></nav>'+
    '<section id="lumbini-sacred" tabindex="-1"><h3>'+tr('圣园 · 摩耶夫人寺','Sacred Garden · Maya Devi Temple')+'</h3><p>'+
    tr('摩耶夫人寺内保存多层砖构遗迹，圣园中的阿育王柱铭文记录古代朝圣。目录坐标采用联合国教科文组织列出的诞生地遗产参考点。','Maya Devi Temple preserves several layers of brick remains. The Ashoka pillar inscription in the Sacred Garden records an ancient pilgrimage. The map uses the UNESCO reference point for the birthplace property.')+
    ' <a href="#source-UNESCO-WHC-666">'+tr('遗产档案','Heritage record')+'</a></p><a data-lumbini-read="sacred" href="'+readHref+'">'+tr('读《那罗迦经》的蓝毗尼地名','Read the Lumbinī place-name in the Nālaka Sutta')+'</a></section>'+
    '<section id="lumbini-monastic" tabindex="-1"><h3>'+tr('国际寺院区 · 东西两区','International Monastic Zone · east and west')+'</h3><p>'+
    tr('蓝毗尼发展信托把现代寺院区列在总体规划的中段，东西两区以中央运河分隔。总图分列圣园和寺院区。各院的入口、连接路线与当日准入仍待核。','Lumbini Development Trust places the modern Monastic Zone in the middle of its master plan, with eastern and western zones divided by the central canal. Its map distinguishes these zones from the Sacred Garden. Individual entrances, connecting routes and current access remain unverified.')+
    ' <a href="#source-lumbini-trust-plan">'+tr('发展信托说明','Development Trust guide')+'</a> · <a href="#source-lumbini-trust-map">'+tr('总体规划图','Master plan map')+'</a></p><a data-lumbini-read="monastic" href="'+second+'">'+tr('对读古代地名与现代分区','Compare the ancient place-name with the modern zones')+'</a></section><a href="#site-title">'+tr('返回地点档案','Return to the site archive')+'</a></section>';
}
function passage(tr,back,zone){
  return '<article><h2 id="'+anchor+'" tabindex="-1">'+tr('《那罗迦经》中的蓝毗尼','Lumbinī in the Nālaka Sutta')+'</h2><p>Nālakasutta · Snp 3.11:5.3 · '+tr('巴利原文','Pāli source text')+'</p><blockquote lang="pi">'+lumbiniLine+'</blockquote><p>'+
    (zone?tr('这行偈颂提到释迦族地区的蓝毗尼。现代国际寺院区的位置请按发展信托的总体规划图查阅。','The verse names Lumbinī in Sakyan territory. For the location of the modern international monasteries, consult the Development Trust’s master plan.')
      :tr('读经提示：偈颂将蓝毗尼与释迦族地区相连。遗产边界和寺内遗迹的年代另有考古档案可查。','The verse places Lumbinī in Sakyan territory. The archaeological record provides a separate basis for the property boundary and the dating of the remains.'))+
    '</p><p>SuttaCentral · <a href="https://suttacentral.net/snp3.11/pli/ms#5.3">'+tr('巴利版段落','Pāli passage')+'</a> · <a href="'+file+'">'+tr('固定原件','Pinned source file')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('来源权利说明','Source licensing')+'</a></p><a data-lumbini-return href="'+back+'#lumbini-'+(zone?'monastic':'sacred')+'">'+(zone?tr('返回国际寺院区','Return to the Monastic Zone'):tr('返回圣园与摩耶夫人寺','Return to the Sacred Garden and Maya Devi Temple'))+'</a></article>';
}
export const lumbiniSacred={key:textKey,anchor,guide,passage:(tr,back)=>passage(tr,back,false)};
export const lumbiniMonastic={key:zoneKey,anchor,guide,passage:(tr,back)=>passage(tr,back,true)};
