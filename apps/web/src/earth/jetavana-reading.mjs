export function jetavanaGuide(tr, readHref) {
  return `<section aria-labelledby="jetavana-guide"><h2 id="jetavana-guide" tabindex="-1">${tr('舍卫城外的祇园','Jetavana outside the ancient city')}</h2>
    <p>${tr('在印度考古局的平面图上找 Saheth 和 Maheth。Saheth 是祇园遗址，Maheth 是古舍卫城城址。本条地图点标记今日祇园公园范围。','On the Archaeological Survey of India plan, locate Saheth and Maheth. Saheth is the monastic site of Jetavana. Maheth is the ancient city of Shravasti. The directory point marks the present park at Jetavana.')}
    <a href="#source-jetavana-asi">${tr('考古局平面图与说明','Archaeological Survey plan and notes')}</a> · <a href="#source-jetavana-map">${tr('公园参考点','Park map point')}</a></p>
    <nav aria-label="${tr('祇园观察点','Jetavana observations')}"><a href="#jetavana-shrines">${tr('看寺基','Explore the shrine foundations')}</a><a href="#jetavana-tank">${tr('看西北部塔池','Explore the northwestern stupa and tank')}</a></nav>
    <section><h3 id="jetavana-shrines" tabindex="-1">${tr('寺基与香室传统','Shrine foundations and the Fragrant Chamber tradition')}</h3>
    <p>${tr('园内可辨认台基和地基。第二号寺常与香室（Gandha Kuṭi）联系起来。遗址研究将这里露出的最早部分定在笈多时期，更早居处的原址仍难确定。','Plinths and foundations survive in the park. Temple 2 is traditionally identified with the Fragrant Chamber (Gandha Kuṭi). A study dates its earliest exposed remains to the Gupta period. The site of the earlier dwelling is uncertain.')}
    <a href="#source-jetavana-archaeology">${tr('查第二号寺的断代','Check the dating of Temple 2')}</a></p>
    <figure aria-labelledby="jetavana-plan-caption" style="max-width:20rem;margin:1rem 0">
      <div data-jetavana-enclosure aria-hidden="true" style="box-sizing:border-box;width:100%;aspect-ratio:34.50 / 26.70;border:4px double currentColor"></div>
      <figcaption id="jetavana-plan-caption">${tr('第二号寺围墙的长宽比例。长 34.50 米，宽 26.70 米，据考古局记录以矩形示意。图仅表达两边的比例；内部殿堂的位置和墙高待测。','Proportions of the enclosure around Temple 2. The Archaeological Survey records a length of 34.50 m and a width of 26.70 m. The rectangle compares these two dimensions. Interior layout and wall heights are outside its scope.')}
      <a href="#source-jetavana-asi">${tr('尺寸出处','Source of dimensions')}</a></figcaption>
    </figure>
    <a data-jetavana-read href="${readHref}">${tr('读《金刚经》开篇的园名','Read the name of the grove in the Diamond Sutra')}</a></section>
    <section><h3 id="jetavana-tank" tabindex="-1">${tr('西北部的塔与水池','The stupa and tank in the northwest')}</h3>
    <p>${tr('考古局在祇园范围西北部记录了一组佛塔和水池遗存。对照平面图，留意这组遗存与寺院整体的关系。园内各段的当日通行以现场安排为准。','The Archaeological Survey records a stupa-and-tank complex in the northwestern part of the site. Use the plan to place these remains within the monastic grounds. Access to individual areas depends on arrangements on site.')}</p>
    <a href="#jetavana-shrines">${tr('回到寺基观察点','Return to the shrine foundations')}</a></section></section>`;
}

export function jetavanaPassage(tr, back) {
  return `<article><h2 id="jetavana-reading" tabindex="-1">${tr('《金刚经》中的祇园','Jetavana in the Diamond Sutra')}</h2>
    <blockquote lang="zh-Hant">如是我聞。一時佛在舍衛國祇樹給孤獨園。</blockquote>
    <p>${tr('我听说，有一次佛陀住在舍卫国的祇树给孤独园。经文交代了说法的园林，第二号寺的断代则来自考古研究。','Thus I heard. On one occasion the Buddha was staying in Jeta’s Grove, Anāthapiṇḍika’s Park, at Shravasti. The text names the grove. Dating Temple 2 depends on the archaeological evidence.')}</p>
    <p>${tr('鸠摩罗什译《金刚般若波罗蜜经》，大正藏第8册，第235号，748页下栏第20行。现代释文由本站整理。','Kumārajīva’s Chinese Diamond Sutra, Taishō volume 8, text 235, page 748c, line 20. Modern rendering prepared for this guide.')}
    <a href="https://dlbs.liberal.ntu.edu.tw/BDLM/sutra/html/T08/T08n0235.htm">${tr('核对经文','Consult the source text')}</a></p>
    <a data-jetavana-return href="${back}#jetavana-shrines">${tr('返回祇园寺基观察点','Return to the shrine foundations')}</a></article>`;
}
