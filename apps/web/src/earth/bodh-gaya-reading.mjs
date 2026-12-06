export function bodhGayaGuide(tr, readHref) {
  return '<section><h2 id="gaya-guide" tabindex="-1">'+tr('摩诃菩提寺与菩提树','Mahabodhi Temple and the Bodhi Tree')+'</h2><p>'+
    tr('从园中望向主寺，再辨认西侧的菩提树区。世界遗产中心将现存砖寺断代在公元五至六世纪，并把这处遗产与佛陀觉悟的传统相联系。',
       'From the garden, look towards the main temple and identify the Bodhi Tree area to its west. UNESCO dates the surviving brick temple to the fifth or sixth century CE and describes the site’s association with the Buddha’s awakening.')+
    ' <a href="#source-gaya-whc">'+tr('遗产地点与年代','Heritage record and dating')+'</a></p><p>'+
    tr('原创步道连结园中入口和菩提树眺望处。树下礼拜、围栏内通行与当日开放依现场管理安排，模型中的距离仅作示意。',
       'The interpreted walk connects the garden approach and the tree outlook. Worship and access inside barriers depend on local arrangements. The model distances are schematic.')+
    ' <a href="#source-gaya-tourism">'+tr('比哈尔邦参访资料','Bihar visitor information')+'</a></p><p><a href="#first-walk">'+
    tr('进入园中步行示意','Enter the garden walk')+'</a> · <a data-gaya-read href="'+readHref+'">'+tr('读菩提树下的经文地点','Read the discourse setting beneath the Bodhi tree')+'</a></p></section>';
}

export function bodhGayaPassage(tr, back, observation) {
  return '<article><h2 id="gaya-reading" tabindex="-1">'+tr('菩提树下 · 自说经 1.1','Beneath the Bodhi tree · Udāna 1.1')+'</h2>'+
    '<p>Paṭhamabodhisutta · Ud 1.1 §1.2 · '+tr('巴利文','Pāli')+'</p><blockquote lang="pi">ekaṁ samayaṁ bhagavā uruvelāyaṁ viharati najjā nerañjarāya tīre bodhirukkhamūle paṭhamābhisambuddho.</blockquote><p>'+
    tr('读经提示：开篇将初成正觉的佛陀置于优楼频螺、尼连禅河岸边的菩提树下。经文叙事和现存砖寺的建造年代须分别阅读。',
       'The opening places the newly awakened Buddha at Uruvelā, under the Bodhi tree by the Nerañjarā River. The discourse describes a setting. The surviving brick temple belongs to a later historical period.')+
    '</p><p>SuttaCentral · <a href="https://suttacentral.net/ud1.1/pli/ms#1.2">'+tr('巴利原文','Pāli source')+'</a> · '+
    '<a href="https://suttacentral.net/ud1.1/en/sujato#1.2">'+tr('苏嘉托比丘英译','English translation by Bhikkhu Sujato')+'</a></p><a data-gaya-return href="'+back+
    (observation?'#observation-title':'#gaya-guide')+'">'+(observation?tr('返回原园中观察点','Return to the garden observation stop'):tr('返回摩诃菩提寺地点导览','Return to the Mahabodhi Temple guide'))+'</a></article>';
}
