const edition = 'https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T10/T10n0279.xml#L30313-L30316';

export function borobudurGuide(tr, readHref) {
  const stops = [
    ['compound', tr('主寺与遗产组群', 'The main temple within the heritage complex'),
      tr('地图点 592-001 位于婆罗浮屠主寺。帕翁寺与门杜寺属同一遗产组群，各有独立位置。以下两个观察点均在主寺。', 'The map point marks Borobudur Temple, component 592-001. Pawon and Mendut have separate locations in the same heritage complex. Both observations below concern the main temple.'), 'UNESCO-WHC-592-maps'],
    ['gallery', tr('方形回廊中的善财参访', 'Sudhana’s search in the square galleries'),
      tr('在第二至第四回廊，石刻借《华严经·入法界品》的故事表现善财求法。可从“向老师发问”读入一段经文。本条介绍叙事题材，具体浮雕编号与原位对应仍待核实。', 'The second through fourth galleries trace Sudhana’s search for teachers in narrative reliefs drawn from the Gaṇḍavyūha. Read one of his questions below. The correspondence with an individual carved panel awaits verification.'), 'borobudur-relief-report'],
    ['platform', tr('圆台上的镂空佛塔', 'The pierced stupas on the circular platforms'),
      tr('回廊之上，三层圆台围绕中央大塔。由下往上，镂空小塔分别有三十二、二十四、十六座。现场登临范围与票务依管理方安排。', 'Three circular platforms surround the central stupa above the galleries. From the lowest upward, they carry 32, 24 and 16 pierced stupas. Check the operator’s current arrangements for access.'), 'borobudur-restoration'],
  ];
  const jump = ([id, label]) => '<a href="#boro-' + id + '">' + label + '</a>';
  const diagram = '<svg role="img" aria-label="' + tr('方形台地围合上部圆台与中央大塔的平面示意','Diagram of square terraces around the circular platforms and central stupa') + '" viewBox="0 0 200 200" width="200" height="200" style="max-width:100%;height:auto"><g fill="none" stroke="#68503b" stroke-width="2"><rect x="8" y="8" width="184" height="184"/><rect x="21" y="21" width="158" height="158"/><circle cx="100" cy="100" r="66"/><circle cx="100" cy="100" r="50"/><circle cx="100" cy="100" r="34"/></g><circle cx="100" cy="100" r="14" fill="#68503b"/></svg>';
  return '<section id="boro-guide" tabindex="-1"><h2>' + tr('婆罗浮屠主寺观察路线','Observing the main temple at Borobudur') +
    '</h2><details><summary>' + tr('展开台地与圆台示意','Open the terrace diagram') + '</summary>' + diagram + '<p>' +
    tr('方框标示回廊所在的方形台地，三圈代表上层圆台，中央为大塔。图按建筑类型绘制，台地比例、出入口和行走路线请另查现场图。', 'The squares stand for the tiers containing the galleries. Three circles mark the upper platforms around the central stupa. The diagram shows architectural types. Consult site plans for dimensions, entrances and walking routes.') +
    '</p></details><ol>' + stops.map(stop => '<li>' + jump(stop) + '</li>').join('') + '</ol>' +
    stops.map(([id,label,description,source],i) => '<section><h3 tabindex="-1" id="boro-' + id + '">' + label + '</h3><p>' + description + ' <a href="#source-' + source + '">' + tr('查看来源','View source') + '</a></p>' +
      (id==='gallery' ? '<p><a data-boro-read href="' + readHref + '">' + tr('读善财问德云比丘','Read Sudhana’s question to the monk') + '</a></p>' : '') +
      (id==='platform' ? '<p><a href="#source-borobudur-park-visit">' + tr('查看参访资料','Check visitor information') + '</a></p>' : '') +
      '<p>' + (i+1<stops.length ? jump(stops[i+1]) : '<a href="#boro-guide">' + tr('返回观察路线','Return to the observation route') + '</a>') + '</p></section>').join('') + '</section>';
}

export function borobudurPassage(tr, back) {
  return '<article><h2 id="boro-reading" tabindex="-1">' + tr('善财向德云比丘发问','Sudhana asks a monk how to practise') +
    '</h2><p>' + tr('实叉难陀译《大方广佛华严经·入法界品》','The Gaṇḍavyūha in Śikṣānanda’s Chinese translation of the Avataṃsaka Sūtra') +
    ' · CBETA T10n0279 · 0334a21</p><blockquote lang="zh-Hant">菩薩云何學菩薩行？云何修菩薩行？</blockquote><p>' +
    tr('善财见到德云比丘，问应当怎样学习和实践菩萨行。阅读这两个问题，再回到回廊观察善财寻访善知识的题材。','After meeting the monk, Sudhana asks how a bodhisattva learns the bodhisattva’s conduct and puts it into practice. Take those two questions back to the account of his search for teachers in the galleries.') +
    '</p><p><a href="' + edition + '">' + tr('核对汉文行号及上下文','Check the Chinese text in context') +
    '</a></p><a data-boro-return href="' + back + '#boro-gallery">' + tr('返回善财浮雕回廊','Return to the Sudhana galleries') + '</a></article>';
}
