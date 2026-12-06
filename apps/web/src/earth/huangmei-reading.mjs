export function huangmeiGuide(tr, readHref) {
  return `<section aria-labelledby="huangmei-guide"><h2 id="huangmei-guide" tabindex="-1">${tr('黄梅两山与两座祖寺','Two hills and two temples in Huangmei')}</h2>
    <p>${tr('湖北省地方志资料将四祖寺列在黄梅西山，五祖寺列在东山。可按下列两站分别查阅地点。','A Hubei local history places the Fourth Patriarch Temple on Huangmei’s West Hill and the Fifth Patriarch Temple on East Hill. Explore the two places separately below.')} <a href="#source-huangmei-hills">${tr('地方志资料','Local history')}</a></p>
    <ol><li><h3>${tr('西山 · 四祖寺','West Hill · Fourth Patriarch Temple')}</h3><p>${tr('四祖道信在双峰山下建寺，聚众修学。湖北省佛教协会也记载其旧名为幽居寺和正觉寺。','The fourth patriarch, Daoxin, founded a community at the foot of Mount Shuangfeng. The provincial Buddhist association records Youju and Zhengjue as earlier names of the temple.')}</p>
    <a href="#source-huangmei-sizu">${tr('四祖寺资料','Fourth Patriarch Temple profile')}</a> · <a href="https://ditu.amap.com/place/B02C9007FV">${tr('查看四祖寺位置','Locate the Fourth Patriarch Temple')}</a></li>
    <li><h3>${tr('东山 · 五祖寺','East Hill · Fifth Patriarch Temple')}</h3><p>${tr('五祖弘忍在东山传法。佛教传统将这里与惠能参礼弘忍的故事联系起来；下面的《坛经》选段讲述抵达黄梅的一刻。','The fifth patriarch, Hongren, taught on East Hill. Chan tradition associates the temple with Huineng’s visit to Hongren. The selected passage recounts his arrival in Huangmei.')}</p>
    <a href="#source-huangmei-wuzu">${tr('五祖寺资料','Fifth Patriarch Temple profile')}</a> · <a href="https://ditu.amap.com/place/B02C900F7B">${tr('查看五祖寺位置','Locate the Fifth Patriarch Temple')}</a></li></ol>
    <a data-huangmei-read href="${readHref}">${tr('读《六祖坛经》行由品','Read the encounter in the Platform Sutra')}</a></section>`;
}

export function huangmeiPassage(tr, back) {
  return `<article><h2 id="huangmei-reading" tabindex="-1">${tr('惠能到黄梅 · 行由品','Huineng arrives in Huangmei')}</h2>
    <blockquote lang="zh-Hant">便至黃梅，禮拜五祖。祖問曰：「汝何方人？欲求何物？」</blockquote>
    <p>${tr('惠能来到黄梅，向五祖行礼。五祖问他从哪里来、要求什么。','He reached Huangmei and bowed to the Fifth Patriarch. The patriarch asked him, “Where do you come from? What do you seek?”')}</p>
    <p>${tr('《六祖坛经》行由品。古文据法鼓文理学院所列〈行-04〉，标点与释文由本站整理。','Platform Sutra, autobiographical chapter, section 04 in Dharma Drum Institute of Liberal Arts’ edition. Punctuation and the modern rendering are editorial.')}
    <a href="https://dedu.dila.edu.tw/view/67465ea7e1700">${tr('核对原文','Check the source text')}</a></p>
    <a data-huangmei-return href="${back}#huangmei-guide">${tr('返回黄梅两寺','Return to the two Huangmei temples')}</a></article>`;
}
