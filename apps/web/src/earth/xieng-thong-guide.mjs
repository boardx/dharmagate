const passageSource = 'https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/sn/sn56/sn56.11_root-pli-ms.json';

export function xiengThongGuide(tr, readHref) {
  const stops = [
    ['peninsula', tr('半岛上的古城', 'The old town on the peninsula'),
      tr('湄公河与南康河围合着古城半岛。目录坐标取自琅勃拉邦古城世界遗产记录，代表古城范围。香通寺位于半岛端部河流汇合处附近；寺门位置尚待测量。', 'The Mekong and Nam Khan frame the peninsula. The directory uses the reference point for the Town of Luang Prabang World Heritage property. Wat Xieng Thong stands near the confluence toward the end of the peninsula. Its entrance awaits survey.'), 'UNESCO-WHC-479'],
    ['sim', tr('戒堂的屋脊与后壁', 'The ridge and rear wall of the sim'),
      tr('观察戒堂低垂的三层屋面。当地旅游部门以十七节的 Dok So Fa 屋脊饰联系《转法轮经》，在后壁另记有彩色玻璃拼成的菩提树。可在此对读经文中的八正道。', 'Look at the three sweeping tiers of the sim roof. The local tourism office relates the seventeen-part Dok So Fa ridge ornament to the Discourse on Turning the Wheel and describes a glass Bodhi-tree mosaic on the rear wall. Read the passage that names the eightfold path here.'), 'lp-tourism-xiengthong'],
    ['chapel', tr('戒堂旁的红色小殿', 'The Red Chapel beside the sim'),
      tr('红色小殿供奉右侧卧、右手托头的卧佛。请把它与戒堂后方供立佛的小殿区分开。实地开放、着装与入殿礼仪依现场指引。', 'The Red Chapel holds a reclining Buddha resting on its right side with its head supported by the right hand. A separate chapel behind the sim houses a standing Buddha. Follow current local guidance on entry and dress.'), 'lp-tourism-xiengthong'],
  ];
  const anchor = id => 'xieng-' + id;
  const jump = ([id, title]) => '<a href="#' + anchor(id) + '">' + title + '</a>';
  return '<section id="xieng-guide" tabindex="-1"><h2>' + tr('从半岛古城读到香通寺', 'From the old town to Wat Xieng Thong') + '</h2><p>' +
    tr('三个文字观察点按阅读顺序排列，步行距离、无障碍路线及室内测绘待补。', 'Three observations are arranged in reading order. Walking distances, accessible routes and measured interiors await survey.') +
    '</p><ol>' + stops.map(stop => '<li>' + jump(stop) + '</li>').join('') + '</ol>' +
    stops.map(([id, title, description, source], index) =>
      '<section><h3 tabindex="-1" id="' + anchor(id) + '">' + title + '</h3><p>' + description + ' <a href="#source-' + source + '">' + tr('查看出处', 'View source') + '</a></p>' +
      (id === 'sim' ? '<p><a data-xieng-read href="' + readHref + '">' + tr('读八正道的八项', 'Read the eight factors') + '</a></p>' : '') +
      '<p>' + (index + 1 < stops.length ? jump(stops[index + 1]) : '<a href="#xieng-guide">' + tr('回到导览起点', 'Return to the guide opening') + '</a>') + '</p></section>').join('') + '</section>';
}

export function xiengThongPassage(tr, back) {
  return '<article><h2 id="xieng-reading" tabindex="-1">' + tr('《转法轮经》中的八正道', 'The eightfold path in the Discourse on Turning the Wheel') +
    '</h2><p>SN 56.11 §§3.2–3.3 · SuttaCentral · Mahāsaṅgīti</p><blockquote lang="pi"><p>Ayameva ariyo aṭṭhaṅgiko maggo, seyyathidaṁ—</p>' +
    '<p>sammādiṭṭhi sammāsaṅkappo sammāvācā sammākammanto sammāājīvo sammāvāyāmo sammāsati sammāsamādhi.</p></blockquote><p>' +
    tr('这两句依次列出正见、正思惟、正语、正业、正命、正精进、正念与正定。此处选读缘于当地对戒堂屋脊的解说，经中叙述的地点在鹿野苑。', 'The two lines name right view, intention, speech, action, livelihood, effort, mindfulness and concentration. The local interpretation of the roof prompted this reading. The discourse itself is set at the Deer Park.') +
    '</p><p><a href="' + passageSource + '">' + tr('固定巴利底本', 'Pinned Pali text') + '</a> · <a href="https://suttacentral.net/sn56.11/en/sujato#3.2">' + tr('Sujato 比丘英译', 'Bhikkhu Sujato’s English translation') +
    '</a></p><a data-xieng-return href="' + back + '#xieng-sim">' + tr('返回戒堂屋脊', 'Return to the roof of the sim') + '</a></article>';
}
