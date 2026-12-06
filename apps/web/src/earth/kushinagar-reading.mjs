export const kushinagarSources = [
  {id:'kushinagar-district',institution:'District Kushinagar · Government of Uttar Pradesh',title:'Mahanirvana Stupa · reclining image at the temple',kind:'heritage-record',href:'https://kushinagar.nic.in/tourist-place/mahanirvana-stupa/'},
  {id:'kushinagar-nma',institution:'National Monuments Authority · Government of India',title:'Buddhist Remains at Kasia · Chapter III · monument locations',kind:'map-reference',href:'https://www.nma.gov.in/showfile.php?lang=1&level=2&lid=1741&ls_id=1428&nma_type=0'}
];

export function kushinagarGuide(tr, readHref) {
  return '<section><h2 id="kushinagar-guide" tabindex="-1">'+tr('涅槃寺内的卧佛与寺外的主塔','The reclining Buddha and the main stupa at Kushinagar')+'</h2><p>'+
    tr('拘尸那罗地区政府记载，寺内卧佛由一整块砂岩雕成，右胁而卧，面朝西方。读完造像记录，可以对照巴利《大般涅槃经》记下的临终嘱咐。','The district record describes the reclining Buddha inside the temple. Carved from one block of sandstone, the figure lies on its right side facing west. The accompanying reading turns from the image to the final instruction in the Pāli discourse.')+
    ' <a href="#source-kushinagar-district">'+tr('查卧佛造像记录','Read the district’s sculpture record')+'</a></p><p>'+
    tr('印度国家文物管理局把涅槃寺和主塔列为一组，将西南方的 Matha-Kuar-Ka-Kot 祠和另一处 Ramabhar 塔分列。本站地图采用该局为涅槃寺单列的坐标，山门、佛床、步道及无障碍入口的位置仍待实测。','India’s National Monuments Authority groups the temple with the main stupa. It records Matha-Kuar-Ka-Kot shrine to the southwest and Ramabhar Stupa as separate groups. The map uses the authority’s point for the temple. The entrance, image pedestal, walkways and accessible approach still require an on-site survey.')+
    ' <a href="#source-kushinagar-nma">'+tr('查三组遗址及寺院坐标','Compare the three monument groups and the temple point')+'</a></p>'+
    '<a data-kushinagar-read href="'+readHref+'">'+tr('读临终嘱咐的巴利原文','Read the final instruction in Pāli')+'</a></section>';
}

export function kushinagarPassage(tr, back) {
  return '<article><h2 id="kushinagar-reading" tabindex="-1">'+tr('《大般涅槃经》 · 最后的嘱咐','The final instruction in the Mahāparinibbāna Sutta')+'</h2>'+
    '<p>Dīgha Nikāya 16 · 6.7.3–4 · SuttaCentral</p><blockquote lang="pi">vayadhammā saṅkhārā appamādena sampādethā”ti.<br>Ayaṁ tathāgatassa pacchimā vācā.</blockquote><p>'+
    tr('第一句嘱咐众比丘，诸行终将衰灭，当以不放逸成办修行。下一句是叙述者的声音，标明前句是如来的最后言说。','The first line urges the monks to practise diligently in the face of decay. The next line is the narrator’s, identifying what precedes it as the Tathāgata’s final utterance.')+
    '</p><a href="https://suttacentral.net/dn16/pli/ms#6.7.3">'+tr('核对 SuttaCentral 巴利本','Check the SuttaCentral Pāli edition')+'</a> · '+
    '<a data-kushinagar-return href="'+back+'#kushinagar-guide">'+tr('返回涅槃寺导览','Return to the Mahaparinirvana Temple guide')+'</a></article>';
}
