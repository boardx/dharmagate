export function kandyGuide(tr, readHref) {
  return `<section aria-labelledby="kandy-guide"><h2 id="kandy-guide" tabindex="-1">${tr('康提佛牙寺 · 八角亭与舍利供奉','Kandy’s Tooth Temple · The Octagon and relic veneration')}</h2>
    <p>${tr('康提圣城的世界遗产记录将佛牙寺列为朝圣地。本条定位 Sri Dalada Maligawa 寺院，地图参考点取自寺院建筑范围。','The Sacred City of Kandy World Heritage record identifies the Temple of the Tooth as a place of pilgrimage. This entry locates Sri Dalada Maligawa using a map point for the temple building.')} <a href="#source-kandy-city">${tr('康提圣城档案','Sacred City record')}</a> · <a href="#source-kandy-map">${tr('寺院参考点','Temple map point')}</a></p>
    <nav aria-label="${tr('选择观察点','Choose an observation')}"><a href="#kandy-octagon">${tr('看八角亭','Explore the Octagon')}</a><a href="#kandy-relic">${tr('了解供奉与参访','Explore worship and visiting')}</a></nav>
    <section><h3 id="kandy-octagon" tabindex="-1">Patthirippu · ${tr('八角亭','The Octagon')}</h3>
    <p>${tr('沿屋顶边缘辨认八边形，再看外围的柱列与围墙。寺方记录这座亭由建筑师 Devendra Mulachari 设计，最初独立建造，后来成为寺院建筑群的一部分。','Trace the eight sides of the roof, then look at the outer columns and perimeter wall. The temple credits the pavilion to the architect Devendra Mulachari. Originally a separate building, it later became part of the complex.')}
    <a href="#source-kandy-octagon">${tr('寺方建筑介绍','The temple’s architectural account')}</a></p></section>
    <section><h3 id="kandy-relic" tabindex="-1">${tr('供奉与参访','Worship and visiting')}</h3>
    <p>${tr('寺院供奉佛牙舍利。寺方要求访客在进入前将鞋履和大件行李交到寄存处，衣着得体。当天能进入的空间请查寺方安排。','This temple enshrines the sacred tooth relic. The temple asks visitors to deposit footwear and bulky luggage at reception and dress respectfully. Check the temple’s guidance for access on the day.')}
    <a href="#source-kandy-visitors">${tr('寺方参访须知','Temple visitor guidance')}</a></p>
    <a data-kandy-read href="${readHref}">${tr('读《大般涅槃经》的纪念塔段落','Read about memorial stupas in the Mahāparinibbāna Sutta')}</a></section></section>`;
}

export function kandyPassage(tr, back) {
  return `<article><h2 id="kandy-reading" tabindex="-1">${tr('纪念佛陀 · 巴利长部第16经','Remembering the Buddha · Dīgha Nikāya 16')}</h2>
    <blockquote lang="pi">Cātumahāpathe tathāgatassa thūpo kātabbo.</blockquote>
    <p>${tr('应在四路交会之处为如来建塔。','A stupa for the Tathāgata should be built at a crossroads.')}</p>
    <p>${tr('本站选读《大般涅槃经》5.11.9，以了解纪念佛陀的传统。段中说的是建塔；康提寺院的历史另见地点资料。巴利文据 SuttaCentral，现代释文由本站整理。','This editorial reading on commemorating the Buddha comes from Mahāparinibbāna Sutta 5.11.9. It concerns building a stupa. For the history of the Kandy temple, see the site records. Pāli from SuttaCentral, with modern renderings prepared for this guide.')}
    <a href="https://suttacentral.net/dn16/pli/ms#5.11.9">${tr('核对巴利文','Check the Pāli text')}</a></p>
    <a data-kandy-return href="${back}#kandy-relic">${tr('返回供奉与参访','Return to worship and visiting')}</a></article>`;
}
