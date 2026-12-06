export function manpukujiGuide(tr, readHref) {
  return `<section aria-labelledby="manpukuji-guide"><h2 id="manpukuji-guide" tabindex="-1">${tr('宇治万福寺 · 从三殿轴线到斋堂','Manpukuji in Uji · From the three halls to the refectory')}</h2>
    <p>${tr('京都府宇治市的万福寺是日本黄檗宗大本山，创建于1661年。地图参考点标记这处寺院。','Founded in 1661 in Uji, Kyoto Prefecture, Manpukuji is the head temple of Japan’s Ōbaku school. The map point locates the temple.')} <a href="#source-manpukuji-temple">${tr('寺院介绍','Temple overview')}</a> · <a href="#source-manpukuji-map">${tr('参考点出处','Map point source')}</a></p>
    <nav aria-label="${tr('选择观察点','Choose an observation')}"><a href="#manpukuji-axis">${tr('三殿轴线','The three halls')}</a><a href="#manpukuji-refectory">${tr('斋堂与开梆','Refectory and fish gong')}</a></nav>
    <section><h3 id="manpukuji-axis" tabindex="-1">${tr('沿中轴辨认三殿','Read the line of halls')}</h3>
    <ol><li>${tr('天王殿：先辨认寺方称为弥勒佛的布袋坐像。','Tennō-den (Heavenly Kings Hall). The seated Hotei figure is venerated here as Maitreya.')}</li><li>${tr('大雄宝殿：在天王殿后方，是中轴上的主殿。','Daiō Hōden (Main Hall). It lies beyond Tennō-den on the same axis.')}</li><li>${tr('法堂：再往后，三殿排列成一直线。','Hattō (Dharma Hall). This is the third hall along the same line.')}</li></ol>
    <a href="#source-manpukuji-layout">${tr('对照寺方境内图','Consult the temple’s grounds guide')}</a> · <a href="#manpukuji-refectory">${tr('看斋堂前的信号器','Explore the instruments at the refectory')}</a></section>
    <section><h3 id="manpukuji-refectory" tabindex="-1">${tr('斋堂前的开梆与云版','The instruments outside the refectory')}</h3>
    <p>${tr('寺方在斋堂（禅悦堂）前标出开梆和云版。开梆是一件悬挂的鱼形木制器具。读图时，可将斋堂的日常作务和中轴三殿的布局联系起来。现场可通行区域依寺方安排。','The temple’s guide places the kaipan and unpan outside the refectory, also called Zen’etsu-dō. The kaipan is a suspended wooden instrument shaped like a fish. Locate the refectory alongside the main halls to see where communal meals fit into the grounds. Check with the temple about access on site.')}</p>
    <a data-manpukuji-read href="${readHref}">${tr('选读受食五观','Read a reflection before a meal')}</a></section></section>`;
}

export function manpukujiPassage(tr, back) {
  return `<article><h2 id="manpukuji-reading" tabindex="-1">${tr('一钵饭从何而来','Where a meal comes from')}</h2>
    <blockquote lang="zh-Hant">一計功多少，量彼來處。</blockquote>
    <p>${tr('第一观是想一想，这顿饭凝聚了多少劳动，又是从哪里来的。','The first reflection asks how much work went into this food, and where it came from.')}</p>
    <p>${tr('本站为斋堂观察点选取《新受戒比丘六念五观法》受食五观的第一句（卍续藏 X59，第1099号）。标点与现代释文由本站整理。','For this refectory stop, the guide selects the first of the five meal reflections in the Manual of Six Recollections and Five Contemplations for Newly Ordained Monks, Xuzangjing volume 59, text 1099. Punctuation and modern renderings are editorial.')}
    <a href="https://buddhism.lib.ntu.edu.tw/FULLTEXT/sutra/X/X59n1099.pdf">${tr('核对原文','Consult the source text')}</a></p>
    <a data-manpukuji-return href="${back}#manpukuji-refectory">${tr('返回斋堂观察点','Return to the refectory observation')}</a></article>`;
}
