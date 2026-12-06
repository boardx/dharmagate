const source='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/';
const verse=['Sabbapāpassa akaraṇaṁ,','kusalassa upasampadā;','Sacittapariyodapanaṁ,','etaṁ buddhāna sāsanaṁ.'];

export function jinghongGuide(tr,readHref){
  return '<section><h2 id="jinghong-guide">'+tr('从南传佛教档案进入巴利文阅读','From the Theravāda archive to a Pāli verse')+'</h2><p>'+
    tr('本站选取《法句》第183偈作为巴利文阅读示例。寺院沿革与僧教育资料另有机构出处。','DharmaGate selected verse 183 of the Dhammapada as an example of reading Pāli. The temple history and account of monastic education have a separate institutional source.')+
    '</p><a data-jinghong-read href="'+readHref+'">'+tr('阅读巴利原文','Read the Pāli verse')+' · Dhp 183</a></section>';
}

export function jinghongPassage(tr,back){
  return '<article><h2 id="jinghong-verse">'+tr('《法句》第183偈','Dhammapada, verse 183')+'</h2><blockquote lang="pi">'+
    verse.map((line,i)=>'<span data-segment="dhp183:'+(i+1)+'">'+line+'</span>').join('<br>')+'</blockquote><p>'+
    tr('此处采用 SuttaCentral 大合诵版巴利文本，依原件保留四行。','Pāli text from SuttaCentral’s Mahāsaṅgīti edition, with the four source segments retained.')+
    '</p><p><a href="'+source+'root/pli/ms/sutta/kn/dhp/dhp179-196_root-pli-ms.json">'+tr('固定版本原件','Pinned source')+'</a> · <a href="https://suttacentral.net/licensing">'+tr('原文使用条件','Source licensing')+'</a> · <a href="https://suttacentral.net/dhp179-196/pli/ms#183">'+tr('通读本品','Read the chapter')+'</a></p>'+
    '<a data-jinghong-return href="'+back+'#jinghong-guide">'+tr('返回总佛寺档案','Return to the General Buddhist Temple archive')+'</a></article>';
}
