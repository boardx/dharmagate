const chapter = 'https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/dhp/dhp179-196_root-pli-ms.json';
const verses = [
  ["Yo ca buddhañca dhammañca,", "saṅghañca saraṇaṁ gato;", "Cattāri ariyasaccāni,", "sammappaññāya passati."],
  ["Dukkhaṁ dukkhasamuppādaṁ,", "dukkhassa ca atikkamaṁ;", "Ariyaṁ caṭṭhaṅgikaṁ maggaṁ,", "dukkhūpasamagāminaṁ."],
  ["Etaṁ kho saraṇaṁ khemaṁ,", "etaṁ saraṇamuttamaṁ;", "Etaṁ saraṇamāgamma,", "sabbadukkhā pamuccati."],
];

export function anuradhapuraGuide(tr, href) {
  return '<section><h2 id="anuradhapura-guide">'+tr('从圣城读巴利《法句》','Pāli reading from the Sacred City archive')+'</h2><p>'+
    tr('本站选取第190至192偈作为延伸阅读。偈文从归依佛、法、僧写到四圣谛，再回到归依这一主题。圣城和菩提树的历史见下方遗产资料。','For further reading, DharmaGate selected verses 190–192. They move from taking refuge in the Buddha, Dhamma and Saṅgha to the four noble truths, then return to refuge. The heritage record below documents the history of the city and its Bodhi tree.')+
    '</p><a data-anuradhapura-read href="'+href+'">'+tr('阅读巴利原文','Read in Pāli')+' · Dhp 190–192</a></section>';
}

export function anuradhapuraPassage(tr, back) {
  const rows = verses.map((lines, index) => {
    const number = 190 + index;
    const text = lines.map((line, i) => '<span data-segment="dhp'+number+':'+(i+1)+'">'+line+'</span>').join('<br>');
    return '<section><h3>Dhp '+number+'</h3><blockquote lang="pi">'+text+'</blockquote></section>';
  }).join('');
  return '<article><h2 id="anuradhapura-verses">'+tr('《法句》佛陀品','Dhammapada · Chapter on the Buddha')+'</h2>'+rows+
    '<p>SuttaCentral · Mahāsaṅgīti · <a href="'+chapter+'">'+tr('固定版本原件','Pinned Pāli source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('使用条件','Licensing')+'</a></p>'+
    '<a data-anuradhapura-return href="'+back+'#anuradhapura-guide">'+tr('返回圣城档案','Return to the Sacred City archive')+'</a></article>';
}
