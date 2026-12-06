export function xuedouGuide(tr, readHref) {
  return `<section aria-labelledby="xuedou-guide"><h2 id="xuedou-guide" tabindex="-1">${tr('资圣禅寺与寺后弥勒坐像','Zisheng Chan Temple and the hillside Maitreya')}</h2>
    <ol><li><h3>${tr('山中的雪窦寺','Xuedou Temple on the mountain')}</h3>
    <p>${tr('雪窦寺全称雪窦资圣禅寺，位于宁波奉化溪口的雪窦山中。地图参考点取自寺院范围；实地入口及通行安排待核。','Xuedou Zisheng Chan Temple stands on Mount Xuedou at Xikou in Ningbo’s Fenghua District. The map point identifies the temple grounds. Entrances and access arrangements await on-site verification.')}
    <a href="#source-xuedou-temple">${tr('寺院资料','Temple profile')}</a> · <a href="#source-xuedou-map">${tr('参考点出处','Map point source')}</a></p></li>
    <li><h3>${tr('寺后的弥勒坐像','The seated Maitreya behind the temple')}</h3>
    <p>${tr('文化和旅游部将这尊露天铜像定位在寺后山腰。读到这里，可以留意寺院与山坡的相对位置，再读经中关于弥勒形像的一句。','The Ministry of Culture and Tourism locates the outdoor bronze figure on the hillside behind the temple. Notice the relationship between the temple and the slope, then read a line about contemplating Maitreya’s image.')}
    <a href="#source-xuedou-hillside">${tr('溪口景区资料','Xikou scenic area record')}</a></p></li></ol>
    <a data-xuedou-read href="${readHref}">${tr('读《观弥勒菩萨上生兜率天经》','Read a passage on contemplating Maitreya')}</a></section>`;
}

export function xuedouPassage(tr, back) {
  return `<article><h2 id="xuedou-reading" tabindex="-1">${tr('观像与称名','Contemplating the image and reciting the name')}</h2>
    <blockquote lang="zh-Hant">應當繫念念佛形像，稱彌勒名。</blockquote>
    <p>${tr('经中说，应专心忆念佛的形像，称念弥勒的名号。','The passage asks the reader to keep the Buddha’s image in mind and recite Maitreya’s name.')}</p>
    <p>${tr('《佛说观弥勒菩萨上生兜率天经》，大正藏第14册，第452号，420页上栏。本页选段，标点与释文由本站整理。','Selected from the Sutra on Maitreya Bodhisattva’s Rebirth in Tuṣita Heaven, Taishō volume 14, text 452, page 420a. Punctuation and the modern rendering are editorial.')}
    <a href="https://dlbs.liberal.ntu.edu.tw/FULLTEXT/sutra/T/T14n0452.pdf">${tr('核对原文','Check the source text')}</a></p>
    <a data-xuedou-return href="${back}#xuedou-guide">${tr('返回雪窦寺导览','Return to the Xuedou Temple guide')}</a></article>`;
}
