export function oselingGuide(tr, readHref) {
  const stops=[
    ['wheel','转经轮','Prayer wheel','从停车处沿主路走，先经过转经轮。中心的介绍说明，传统上沿轮上真言书写的方向顺时针转动。','From the car park, the main path passes the prayer wheel. The centre explains that it is traditionally turned clockwise, following the direction of the written mantra.'],
    ['stupa','佛塔','Stupa','沿主路再走一段，佛塔在左边。从塔边看下一段的路标。','A little farther along the main path, the stupa is on the left. Pick up the signposted route from here.'],
    ['medicine','药师佛像','Medicine Buddha','从塔边往绿度母水池的途中可见药师佛像。在这一站可选读《药师经》第一大愿。','The signed route from the stupa to Green Tara’s pond passes the Medicine Buddha statue. Pause here to read from the first great vow.'],
    ['tara','绿度母水池','Green Tara’s pond','绿度母像位于池边，这是中心参访说明所列路线的末站。中心请访客保持安静，尊重闭关者的私人区域。','The Green Tara statue at the pond is the last stop in the centre’s route description. The centre asks visitors to keep quiet and respect private retreat areas.']
  ];
  return `<section aria-labelledby="oseling-guide"><h2 id="oseling-guide" tabindex="-1">${tr('阿尔普哈拉山地 · O Sel Ling 的四处观察点','Four stops at O Sel Ling in the Alpujarra')}</h2>
    <p>${tr('O Sel Ling 建于1980年，位于西班牙格拉纳达省内华达山脉南坡。下列顺序取自中心的访客路线。地图参考点仅定位中心，步道坡度、长度和当日路况请向中心查询。','Founded in 1980, O Sel Ling is on the southern side of the Sierra Nevada in Granada, Spain. The sequence follows the centre’s visitor route. The map locates the centre. Consult it directly about gradients, distances and conditions on the day.')}
    <a href="#source-oseling-centre">${tr('中心介绍','About the centre')}</a> · <a href="#source-oseling-visit">${tr('西班牙语路线与参访须知','Spanish route and visitor guidance')}</a> · <a href="#source-oseling-map">${tr('参考点出处','Map point source')}</a></p>
    <nav aria-label="${tr('选择观察点','Choose a stop')}">${stops.map(([id,zh,en])=>`<a href="#oseling-${id}">${tr(zh,en)}</a>`).join(' ')}</nav>
    <ol>${stops.map(([id,zh,en,detail,english])=>`<li><h3 id="oseling-${id}" tabindex="-1">${tr(zh,en)}</h3><p>${tr(detail,english)}</p>${id==='medicine'?`<a data-oseling-read href="${readHref}">${tr('读药师佛第一大愿','Read from the Medicine Buddha’s first great vow')}</a>`:''}</li>`).join('')}</ol></section>`;
}

export function oselingPassage(tr, back) {
  return `<article><h2 id="oseling-reading" tabindex="-1">${tr('药师佛第一大愿','The Medicine Buddha’s first great vow')}</h2>
    <blockquote lang="zh-Hant">自身光明，熾然照曜無量無數無邊世界。</blockquote>
    <p>${tr('愿自己身上的光辉照亮无量、无数、无边的世界。此句写的是药师佛对未来成佛时的发愿。','May the light from my body shine upon immeasurable, countless, boundless worlds. The line describes the Medicine Buddha’s aspiration for his future awakening.')}</p>
    <p>${tr('为药师佛像观察点选读玄奘译《药师琉璃光如来本愿功德经》，大正藏第14册、第450号，第一大愿。现代释文由本站整理。','This reading for the statue is from the first great vow in Xuanzang’s Chinese Medicine Buddha Sutra, Taishō volume 14, text 450. Modern renderings are editorial.')}
    <a href="https://buddhism.lib.ntu.edu.tw/FULLTEXT/sutra/chi_pdf/sutra9/T14n0450.pdf">${tr('核对经文','Consult the source text')}</a></p>
    <a data-oseling-return href="${back}#oseling-medicine">${tr('返回药师佛像观察点','Return to the Medicine Buddha statue')}</a></article>`;
}
