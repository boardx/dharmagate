export const qixiaSources = [
  {id:'nanjing-qixia',institution:'南京市民族宗教事务局',title:'栖霞寺简介',kind:'heritage-record',href:'https://mzzjj.nanjing.gov.cn/mzzj/njzjgk/njfj/201809/t20180927_1198633.html'},
  {id:'qixia-inscription',institution:'南京市地方志工作办公室',title:'南京记忆 · 焦竑结缘栖霞山',kind:'heritage-record',href:'https://dfz.nanjing.gov.cn/gzdt/202408/t20240805_4732223.html'},
  {id:'qixia-mapcarta',institution:'OpenStreetMap contributors · Mapcarta',title:'Qixia Temple · OSM way 1243073749',kind:'map-reference',href:'https://mapcarta.com/W1243073749'}
];

export function qixiaGuide(tr, readHref) {
  return '<section><h2 id="qixia-guide" tabindex="-1">'+tr('栖霞寺与千佛崖的明代碑记','Qixia Temple and the Ming inscription at Thousand Buddha Cliff')+'</h2><p>'+
    tr('南京市民宗局记载，南齐时明僧绍在摄山舍宅，法度建立栖霞寺。僧朗后来在这里弘扬三论教义。摄山是栖霞山的旧称。','Nanjing’s religious affairs bureau traces the temple to a residence donated by Ming Sengshao on Mount She in the Southern Qi period. Fadu established the temple, and Senglang later taught the Three Treatises tradition here. Mount She is the older name for Mount Qixia.')+
    ' <a href="#source-nanjing-qixia">'+tr('读栖霞寺沿革','Read the temple history')+'</a></p><p>'+
    tr('南京市地方志工作办公室将焦竑撰写的《栖霞寺修造记》碑定位在千佛崖无量殿左前方。碑文记下七年修寺经过，可以用它了解明代人所见的寺院。','Nanjing’s local history office places Jiao Hong’s inscription on the rebuilding of Qixia Temple in front of Wuliang Hall to its left, at Thousand Buddha Cliff. It recounts seven years of work and offers a Ming-period account of the temple.')+
    ' <a href="#source-qixia-inscription">'+tr('查碑记出处','Read the inscription record')+'</a></p><p>'+
    tr('地图点指向寺院片区。碑位、山门及从寺院去千佛崖的开放步道仍待现场核对。','The map marks the temple grounds. The precise locations of the inscription and gate, and access along the path to the cliff, await on-site confirmation.')+
    ' <a href="#source-qixia-mapcarta">'+tr('查寺院地图点','Check the temple map point')+'</a></p>'+
    '<a data-qixia-read href="'+readHref+'">'+tr('读三论之一《中论》','Read the Middle Treatise, one of the Three Treatises')+'</a></section>';
}

export function qixiaPassage(tr, back) {
  return '<article><h2 id="qixia-reading" tabindex="-1">'+tr('《中论》 · 因缘、假名与中道','Conditions, designation and the middle way')+'</h2>'+
    '<p>SAT · T1564 · 30.0033b11–12</p><blockquote lang="lzh">衆因縁生法　我説即是無<br>亦爲是假名　亦是中道義</blockquote><p>'+
    tr('可将前后两行连读，观察偈中怎样从因缘生法说到假名与中道。此处依 SAT 大正藏本保留“無”字，供理解栖霞寺的三论传统。','Read both lines together and follow the movement from things arising through conditions to designation and the middle way. The character 無 follows the SAT Taishō text. The verse provides a reading context for the temple’s Three Treatises tradition.')+
    '</p><a href="https://21dzk.l.u-tokyo.ac.jp/SAT/ddb-sat3.php?kaeri=&amp;mode=detail&amp;nonum=&amp;useid=1564_%2C30%2C0031">'+tr('核对 SAT 原文','Check the SAT text')+'</a> · '+
    '<a data-qixia-return href="'+back+'#qixia-guide">'+tr('返回栖霞寺导览','Return to the Qixia Temple guide')+'</a></article>';
}
