const lines = [
  "Kiccho manussapaṭilābho,",
  "kicchaṁ maccāna jīvitaṁ;",
  "Kicchaṁ saddhammassavanaṁ,",
  "kiccho buddhānamuppādo.",
];
const chapter = 'https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/dhp/dhp179-196_root-pli-ms.json';

export function frohnauGuide(tr, href) {
  return '<section><h2 id="frohnau-guide">'+tr('从佛教之家图书馆读巴利《法句》','A Pāli verse on hearing the teaching')+'</h2><p>'+
    tr('达尔克在主屋设置图书馆，供人阅读佛教著作。本站延伸阅读选取《法句》第182偈。前两行谈人生难得，后两行谈闻法和佛陀出世之难。','Dahlke included a library in the main house. For further reading, DharmaGate selected verse 182 of the Dhammapada. The first two lines concern human life. The next two turn to the difficulty of hearing the teaching and the rarity of Buddhas appearing.')+
    '</p><a data-frohnau-read href="'+href+'">'+tr('阅读巴利原文','Read the Pāli verse')+' · Dhp 182</a></section>';
}

export function frohnauPassage(tr, back) {
  const text=lines.map((line,i)=>'<span data-segment="dhp182:'+(i+1)+'">'+line+'</span>').join('<br>');
  return '<article><h2 id="frohnau-verse">'+tr('《法句》佛陀品 · 第182偈','Dhammapada · Chapter on the Buddha · Verse 182')+'</h2><blockquote lang="pi">'+text+'</blockquote>'+
    '<p>SuttaCentral · Mahāsaṅgīti · <a href="'+chapter+'">'+tr('固定版本原件','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a></p>'+
    '<a data-frohnau-return href="'+back+'#frohnau-guide">'+tr('返回弗罗瑙佛教之家档案','Return to the Buddhist House archive')+'</a></article>';
}
