export const kenchojiSources = [
  {id:'kenchoji-temple',institution:'巨福山 建長寺',title:'拝観案内・境内のご案内',kind:'monastery-official',href:'https://www.kenchoji.com/access/'},
  {id:'kenchoji-kamakura',institution:'鎌倉市観光協会',title:'建長寺 · 拝観・写経',kind:'visitor-guide',href:'https://www.trip-kamakura.com/facility/detail.php?id=20'},
  {id:'kenchoji-map',institution:'鎌倉市観光協会 · Google Maps',title:'建長寺 · association’s linked place marker',kind:'map-reference',href:'https://www.google.com/maps/place/%E5%BB%BA%E9%95%B7%E5%AF%BA/@35.3320288,139.55308,17z/data=!3m1!4b1!4m5!3m4!1s0x601845bbba7c302b:0xab02a71d8991e72!8m2!3d35.3320244!4d139.5552687?hl=ja&shorturl=1'}
];

export function kenchojiGuide(tr, readHref) {
  return '<section><h2 id="kenchoji-guide" tabindex="-1">'+tr('镰仓建长寺的三门、佛殿与法堂','The Sanmon, Buddha Hall and Dharma Hall at Kenchōji')+'</h2><p>'+
    tr('建长寺是临济宗建长寺派的大本山。寺方境内图分别标出三门、佛殿与法堂，并将佛殿的主尊记为地藏菩萨。可先对照图上的殿名，再查参拜安排。','Kenchōji is the head temple of the Kenchōji branch of Rinzai Zen. Its grounds guide distinguishes the Sanmon gate, Butsuden (Buddha Hall) and Hattō (Dharma Hall). The principal image in the Butsuden is Jizō Bodhisattva.')+
    ' <a href="#source-kenchoji-temple">'+tr('查寺方境内与参拜说明','Read the temple’s grounds and visitor guide')+'</a></p><p>'+
    tr('镰仓市观光协会将《般若心经》列为本寺写经内容之一。地图采用协会所链接的建长寺地点标记。门槛、参访步道与殿内位置仍待实测。','The Kamakura City Tourist Association lists the Heart Sutra among the texts offered for sutra copying. Its place marker locates Kenchōji. Gate thresholds, paths and interior positions still await a survey.')+
    ' <a href="#source-kenchoji-kamakura">'+tr('查写经资料','Read about sutra copying')+'</a> · <a href="#source-kenchoji-map">'+tr('查寺院地图点','Check the temple map point')+'</a></p>'+
    '<a data-kenchoji-read href="'+readHref+'">'+tr('读玄奘译《般若波罗蜜多心经》','Read from Xuanzang’s Chinese Heart Sutra')+'</a></section>';
}

export function kenchojiPassage(tr, back) {
  return '<article><h2 id="kenchoji-reading" tabindex="-1">'+tr('《心经》 · 观自在与五蕴','Avalokiteśvara and the five aggregates')+'</h2>'+
    '<p>SAT · T0251 · 08.0848c</p><blockquote lang="lzh">觀自在菩薩行深般若波羅蜜多時，照見五蘊皆空。</blockquote><p>'+
    tr('这句写观自在菩萨行深般若时照见五蕴皆空。这里节录玄奘译本，标点为阅读所加。寺方写经所用的具体底本尚待核对。','The opening describes Avalokiteśvara seeing the five aggregates as empty while practising profound wisdom. This excerpt follows Xuanzang’s Chinese text, with added punctuation. The particular copy used in the temple’s writing sessions awaits confirmation.')+
    '</p><a href="https://21dzk.l.u-tokyo.ac.jp/SAT/key%3A%E4%BA%94%E8%98%8A%E7%9A%86%E7%A9%BA">'+tr('核对 SAT《心经》T0251','Check T0251 in SAT')+'</a> · <a data-kenchoji-return href="'+back+'#kenchoji-guide">'+tr('返回建长寺导览','Return to the Kenchōji guide')+'</a></article>';
}
