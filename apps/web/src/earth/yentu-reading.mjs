export function yentuGuide(tr, readHref) {
  return `<section aria-labelledby="yentu-guide"><h2 id="yentu-guide" tabindex="-1">${tr('安子山 · 从山中寺院读竹林禅','Yên Tử · Mountain temples and the Bamboo Forest tradition')}</h2>
    <p>${tr('在越南东北部，安子山与陈仁宗和十三世纪兴起的竹林禅派有关。世界遗产由多处组成，本导览聚焦广宁安子山的两处构成地。','In northeastern Viet Nam, Yên Tử Mountain is associated with Trần Nhân Tông and the emergence of Trúc Lâm (Bamboo Forest) Buddhism in the thirteenth century. This guide focuses on two parts of the wider World Heritage property in Quảng Ninh.')} <a href="#source-yentu-heritage">${tr('世界遗产说明','World Heritage record')}</a></p>
    <nav aria-label="${tr('选择构成地','Choose a component')}"><a href="#yentu-lan">Chùa Lân</a><a href="#yentu-hoa">Hoa Yên</a></nav>
    <section><h3 id="yentu-lan" tabindex="-1">Chùa Lân · 1732-003</h3><p>${tr('在遗产地图中先找 Chùa Lân（1732-003），再向北找 Hoa Yên（1732-004）。两处各有独立边界和参考点。这个顺序方便对照地图；登山交通及当日开放请查现场安排。','On the heritage map, locate Chùa Lân (1732-003), then look north for Hoa Yên (1732-004). Each has its own boundary and reference point. These stops guide map reading. Mountain transport and access depend on local arrangements.')}
    <a href="#source-yentu-components">${tr('查两处边界与参考点','Find both property boundaries and points')}</a> · <a href="#yentu-hoa">${tr('转到 Hoa Yên','Continue to Hoa Yên')}</a></p></section>
    <section><h3 id="yentu-hoa" tabindex="-1">Hoa Yên · 1732-004</h3><p>${tr('本条地图点采用 Hoa Yên 寺遗迹群的登记坐标，定位范围是整个构成地。越南汉喃研究者将陈仁宗在此的修行与他对日常生活的禅学思考联系起来。','The directory marker uses the registered reference coordinates for the Hoa Yên Pagoda relic cluster. The point represents the component as a whole. Vietnamese scholarship connects Trần Nhân Tông’s time at Hoa Yên with his writing on Zen in daily life.')}
    <a href="#source-yentu-verse">${tr('越南汉喃研究院资料','Institute of Hán-Nôm Studies')}</a></p>
    <a data-yentu-read href="${readHref}">${tr('对读陈仁宗的偈与《金刚经》','Read Trần Nhân Tông’s verse alongside the Diamond Sutra')}</a></section></section>`;
}
export function yentuPassage(tr, back) {
  return `<article><h2 id="yentu-reading" tabindex="-1">${tr('《居尘乐道赋》与《金刚经》','A verse on daily life and the Diamond Sutra')}</h2>
    <p>${tr('陈仁宗《居尘乐道赋》结偈第三句','Third line of the closing verse of Trần Nhân Tông’s Cư trần lạc đạo phú')}</p>
    <blockquote lang="zh-Hant">家中有寶休尋覓</blockquote><p lang="vi">Gia trung hữu bảo hưu tầm mịch.</p>
    <p>${tr('家中已有宝物，何须四处寻找。','There is treasure at home already. Why go searching?')} <a href="https://hannom.vass.gov.vn/nghien-cuu-van-ban/tu-hai-bai-phu-nom-va-mot-so-bai-tho-chu-han-cua-duc-vua-tran-nhan-tong-1258-1308-tim-hieu-tu-tuong-506339">${tr('核对原偈','Consult the verse')}</a></p>
    <p>${tr('本站另选《金刚般若波罗蜜经》中的一句对读（大正藏 T235，750b23）。','Alongside the verse, this guide selects a line from the Diamond Sutra (Taishō 235, 750b23).')}</p>
    <blockquote lang="zh-Hant">應生無所住心。</blockquote><p>${tr('应生起无所执著的心。','Give rise to a mind that clings to nothing.')} <a href="https://21dzk.l.u-tokyo.ac.jp/SAT2018/T0235.html">${tr('核对经文','Consult the sutra')}</a></p>
    <a data-yentu-return href="${back}#yentu-hoa">${tr('返回 Hoa Yên 遗迹群','Return to the Hoa Yên relic cluster')}</a></article>`;
}
