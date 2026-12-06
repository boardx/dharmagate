export const lhasaReport = {id:'lhasa-periodic-report',institution:'UNESCO World Heritage Centre',title:'Third-cycle periodic report · section II · geographical information',kind:'map-reference',href:'https://whc.unesco.org/document/217143'};

export function lhasaGuide(tr, readHref) {
  return '<section><h2 id="lhasa-guide" tabindex="-1">'+tr('在拉萨分别读两处遗产','Two places in the Lhasa heritage ensemble')+'</h2>'+
    '<nav><a href="#lhasa-potala">'+tr('布达拉宫','Potala Palace')+'</a> · <a href="#lhasa-jokhang">'+tr('大昭寺','Jokhang Temple')+'</a></nav>'+
    '<h3 id="lhasa-potala">'+tr('布达拉宫 · 红山上的冬宫','Potala Palace on Red Mountain')+'</h3><p>'+
    tr('布达拉宫的红宫、白宫和附属建筑共同构成冬宫建筑群。遗产档案中约三千七百米的海拔描述红山上的宫群环境。山门、殿堂地坪的实测高度仍待核。','The Red Palace, White Palace and associated buildings formed the winter palace. UNESCO’s approximate elevation of 3,700 metres describes the Red Mountain setting. Surveyed heights for entrances and hall floors remain unknown.')+
    ' <a href="#source-UNESCO-WHC-707">'+tr('读遗产档案','Read the heritage record')+'</a></p>'+
    '<h3 id="lhasa-jokhang">'+tr('大昭寺 · 单独列名的寺院','Jokhang, a separately listed monastery')+'</h3><p>'+
    tr('大昭寺作为独立的构成部分列入同一遗产。名录的坐标表和第三轮定期报告给出了不同的寺院坐标。报告称表列点在缓冲区外，提出北纬29.65311、东经91.13215。两份记录可对照查阅；现场入口尚待确认。','Jokhang is a separate component of the same heritage property. The third-cycle report flags the point in the listing as outside the buffer zone and proposes 29.65311° N, 91.13215° E. Both records are available for comparison. The visitor entrance awaits verification.')+
    ' <a href="#source-UNESCO-WHC-707-maps">'+tr('查构成部分坐标表','Check the component coordinates')+'</a> · <a href="#source-lhasa-periodic-report">'+tr('查定期报告更正说明','Read the proposed correction')+'</a></p>'+
    '<a data-lhasa-read href="'+readHref+'">'+tr('读藏文大藏经所传《心经》的结尾','Read the closing mantra in the Tibetan canonical Heart Sūtra')+'</a></section>';
}

export function lhasaPassage(tr, back) {
  return '<article><h2 id="lhasa-reading" tabindex="-1">'+tr('《心经》 · 藏文大藏经中的般若经','The Heart Sūtra in the Tibetan Kangyur')+'</h2>'+
    '<p>Toh 21 · Degé Kangyur · 84000</p><blockquote lang="sa-Latn">tadyathā gate gate pāragate pārasaṃgate bodhi svāhā</blockquote><p>'+
    tr('84000 以德格《甘珠尔》文本为主要依据，列出经末的梵语真言。可结合译介，读观自在如何回应舍利子的提问。本段提供藏传经典阅读背景，两处遗产的具体写本与仪轨待考。','The 84000 edition uses the Degé Kangyur as its principal witness and gives the Sanskrit mantra near the end. Read it alongside Avalokiteśvara’s answer to Śāriputra. Manuscripts and rites specific to the two Lhasa sites await documentation.')+
    '</p><a href="https://84000.co/translation/toh21.pdf">'+tr('核对 84000 译本与版本说明','Read the 84000 edition and its textual notes')+'</a> · '+
    '<a data-lhasa-return href="'+back+'#lhasa-guide">'+tr('返回拉萨两处遗产导览','Return to the guide to the two Lhasa sites')+'</a></article>';
}
