export const nanhuaSources = [
  {id:'shaoguan-nanhua',institution:'韶关市民宗局',title:'南华禅寺 · 建筑群与惠能',kind:'heritage-record',href:'https://www.sg.gov.cn/bmpdlm/whgdlvtyjj/tsfw/zwgk/csjqzx/yzsg/content/post_2424508.html'},
  {id:'qujiang-nanhua',institution:'韶关市曲江区文化广电旅游体育局',title:'关于全国重点文物保护单位南华寺保护范围及建设控制地带范围的公告',kind:'heritage-record',href:'https://www.qujiang.gov.cn/sgqjwgj/gkmlpt/content/2/2831/post_2831826.html'},
  {id:'nanhua-mapcarta',institution:'OpenStreetMap contributors · Mapcarta',title:'Nanhua Temple · OSM way 300638029',kind:'map-reference',href:'https://mapcarta.com/W300638029'}
];

export function nanhuaGuide(tr, readHref) {
  return '<section><h2 id="nanhua-guide" tabindex="-1">'+tr('曹溪南华禅寺与六祖惠能','Nanhua Temple at Caoxi and the Sixth Patriarch Huineng')+'</h2><p>'+
    tr('南华寺旧称宝林寺。韶关市民宗局将此地记作惠能弘法的道场，并列出曹溪门、藏经阁和灵照塔等建筑。','Formerly called Baolin Temple, Nanhua was a place where Huineng taught. Shaoguan’s temple record identifies Caoxi Gate, the sutra library and Lingzhao Pagoda within the complex.')+
    ' <a href="#source-shaoguan-nanhua">'+tr('查寺院与建筑记录','Read the temple and buildings record')+'</a></p><p>'+
    tr('曲江区公布的保护范围包括寺院周边的部分山地，南至广韶公路，具体位置以现场界桩为准。公告另列外围八十米的建设控制地带。现场参访动线与开放范围待核。','The district protection notice includes parts of the surrounding hills and extends south to Guangshao Road. Boundary markers define the limits on the ground. The notice also specifies an outer 80-metre construction control zone. Visitor routes and access await confirmation.')+
    ' <a href="#source-qujiang-nanhua">'+tr('查保护范围公告','Read the boundary notice')+'</a></p><p>'+
    tr('地图点表示寺院片区。曹溪门的实测位置及高程待核。','The map point represents the temple grounds. The surveyed position and elevation of Caoxi Gate await confirmation.')+
    ' <a href="#source-nanhua-mapcarta">'+tr('查地图来源','Check the map reference')+'</a></p>'+
    '<a data-nanhua-read href="'+readHref+'">'+tr('读《六祖大师法宝坛经》行由品','Read the opening of the Platform Sutra')+'</a></section>';
}

export function nanhuaPassage(tr, back) {
  return '<article><h2 id="nanhua-reading" tabindex="-1">'+tr('《六祖大师法宝坛经》 · 菩提自性','Bodhi and self-nature in the Platform Sutra')+'</h2>'+
    '<p>SAT · T2008 · 48.0347c28–29</p><blockquote lang="lzh">菩提自性。本來清淨。但用此心。直了成佛。</blockquote><p>'+
    tr('宗宝编本《行由》先记大师到宝林，再记受请至城中大梵寺讲堂。上引开示属于经中后一场景。','In Zongbao’s edition, the opening chapter recounts Huineng arriving at Baolin and then being invited to lecture at Dafan Temple in the city. The quoted teaching belongs to the latter scene.')+
    '</p><a href="https://21dzk.l.u-tokyo.ac.jp/SAT/ddb-sat2.php?key=%E9%A6%96&amp;mode=detail&amp;useid=2008_%2C48%2C0347">'+tr('核对 SAT 原文与上下文','Read the SAT text in context')+'</a> · '+
    '<a data-nanhua-return href="'+back+'#nanhua-guide">'+tr('返回曹溪南华禅寺导览','Return to the Nanhua Temple guide')+'</a></article>';
}
