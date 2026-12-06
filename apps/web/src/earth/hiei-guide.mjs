const edition = 'https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T09/T09n0262.xml#L4935-L4941';

export function hieiGuide(tr, readHref) {
  const areas = [
    ['todo',tr('东塔 · 根本中堂','Tōdō · Konpon Chūdō'),tr('从根本中堂辨认东塔。这里是最澄开创延历寺的区域，根本中堂是全山总本堂。东塔巴士中心连接山内其他区域。','Konpon Chūdō, the principal hall of Enryakuji, stands in the eastern district where Saichō established the monastery. The Tōdō bus centre connects this district to the other areas.'),'hiei-todo'],
    ['saito',tr('西塔 · 释迦堂','Saitō · Shakadō'),tr('释迦堂的正式名称是转法轮堂，是西塔的本堂。寺方步行说明记有东塔至西塔的未铺装路段、坡道和台阶；请出发前核对现场安排。','Shakadō, formally Tenpōrindō, is the main hall of the western district. The monastery describes unpaved ground, slopes and steps on the walk from Tōdō. Check current arrangements before setting out.'),'hiei-saito'],
    ['yokawa',tr('横川 · 四季讲堂','Yokawa · Shiki Kōdō'),tr('延历寺记载，967 年良源的居所定为四季讲经论议的道场，经典包括《法华经》，由此得名“四季讲堂”。寺方另以常不轻菩萨说明对他人的尊重。可在这里对读经中的一句话。','The temple records that in 967 Ryōgen’s residence became a place for seasonal discussion of scriptures including the Lotus Sūtra. This gave Shiki Kōdō its name. In a separate message the monastery illustrates respect for others with Never Despising Bodhisattva. Read his words here.'),'hiei-yokawa']
  ];
  const jump = ([id,title]) => '<a href="#hiei-' + id + '">' + title + '</a>';
  return '<section id="hiei-guide" tabindex="-1"><h2>' + tr('比叡山延历寺的三个区域','Three districts of Enryakuji on Mount Hiei') +
    '</h2><p>' + tr('目录图钉采用古京都遗产名录中延历寺 688-005 的组成区参考点。延历寺把山内分为东塔、西塔和北面的横川；各堂与寺门的测量坐标仍待核实。','The directory pin uses the Enryaku-ji component point, 688-005, in the Historic Monuments of Ancient Kyoto. The monastery distinguishes eastern Tōdō, western Saitō and northern Yokawa. Hall and gate survey coordinates await verification.') +
    ' <a href="#source-UNESCO-WHC-688-maps">'+tr('查遗产地图','View the heritage maps')+'</a> · <a href="#source-hiei-areas">'+tr('查三区导览与接驳','View the three districts and transfers')+'</a></p><ol>' + areas.map(a=>'<li>'+jump(a)+'</li>').join('') + '</ol>' +
    areas.map(([id,title,description,source],i)=>'<section><h3 tabindex="-1" id="hiei-'+id+'">'+title+'</h3><p>'+description+' <a href="#source-'+source+'">'+tr('查看寺方区域资料','View the monastery’s district guide')+'</a></p>'+
      (id==='yokawa'?'<p><a href="#source-hiei-message">'+tr('寺方论常不轻菩萨','The monastery on Never Despising')+'</a> · <a data-hiei-read href="'+readHref+'">'+tr('读《常不轻菩萨品》','Read the chapter on Never Despising')+'</a></p>':'')+
      '<p>'+(i+1<areas.length?jump(areas[i+1]):'<a href="#hiei-guide">'+tr('返回山内三区','Return to the three districts')+'</a>')+'</p></section>').join('')+'</section>';
}

export function hieiPassage(tr, back) {
  return '<article><h2 id="hiei-reading" tabindex="-1">'+tr('常不轻菩萨如何称呼相遇之人','How Never Despising addresses those he meets')+
    '</h2><p>'+tr('鸠摩罗什译《妙法莲华经·常不轻菩萨品第二十》','Kumārajīva’s Chinese Lotus Sūtra, chapter 20')+
    ' · CBETA T09n0262 · 0050c19</p><blockquote lang="zh-Hant">我深敬汝等，不敢輕慢。</blockquote><p>'+
    tr('菩萨向所遇之人表达深切的敬意。本站把这句话与寺方的现代讲解并读，四季讲堂所讲经典的历史另据横川资料。','The bodhisattva tells the people he meets that he respects them deeply and would not treat them with contempt. Read this alongside the monastery’s modern reflection. The Yokawa guide separately records the history of the hall’s lectures.')+
    '</p><p><a href="'+edition+'">'+tr('核对汉文行号及上下文','Check the Chinese line in context')+'</a></p><a data-hiei-return href="'+back+'#hiei-yokawa">'+tr('回到横川四季讲堂','Return to Shiki Kōdō in Yokawa')+'</a></article>';
}

const temple = (id, title, path) => ({id:'hiei-'+id,institution:'Hieizan Enryakuji',title,kind:'monastery-official',href:'https://www.hieizan.or.jp/'+path});
export const hieiSources = [
  temple('areas','Three districts and transport','grounds/overview.html'),
  temple('todo','Tōdō · Konpon Chūdō','grounds/toudou.html'),
  temple('saito','Saitō · Shakadō and walking conditions','grounds/saitou.html'),
  temple('yokawa','Yokawa · Shiki Kōdō','grounds/yokawa.html'),
  temple('message','2016 message · Never Despising Bodhisattva','messages/2016.html')
];
