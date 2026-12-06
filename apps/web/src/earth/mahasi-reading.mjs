export function mahasiGuide(tr, readHref) {
  return `<section aria-labelledby="mahasi-guide"><h2 id="mahasi-guide" tabindex="-1">${tr('仰光巴汉的马哈希禅修中心','Mahasi Meditation Centre in Bahan, Yangon')}</h2>
    <p>${tr('Mahasi Sasana Yeiktha 位于仰光巴汉镇区，Mahasi Thathana Yeiktha 路16号。地图参考点指向这处中心。','Mahasi Sasana Yeiktha is at No. 16 Mahasi Thathana Yeiktha Road in Yangon’s Bahan Township. The map point identifies this centre.')}
    <a href="#source-mahasi-address">${tr('仰光地区参访资料','Yangon regional visitor information')}</a> · <a href="#source-mahasi-map">${tr('中心地图参考点','Centre map point')}</a></p>
    <nav aria-label="${tr('导览主题','Guide topics')}"><a href="#mahasi-history">${tr('中心的由来','How the centre began')}</a><a href="#mahasi-learning">${tr('内观修学与资料','Insight practice and teachings')}</a></nav>
    <section><h3 id="mahasi-history" tabindex="-1">${tr('中心的由来','How the centre began')}</h3>
    <p>${tr('据中心的传记资料，Buddha Sasana Nuggaha Organization 于1947年在仰光成立，以佛法的学习和实践为宗旨。1949年，马哈希西亚多受邀到仰光教授禅修。','The centre’s biography records that the Buddha Sasana Nuggaha Organization was founded in Yangon in 1947 to support Buddhist study and practice. In 1949 Mahasi Sayadaw was invited to teach meditation in Yangon.')}
    <a href="#source-mahasi-history">${tr('中心的传记资料','Biography published by the centre')}</a></p></section>
    <section><h3 id="mahasi-learning" tabindex="-1">${tr('内观修学与资料','Insight practice and teachings')}</h3>
    <p>${tr('马哈希西亚多的内观教学关注身心经验。中心出版并整理讲法资料，也提供缅语讲法录音。这里选读一段讲述行、住、坐、卧的巴利经文，作为理解念处的起点。到访和参加禅修须按中心安排。','Mahasi Sayadaw’s insight teaching attends to bodily and mental experience. The centre publishes teachings and offers recorded talks in Burmese. A short Pāli passage on walking, standing, sitting and lying down introduces the topic of mindfulness. Consult the centre about visits or participation.')}
    <a href="#source-mahasi-audio">${tr('中心的讲法录音','Recorded talks from the centre')}</a></p>
    <a data-mahasi-read href="${readHref}">${tr('选读《念处经》四威仪','Read the four postures in the Satipaṭṭhāna Sutta')}</a></section></section>`;
}

export function mahasiPassage(tr, back) {
  return `<article><h2 id="mahasi-reading" tabindex="-1">${tr('知道自己正在行走 · 中部第10经','Knowing that one is walking · MN 10')}</h2>
    <blockquote lang="pi">gacchanto vā ‘gacchāmī’ti pajānāti, ṭhito vā ‘ṭhitomhī’ti pajānāti</blockquote>
    <p>${tr('行走时，知道「我正在行走」；站立时，知道「我正在站立」。','When walking, one knows, “I am walking.” When standing, one knows, “I am standing.”')}</p>
    <p>${tr('《念处经》6.1 在这两句之后继续说明坐与卧。选句据 SuttaCentral 巴利本，中英文释文由本站整理。','Section 6.1 of the Satipaṭṭhāna Sutta goes on to describe sitting and lying down. The Pāli excerpt follows SuttaCentral, with modern renderings prepared for this guide.')}
    <a href="https://suttacentral.net/mn10/pli/ms#6.1">${tr('核对巴利文','Check the Pāli text')}</a></p>
    <a data-mahasi-return href="${back}#mahasi-learning">${tr('返回内观修学导览','Return to insight practice and teachings')}</a></article>`;
}
