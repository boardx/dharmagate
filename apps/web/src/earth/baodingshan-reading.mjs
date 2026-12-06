export const dazuPanorama='https://www.dzskyjy.cn/web/column/col5008981.html';

export function baodingshanGuide(tr, readHref) {
  return `<section aria-labelledby="dazu-guide"><h2 id="dazu-guide" tabindex="-1">${tr('大佛湾 · 两龛细读','Great Buddha Bend · Two carvings in detail')}</h2>
    <p>${tr('先看卧佛如何与山崖相接，再到第15号龛辨认一组日常生活场景。以下顺序供线上阅读；现场通行请遵循景区指引。','First look at how the reclining Buddha meets the cliff, then turn to the scenes of family life at niche 15. These stops give a reading order. Follow local directions on site.')}</p>
    <nav aria-label="${tr('选择龛位','Choose a carving')}"><a href="#dazu-niche-11">${tr('第11号 · 卧佛','No. 11 · Reclining Buddha')}</a><a href="#dazu-niche-15">${tr('第15号 · 父母恩','No. 15 · Parental kindness')}</a></nav>
    <section><h3 id="dazu-niche-11" tabindex="-1">${tr('第11号 · 释迦涅槃圣迹图','No. 11 · Śākyamuni entering nirvana')}</h3><p>${tr('先看佛像的眼睛，再看右肩与地面相接处。佛身向右侧卧，下半身隐入崖际，眼睛微闭。','Look at the eyes, then notice where the right shoulder meets the ground. The Buddha lies on his right side with nearly closed eyes. His lower body disappears into the cliff.')}</p>
    <a href="#source-dazu-niches">${tr('龛位与造像说明','Niche and sculpture record')}</a> · <a href="#dazu-niche-15">${tr('下一龛：父母恩','Next carving · Parental kindness')}</a></section>
    <section><h3 id="dazu-niche-15" tabindex="-1">${tr('第15号 · 父母恩重经变相','No. 15 · Scenes of parental kindness')}</h3><p>${tr('先找中央祈子的场面，再辨认两侧的十组造像，每侧各五组。怀胎、临产、哺育和远行时的牵挂，都以人物动作表现。','Begin with the central prayer for a child. Five groups on each side show the work of raising a child, from pregnancy and childbirth to nursing and the worry that follows a child’s departure.')}</p>
    <a href="#source-dazu-niches">${tr('十组造像资料','Record of the ten groups')}</a> · <a data-dazu-read href="${readHref}">${tr('选读《父母恩难报经》','Read a passage on parents’ kindness')}</a></section>
    <p><a data-dazu-panorama href="${dazuPanorama}" target="_blank" rel="noopener noreferrer">${tr('打开研究院「全景大足」（新标签页）','Open the Academy’s Dazu panorama (new tab)')}</a> · <a href="#dazu-guide">${tr('返回两龛导览','Return to the two carvings')}</a></p></section>`;
}

export function baodingshanPassage(tr, back) {
  return `<article><h2 id="dazu-reading" tabindex="-1">${tr('父母养育 · 第15号龛延伸阅读','Caring for a child · Reading alongside niche 15')}</h2>
    <blockquote lang="zh-Hant">父母於子，有大增益，乳餔長養，隨時將育。</blockquote>
    <p>${tr('父母给孩子许多帮助，喂养他们，随着成长时时照料。','Parents give their children great help, feeding and raising them and tending to their needs as they grow.')}</p>
    <p>${tr('本站从《佛说父母恩难报经》（大正藏第16册，第684号）选取这段，与造像主题对读。关于第15号龛的题记及所用文本，可另读下列石刻研究。','This editorial selection from Taishō volume 16, text 684, accompanies the theme of the carvings. The inscriptions and source texts used at niche 15 are discussed in the separate study below.')}</p>
    <p><a href="https://dlbs.liberal.ntu.edu.tw/FULLTEXT/sutra/chi_pdf/sutra9/T16n0684.pdf">${tr('核对经文','Consult the sutra')}</a> · <a href="https://sp.dila.edu.tw/journal_detail/48/52.htm">${tr('第15号龛文本研究','Research on the niche’s source texts')}</a></p>
    <a data-dazu-return href="${back}#dazu-niche-15">${tr('回到第15号龛','Return to niche 15')}</a></article>`;
}
