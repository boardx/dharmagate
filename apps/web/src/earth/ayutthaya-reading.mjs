const lines = [
  "Sukho buddhānamuppādo,",
  "sukhā saddhammadesanā;",
  "Sukhā saṅghassa sāmaggī,",
  "samaggānaṁ tapo sukho.",
];
const chapter = 'https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/dhp/dhp179-196_root-pli-ms.json';

export function ayutthayaGuide(tr, href) {
  return '<section><h2 id="ayutthaya-guide">'+tr('从古都僧院遗址读《法句》','A Pāli verse on monastic concord')+'</h2><p>'+
    tr('本站选读第194偈，主题是佛陀出世、说法与僧团和合。先读前两行，再读后两行，看反复出现的 sukha 一词怎样串起全偈。两处僧院遗址的历史可查下方遗产资料。','Verse 194 celebrates the arising of Buddhas, the teaching of Dhamma and harmony in the Saṅgha. Read the first pair of lines, then the second, listening for the recurring word sukha. The heritage record below documents the two monastery sites.')+
    '</p><a data-ayutthaya-read href="'+href+'">'+tr('阅读巴利原文','Read the Pāli verse')+' · Dhp 194</a></section>';
}

export function ayutthayaPassage(tr, back) {
  const text=lines.map((line,i)=>'<span data-segment="dhp194:'+(i+1)+'">'+line+'</span>').join('<br>');
  return '<article><h2 id="ayutthaya-verse">'+tr('《法句》佛陀品 · 第194偈','Dhammapada · Chapter on the Buddha · Verse 194')+'</h2><blockquote lang="pi">'+text+'</blockquote>'+
    '<p>SuttaCentral · Mahāsaṅgīti · <a href="'+chapter+'">'+tr('固定版本原件','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a></p>'+
    '<a data-ayutthaya-return href="'+back+'#ayutthaya-guide">'+tr('返回大城历史公园档案','Return to the Ayutthaya archive')+'</a></article>';
}
