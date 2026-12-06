export const baganSources=[
  {id:'bagan-unesco',title:'Bagan',institution:'UNESCO World Heritage Centre',kind:'heritage-record',href:'https://whc.unesco.org/en/list/1588/'},
  {id:'bagan-component-one',title:'Bagan · Maps and components',institution:'UNESCO World Heritage Centre',kind:'map-reference',href:'https://whc.unesco.org/en/list/1588/maps/'},
  {id:'bagan-nomination',title:'Bagan · World Heritage Nomination Dossier',institution:'Republic of the Union of Myanmar',kind:'institutional-inventory',href:'https://whc.unesco.org/document/166328'}
];

export function baganGuide(t,readHref){
  return `<section><h2 id="bagan-guide" tabindex="-1">${t('蒲甘塔林 · 从河曲读到陶板','Bagan · From the river bend to a narrative plaque')}</h2>
<nav><a href="#bagan-river">${t('伊洛瓦底江河曲','Ayeyarwady river bend')}</a> · <a href="#bagan-ananda">${t('阿难陀寺的本生故事','Birth stories at Ananda')}</a></nav>
<h3 id="bagan-river" tabindex="-1">${t('八个片区共享的一片宗教地景','Eight components of one sacred landscape')}</h3>
<p>${t('蒲甘位于缅甸中部伊洛瓦底江的河曲。寺院、佛塔、壁画和铭文共同见证了在此造塔修福的传统。看地图时，先辨认遗产范围里的八个片区；本站标记采用第一片区的参考坐标。','Bagan occupies a bend of the Ayeyarwady in central Myanmar. Temples, stupas, murals and inscriptions record centuries of merit making here. Trace the eight components on the heritage map. The directory marker uses the reference point for Component 1.')}
<a href="#source-bagan-component-one">${t('查遗产片区地图','Check the component maps')}</a></p>
<h3 id="bagan-ananda" tabindex="-1">${t('阿难陀寺 · 在陶板上讲本生故事','Ananda Temple · Birth stories in ceramic')}</h3>
<p>${t('缅甸提交的遗产档案记有阿难陀寺及其带铭文的本生故事陶板。把视野从整片塔林收近到一块陶板，留意图像与文字如何一起讲述佛陀前生的故事。','Myanmar’s nomination dossier describes inscribed Jātaka plaques at Ananda Temple. Move from the scale of the landscape to a single tile and consider how an image and its inscription could tell a story of a former life of the Buddha.')}
<a href="#source-bagan-nomination">${t('查缅甸申报档案','Consult Myanmar’s nomination dossier')}</a></p>
<p><a data-bagan-read href="${readHref}">${t('读须大拏王子思量布施的偈颂','Read the verse on Vessantara’s resolve to give')}</a> · <a href="#site-title">${t('返回蒲甘档案','Return to the Bagan archive')}</a></p></section>`;
}

export function baganPassage(t,back){
  return `<article><h2 id="bagan-reading" tabindex="-1">${t('须大拏王子的童年 · 《所行藏》','The childhood of Vessantara · Cariyāpiṭaka')}</h2>
<p>Vessantaracariya · Cp 9:12.1–4</p>
<blockquote lang="pi">Yadāhaṁ dārako homi,<br>jātiyā aṭṭhavassiko;<br>Tadā nisajja pāsāde,<br>dānaṁ dātuṁ vicintayiṁ.</blockquote>
<p>${t('大意：我年幼时，八岁那年，坐在宫中，思量应当布施。','In this verse the speaker remembers sitting in the palace at eight years old, considering what he might give.')}</p>
<p>${t('这一巴利偈颂可与寺院的本生故事题材对读。具体陶板的场景与铭文须按文物逐件核查。','Read the Pāli verse alongside the temple’s wider theme of the Buddha’s former lives. Identifying a particular tile requires its own inscription or catalogue record.')}</p>
<p><a href="https://suttacentral.net/cp9/pli/ms#12.1" target="_blank" rel="noopener">SuttaCentral · ${t('巴利原文','Pāli text')}</a> · <a href="https://suttacentral.net/cp9/en/sujato#12.1" target="_blank" rel="noopener">${t('对读苏加托英译','Compare Bhikkhu Sujato’s translation')}</a></p>
<a data-bagan-return href="${back}#bagan-ananda">${t('返回阿难陀寺陶板','Return to the Ananda plaques')}</a></article>`;
}
