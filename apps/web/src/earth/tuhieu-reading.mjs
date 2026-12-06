const source='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/mn/mn118_root-pli-ms.json';
const segments=[
  ["mn118:17.2", "So satova assasati satova passasati."],
  ["mn118:18.1", "Dīghaṁ vā assasanto ‘dīghaṁ assasāmī’ti pajānāti, dīghaṁ vā passasanto ‘dīghaṁ passasāmī’ti pajānāti;"],
  ["mn118:18.2", "rassaṁ vā assasanto ‘rassaṁ assasāmī’ti pajānāti, rassaṁ vā passasanto ‘rassaṁ passasāmī’ti pajānāti;"],
];

export function tuhieuGuide(tr, href) {
  return '<section><h2 id="tuhieu-guide">'+tr('从慈孝寺档案读观呼吸经','Reading on mindfulness of breathing')+'</h2><p>'+
    tr('梅村经藏收有《观呼吸经》。本站选取对应的巴利《中部》第118经三段，可对读觉察入息、出息及辨别呼吸长短的措辞。','The Plum Village library includes the Discourse on the Full Awareness of Breathing. This selection from its Pāli counterpart, MN 118, moves from noticing the in-breath and out-breath to recognizing their length.')+
    '</p><a data-tuhieu-read href="'+href+'">'+tr('读三段巴利原文','Read three Pāli segments')+' · MN 118</a></section>';
}

export function tuhieuPassage(tr, back) {
  const text=segments.map(([id,line])=>'<p lang="pi"><span data-segment="'+id+'">'+line+'</span></p>').join('');
  return '<article><h2 id="tuhieu-passage">Ānāpānasati Sutta · MN 118.17.2–18.2</h2>'+text+
    '<p><a href="'+source+'">SuttaCentral · '+tr('固定版本巴利原文','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a> · <a href="https://plumvillage.org/library/sutras/discourse-on-the-full-awareness-of-breathing">'+tr('梅村经藏英译','Plum Village English translation')+'</a></p>'+
    '<a data-tuhieu-return href="'+back+'#tuhieu-guide">'+tr('返回慈孝寺档案','Return to the Từ Hiếu archive')+'</a></article>';
}
