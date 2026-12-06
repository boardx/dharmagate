const lines = [
  "Anūpavādo anūpaghāto,",
  "Pātimokkhe ca saṁvaro;",
  "Mattaññutā ca bhattasmiṁ,",
  "Pantañca sayanāsanaṁ;",
  "Adhicitte ca āyogo,",
  "Etaṁ buddhāna sāsanaṁ.",
];
const chapter = 'https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/dhp/dhp179-196_root-pli-ms.json';

export function umongGuide(tr, href) {
  return '<section><h2 id="umong-guide">'+tr('从山林寺院读一首巴利偈','A Pāli verse on secluded dwelling')+'</h2><p>'+
    tr('延伸阅读选自《法句》第185偈。试找出第四行讲独居、第五行讲专注修心的词句。寺院壁画另见清迈大学馆藏。','In Dhammapada verse 185, look for the fourth line on secluded lodging and the fifth on cultivating the mind. The university catalogue entry below documents the temple murals.')+
    '</p><a data-umong-read href="'+href+'">'+tr('阅读巴利原文','Read the Pāli verse')+' · Dhp 185</a></section>';
}

export function umongPassage(tr, back) {
  const text=lines.map((line,i)=>'<span data-segment="dhp185:'+(i+1)+'">'+line+'</span>').join('<br>');
  return '<article><h2 id="umong-verse">'+tr('《法句》佛陀品 · 第185偈','Dhammapada · Chapter on the Buddha · Verse 185')+'</h2><blockquote lang="pi">'+text+'</blockquote>'+
    '<p>SuttaCentral · Mahāsaṅgīti · <a href="'+chapter+'">'+tr('固定版本原件','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a></p>'+
    '<a data-umong-return href="'+back+'#umong-guide">'+tr('返回乌蒙寺档案','Return to the Wat Umong archive')+'</a></article>';
}
