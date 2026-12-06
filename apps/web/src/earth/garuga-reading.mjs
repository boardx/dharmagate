const textEdition='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/kn/snp/vagga1/snp1.8_root-pli-ms.json';
export function garugaGuide(t,href){
  return `<section id="garuga-guide" tabindex="-1"><h2>${t('加鲁加 · 到访佛教中心与修习慈心','Garuga · Visiting the centre and practising loving-kindness')}</h2>
<nav><a href="#garuga-bulega">${t('辨认 Bulega 寺址','Identify the Bulega site')}</a> · <a href="#garuga-metta">${t('中心的慈心修习','Loving-kindness at the centre')}</a></nav>
<section id="garuga-bulega" tabindex="-1"><h3>${t('从 Kitala 读到 Bulega','From Kitala to Bulega')}</h3>
<p>${t('沿寺方给出的路线，先在 Kitala 找到从恩德培公路转向 Garuga Road 的路口，再循 Bulega 的说明寻找中心。请区分加鲁加寺院、恩德培邮政信箱与坎帕拉 Bunga 分中心。本档案按地区定位；现场路口和寺院入口请向中心确认。','Follow the centre’s directions from the Entebbe Road turn at Kitala onto Garuga Road, then use the Bulega directions to identify the centre. The Garuga temple, Entebbe postal box and Kampala’s Bunga centre serve different purposes. The directory identifies the region; confirm the final approach with the centre.')}
<a href="#source-ubc-garuga-directions">${t('查寺方路线','Check the centre’s directions')}</a></p><p>${t('来访页说明了访客衣着和供餐安排。到访前可核对当天的安排。','The visiting page covers dress and meal offerings. Check the arrangements before travelling.')} <a href="#source-ubc-garuga-visit">${t('到访说明','Visitor guidance')}</a></p>
<a href="#garuga-metta">${t('继续读慈心修习','Continue to loving-kindness practice')}</a></section>
<section id="garuga-metta" tabindex="-1"><h3>${t('把祝愿扩及他人','Extending a wish to others')}</h3>
<p>${t('中心将慈心列入禅修介绍，说明如何培养对自己和他人的善意。阅读下面两句巴利经文时，留意第二句将祝愿的对象扩大到“一切众生”。','The centre’s retreat page describes cultivating loving-kindness towards oneself and others. In the two Pāli lines below, notice how the second line extends the wish to all beings.')}
<a href="#source-ubc-garuga-retreats">${t('中心禅修介绍','The centre’s retreat programme')}</a></p>
<a data-garuga-read href="${href}">${t('读《慈经》两句','Read two lines from the Mettasutta')}</a></section><a href="#site-title">${t('返回加鲁加档案','Return to the Garuga archive')}</a></section>`;
}
export function garugaPassage(t,back){
  return `<article><h2 id="garuga-reading" tabindex="-1">${t('愿一切众生安乐 · 《慈经》','A wish for the happiness of all beings · Mettasutta')}</h2>
<p>Sutta Nipāta 1.8 · 3.3–3.4</p><blockquote lang="pi"><p data-segment="snp1.8:3.3">Sukhino va khemino hontu,</p><p data-segment="snp1.8:3.4">Sabbasattā bhavantu sukhitattā.</p></blockquote>
<p>${t('大意：愿众生安稳无忧，愿一切众生内心安乐。本站以这两句对读中心的修习介绍，中心在一次具体活动中采用的诵本仍待核实。','May beings be happy and safe; may all beings be happy at heart. These lines accompany the centre’s account of loving-kindness. The edition recited at a particular gathering remains unverified.')}</p>
<p><a href="${textEdition}" target="_blank" rel="noopener">${t('核对固定版本巴利原文','Check the pinned Pāli edition')}</a> · <a href="https://suttacentral.net/snp1.8" target="_blank" rel="noopener">SuttaCentral · Snp 1.8</a></p>
<a data-garuga-return href="${back}#garuga-metta">${t('返回慈心观察点','Return to the loving-kindness stop')}</a></article>`;
}
