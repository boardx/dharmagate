export function nanachatGuide(tr, readHref) {
  return `<section aria-labelledby="nanachat-guide"><h2 id="nanachat-guide" tabindex="-1">${tr('Bung Wai 村的国际森林寺','The International Forest Monastery at Bung Wai')}</h2>
    <p>${tr('Wat Pah Nanachat 位于泰国东北乌汶府 Warin Chamrab 的 Bung Wai 村。1975 年，阿姜查在自己的 Wat Nong Pah Pong 附近创立这处分院，让使用英语的修学者能在上座部森林传统中受训。','Wat Pah Nanachat stands at Bung Wai in Warin Chamrab, Ubon Ratchathani Province. Ajahn Chah founded it in 1975 near his monastery Wat Nong Pah Pong, to offer English speakers training in the Theravāda forest tradition.')}
    <a href="#source-nanachat-monastery">${tr('寺院自述','Monastery history')}</a> · <a href="#source-nanachat-map">${tr('寺院地图参考点','Monastery map point')}</a></p>
    <nav aria-label="${tr('选择导览主题','Choose a guide topic')}"><a href="#nanachat-morning">${tr('清晨的共同作务','Shared work at dawn')}</a><a href="#nanachat-practice">${tr('林中的经行与静坐','Walking and sitting in the forest')}</a></nav>
    <section><h3 id="nanachat-morning" tabindex="-1">${tr('清晨的共同作务','Shared work at dawn')}</h3>
    <p>${tr('寺方的常住作息从清晨集会、诵念和静坐开始。天亮后僧众外出托钵，留宿的在家众则扫地或在厨房帮忙，稍后共进斋饭。作息表面向留宿修学者，预约与当日安排请查寺方说明。','The community gathers before dawn for chanting and meditation. At first light the monks leave on alms round. Lay guests sweep or help in the kitchen before the meal. This routine is for resident guests. Consult the monastery about arranging a stay.')}
    <a href="#source-nanachat-visit">${tr('住寺须知与作息','Guest information and routine')}</a></p></section>
    <section><h3 id="nanachat-practice" tabindex="-1">${tr('林中的经行与静坐','Walking and sitting in the forest')}</h3>
    <p>${tr('寺方为个人修习留出时间，并提到森林中的个人住处及禅堂。住众在其中经行、静坐。地名坐标只定位到寺院；个人住处的访问须依寺方安排。','The monastery sets aside time for individual practice and describes sitting and walking meditation at residents’ forest huts or in meditation halls. The map point locates the monastery. Visits to residential areas are subject to the community’s arrangements.')}</p>
    <a data-nanachat-read href="${readHref}">${tr('读《经行经》一段','Read a line on walking meditation')}</a></section></section>`;
}

export function nanachatPassage(tr, back) {
  return `<article><h2 id="nanachat-reading" tabindex="-1">${tr('经行所得的定 · 增支部 5.29','Concentration in walking meditation · AN 5.29')}</h2>
    <blockquote lang="pi">caṅkamādhigato samādhi ciraṭṭhitiko hoti.</blockquote>
    <p>${tr('由经行获得的定，能持续长久。','Concentration gained through walking meditation lasts a long time.')}</p>
    <p>${tr('《经行经》列举经行的五种利益，此处选读第1.3段的末句。巴利文据 SuttaCentral，中英文释文由本站整理。','The Caṅkama Sutta names five benefits of walking meditation. This is the final clause of segment 1.3. Pāli from SuttaCentral, with translations prepared for this guide.')}
    <a href="https://suttacentral.net/an5.29/pli/ms#1.3">${tr('核对巴利文','Check the Pāli text')}</a></p>
    <a data-nanachat-return href="${back}#nanachat-practice">${tr('回到林中修习导览','Return to the forest practice guide')}</a></article>`;
}
