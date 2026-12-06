export function dhagpoGuide(tr, readHref) {
  return `<section aria-labelledby="dhagpo-guide"><h2 id="dhagpo-guide" tabindex="-1">${tr('从研究院到极乐园','From the Institute to Sukhavati Garden')}</h2>
    <p>${tr('Dhagpo Kagyu Ling 位于法国多尔多涅省 Saint-Léon-sur-Vézère 的 Landrevie。地图采用中心联络页公布的到访参考点。','Dhagpo Kagyu Ling is at Landrevie in Saint-Léon-sur-Vézère, Dordogne. The map uses the arrival coordinates published by the centre.')} <a href="#source-dhagpo-contact">${tr('中心位置与到访资料','Centre location and directions')}</a></p>
    <nav aria-label="${tr('观察点','Observations')}"><a href="#dhagpo-institute">${tr('研究院与图书馆','Institute and library')}</a><a href="#dhagpo-garden">${tr('极乐园','Sukhavati Garden')}</a></nav>
    <section><h3 id="dhagpo-institute" tabindex="-1">${tr('研究院与图书馆','Institute and library')}</h3>
    <p>${tr('访客导览介绍了佛教典籍从西藏来到法国的历程。研究院内有一尊大型佛像；中心安排在教学时段以外参观研究院。希望了解馆藏的访客可请图书馆员引导。','The self-guided panels trace the journey of Buddhist texts from Tibet to France. The Institute houses a large Buddha statue and welcomes visitors outside teaching sessions. Visitors interested in the library collections can ask the librarians for a tour.')} <a href="#source-dhagpo-visit">${tr('中心参访指南','Centre visitor guide')}</a></p></section>
    <section><h3 id="dhagpo-garden" tabindex="-1">${tr('研究院后方的极乐园','Sukhavati Garden behind the Institute')}</h3>
    <p>${tr('中心的静思步道通往研究院后方的极乐园（Jardin de Sukhavati）。园中设有佛塔，是一处户外禅修空间。可对照园方说明，读一段解释园名的经文。','The centre’s meditative path leads to the Jardin de Sukhavati behind the Institute. Its stupas stand in an outdoor space for meditation. Read the garden account alongside a short passage on its name.')} <a href="#source-dhagpo-garden">${tr('园方说明','Garden account')}</a></p>
    <a data-dhagpo-read href="${readHref}">${tr('读《阿弥陀经》中的极乐世界','Read about Sukhāvatī in the Amitābha Sutra')}</a></section></section>`;
}

export function dhagpoPassage(tr, back) {
  return `<article><h2 id="dhagpo-reading" tabindex="-1">${tr('园名与经文中的极乐','The garden’s name and Sukhāvatī in the sutra')}</h2>
    <blockquote lang="zh-Hant">有世界名曰極樂。其土有佛，號阿彌陀。</blockquote>
    <p>${tr('经文说，有一个世界名叫极乐，那里有一位佛名为阿弥陀。Sukhāvatī 是这个佛国的梵文名。','There is a world named Bliss. In that land is a Buddha named Amitābha. Sukhāvatī is the Sanskrit name of that Buddha land.')}</p>
    <p>${tr('为阅读园名，本站选取鸠摩罗什译《佛说阿弥陀经》中的两句，大正藏第12册、第366号、346页下栏。现代释文由本站整理。','For the garden stop, this guide selects two phrases from Kumārajīva’s Chinese Amitābha Sutra, Taishō volume 12, text 366, page 346c. Modern renderings are editorial.')}
    <a href="https://dlbs.liberal.ntu.edu.tw/BDLM/sutra/html/T12/T12n0366.htm">${tr('核对经文','Consult the source text')}</a></p>
    <a data-dhagpo-return href="${back}#dhagpo-garden">${tr('返回极乐园观察点','Return to Sukhavati Garden')}</a></article>`;
}
