const source='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/snp/vagga1/snp1.8_root-pli-ms.json';
const verses=[
  ["Mātā yathā niyaṁ puttam", "Āyusā ekaputtamanurakkhe;", "Evampi sabbabhūtesu,", "Mānasaṁ bhāvaye aparimāṇaṁ."],
  ["Mettañca sabbalokasmi,", "Mānasaṁ bhāvaye aparimāṇaṁ;", "Uddhaṁ adho ca tiriyañca,", "Asambādhaṁ averamasapattaṁ."],
];

export function birkenGuide(tr, href) {
  return '<section><h2 id="birken-guide">'+tr('从寺院出版目录读《慈经》','Reading the Mettā Sutta')+'</h2><p>'+
    tr('Birken 的教法资料目录列有《慈经》。这里另选 SuttaCentral 巴利本的第七、第八偈，可对照护持独子的比喻与其后向一切方向扩展慈心的措辞。','Birken lists the Mettā Sutta among its publications. Read verses seven and eight in SuttaCentral’s Pāli edition. Notice how the image of protecting an only child gives way to extending goodwill in every direction.')+
    ' <a href="#source-birken-teachings">'+tr('查阅寺院目录','Find the monastery’s catalogue')+'</a></p><a data-birken-read href="'+href+'">'+tr('阅读两偈巴利原文','Read the two Pāli verses')+' · Snp 1.8</a></section>';
}

export function birkenPassage(tr, back) {
  const text=verses.map((lines,i)=>{
    const n=i+7;
    return '<h3>Snp 1.8 · '+n+'</h3><blockquote lang="pi">'+lines.map((line,j)=>'<span data-segment="snp1.8:'+n+'.'+(j+1)+'">'+line+'</span>').join('<br>')+'</blockquote>';
  }).join('');
  return '<article><h2 id="birken-verses">'+tr('《慈经》','Mettā Sutta')+'</h2>'+text+
    '<p><a href="'+source+'">SuttaCentral · '+tr('固定版本巴利原文','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a></p>'+
    '<a data-birken-return href="'+back+'#birken-guide">'+tr('返回 Birken 森林寺档案','Return to the Birken Forest Monastery archive')+'</a></article>';
}
