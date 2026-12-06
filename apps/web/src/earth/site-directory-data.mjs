import {newportPosition} from './newport-reading.mjs';
import {talmagePosition} from './talmage-reading.mjs';
import {samyelingPosition} from './samyeling-reading.mjs';
import {haeinsaPosition} from './haeinsa-reading.mjs';
import {hermitagePosition} from './suan-mokkh-reading.mjs';
import {sarnathPosition} from './sarnath-guide.mjs';
import {firstFiveEvidence} from './first-five-evidence.mjs';
import {regionalReviews} from './regional-position-review.mjs';
import {secondFiveEvidence} from './second-five-evidence.mjs';
import {labrangPosition} from './labrang-guide.mjs';
import {bailinPosition} from './bailin-guide.mjs';
import {guoqingPosition} from './guoqing-guide.mjs';
import {campusPath} from './nalanda-campus-model.mjs';

// Stable identifiers and Chinese place names from the 2026-11-29 project directory.
// English names are directory labels. Source-referenced points identify sites, separately from their local route entrances.
import {bayonPosition} from './bayon-reading.mjs';

import {brighthillPosition} from './brighthill-reading.mjs';

export const sites = [
  {id: "DG-01", position:firstFiveEvidence["DG-01"].position, walkUrl:"/monastery/earth/sites/DG-01#first-walk", name: "四川峨眉山·报国寺至金顶", english: "Mount Emei · Baoguo Temple to the Golden Summit", region: "asia"},
  {id: "DG-02", position:{latitude:29.987683, longitude:122.382349, sourceId:"puji-dila"}, name: "浙江舟山普陀山·普济寺一带", english: "Mount Putuo, Zhoushan · Puji Temple area", region: "asia"},
  {id: "DG-03", name: "陕西终南山北麓·草堂寺与净业寺", english: "Northern Zhongnan Mountains · Caotang Temple and Jingye Temple", region: "asia"},
  {id: "DG-04", position:regionalReviews["DG-04"].position, name: "山西五台山·台怀镇", english: "Mount Wutai · Taihuai", region: "asia"},
  {id: "DG-05", position:{latitude:30.48333,longitude:117.8,sourceId:"jiuhuajie-geonames"}, name: "安徽九华山·九华街", english: "Mount Jiuhua · Jiuhua Street", region: "asia"},
  {id: "DG-06", position:guoqingPosition, name: "浙江天台山·国清寺", english: "Mount Tiantai · Guoqing Temple", region: "asia"},
  {id: "DG-07", position:{latitude:29.60112,longitude:115.94407,sourceId:"donglin-mapcarta"}, name: "江西庐山西麓·东林寺", english: "Western Mount Lu · Donglin Temple", region: "asia"},
  {id: "DG-08", position:{latitude:34+30/60+26.06/3600,longitude:112+56/60+7.85/3600,sourceId:"shaolin-nomination"}, name: "河南嵩山·少林寺与初祖庵", english: "Mount Song · Shaolin Temple and Chuzu Hermitage", region: "asia"},
  {id: "DG-09", name: "湖北黄梅·四祖寺与五祖寺", english: "Huangmei · Fourth and Fifth Patriarch temples", region: "asia"},
  {id: "DG-10", position:{latitude:24.64903,longitude:113.63207,sourceId:"nanhua-mapcarta"}, name: "广东韶关曹溪·南华禅寺", english: "Caoxi, Shaoguan · Nanhua Temple", region: "asia"},
  {id: "DG-11", position:{latitude:24.8097,longitude:113.30701,sourceId:"yunmen-osm"}, name: "广东乳源·云门山大觉禅寺", english: "Ruyuan · Yunmen Dajue Temple", region: "asia"},
  {id: "DG-12", position:{latitude:29.096806, longitude:115.573892, sourceId:"yunju-dila"}, name: "江西永修·云居山真如禅寺", english: "Mount Yunju · Zhenru Temple", region: "asia"},
  {id: "DG-13", position:bailinPosition, name: "河北赵县·柏林禅寺", english: "Zhao County · Bailin Temple", region: "asia"},
  {id: "DG-14", position:{latitude:32.15374,longitude:118.95284,sourceId:"qixia-mapcarta"}, name: "江苏南京·栖霞山栖霞寺", english: "Mount Qixia, Nanjing · Qixia Temple", region: "asia"},
  {id: "DG-15", position:{latitude:30.2428,longitude:120.0968,sourceId:"lingyin-osm"}, name: "浙江杭州·灵隐寺与飞来峰", english: "Hangzhou · Lingyin Temple and Feilai Peak", region: "asia"},
  {id: "DG-16", position:{latitude:29.68738,longitude:121.21745,sourceId:"xuedou-map"}, name: "浙江奉化·雪窦山雪窦寺", english: "Mount Xuedou · Xuedou Temple", region: "asia"},
  {id: "DG-17", position:{latitude:25.9739,longitude:100.35849,sourceId:"jizu-peak-osm"}, name: "云南大理宾川·鸡足山", english: "Binchuan, Dali · Mount Jizu", region: "asia"},
  {id: "DG-18", position:regionalReviews["DG-18"].position, name: "重庆大足·宝顶山石刻", english: "Dazu · Baodingshan rock carvings", region: "asia"},
  {id: "DG-19", name: "西藏拉萨·布达拉宫与大昭寺", english: "Lhasa · Potala Palace and Jokhang Temple", region: "asia"},
  {id: "DG-20", position:labrangPosition, name: "甘肃夏河·拉卜楞寺", english: "Xiahe · Labrang Monastery", region: "asia"},
  {id: "DG-21", position:{latitude:21.99191,longitude:100.80495,sourceId:"zongfo-osm"}, name: "云南景洪·西双版纳总佛寺", english: "Jinghong · Xishuangbanna General Buddhist Temple", region: "asia"},
  {id: "DG-22", name: "香港大屿山·宝莲禅寺与昂坪", english: "Lantau Island · Po Lin Monastery and Ngong Ping", region: "asia"},
  {id: "DG-23", position:firstFiveEvidence["DG-23"].position, walkUrl:"/monastery/earth/sites/DG-23#first-walk", name: "新北金山·法鼓山", english: "Jinshan, New Taipei · Dharma Drum Mountain", region: "asia"},
  {id: "DG-24", walkUrl:"/monastery/earth/sites/DG-24#first-walk", position:secondFiveEvidence["DG-24"].position, name: "高雄大树·佛光山与佛陀纪念馆", english: "Dashu, Kaohsiung · Fo Guang Shan and Buddha Museum", region: "asia"},
  {id: "DG-25", walkUrl:"/monastery/earth/sites/DG-25#first-walk", position:secondFiveEvidence["DG-25"].position, name: "比哈尔·菩提伽耶摩诃菩提寺", english: "Bodh Gaya, Bihar · Mahabodhi Temple", region: "asia"},
  {id: "DG-26", position:sarnathPosition, name: "瓦拉纳西·鹿野苑", english: "Varanasi · Sarnath", region: "asia"},
  {id: "DG-27", position:{latitude:26.739155556,longitude:83.890525,sourceId:"kushinagar-nma"}, name: "北方邦·拘尸那罗涅槃寺", english: "Kushinagar · Mahaparinirvana Temple", region: "asia"},
  {id: "DG-28", position:regionalReviews["DG-28"].position, walkUrl:campusPath, name: "比哈尔·王舍城与那烂陀遗址", english: "Bihar · Rajgir and the ruins of Nalanda", region: "asia"},
  {id: "DG-29", position:{latitude:27.50855,longitude:82.03904,sourceId:"jetavana-map"}, name: "北方邦·舍卫城祇园一带", english: "Shravasti · Jetavana area", region: "asia"},
  {id: "DG-30", walkUrl:"/monastery/earth/sites/DG-30#first-walk", position:secondFiveEvidence["DG-30"].position, name: "喜马偕尔邦·达兰萨拉麦克劳德甘杰与 Tushita", english: "McLeod Ganj, Dharamsala · Tushita Meditation Centre", region: "asia"},
  {id: "DG-31", position:{latitude:34.05655,longitude:77.66675,sourceId:"thiksey-osm"}, name: "拉达克列城·提克西寺", english: "Leh, Ladakh · Thiksey Monastery", region: "asia"},
  {id: "DG-32", position:regionalReviews["DG-32"].position, name: "蓝毗尼·摩耶夫人寺与国际寺院区", english: "Lumbini · Maya Devi Temple and the international monastic zone", region: "asia"},
  {id: "DG-33", position:{latitude:27.721111111,longitude:85.364166667,sourceId:"boudha-whc"}, name: "加德满都·博达哈佛塔", english: "Kathmandu · Boudhanath Stupa", region: "asia"},
  {id: "DG-34", name: "帕罗·塔克桑寺（虎穴寺）", english: "Paro · Taktsang (Tiger’s Nest)", region: "asia"},
  {id: "DG-35", position:{
    latitude:8+20/60, longitude:80+23/60, sourceId:"anuradhapura-maps",
    listing:{component:"200", latitudeText:"N8 19 60", longitudeText:"E80 22 60",
      description:{zh:"世界遗产中心为阿努拉德普勒圣城整体登记的参考点。", en:"The World Heritage Centre lists this point for the Sacred City of Anuradhapura as a whole."}},
  }, name: "阿努拉德普勒·圣城", english: "Anuradhapura · Sacred City", region: "asia"},
  {id: "DG-36", position:{latitude:7.29362,longitude:80.64135,sourceId:"kandy-map"}, name: "康提·佛牙寺", english: "Kandy · Temple of the Tooth", region: "asia"},
  {id: "DG-37", position:{latitude:6.99749,longitude:80.17262,sourceId:"nissarana-map"}, name: "米提里加拉·Nissarana Vanaya", english: "Mitirigala · Nissarana Vanaya", region: "asia"},
  {id: "DG-38", position:{latitude:18.7831,longitude:98.95258,sourceId:"umong-osm"}, name: "清迈·乌蒙寺", english: "Chiang Mai · Wat Umong", region: "asia"},
  {id: "DG-39", position:{latitude:15.16518,longitude:104.77612,sourceId:"nanachat-map"}, name: "乌汶·国际森林寺 Wat Pah Nanachat", english: "Ubon Ratchathani · Wat Pah Nanachat", region: "asia"},
  {id: "DG-40", position:hermitagePosition, name: "素叻他尼猜亚·解脱园国际禅修中心", english: "Chaiya, Surat Thani · Suan Mokkh International Dharma Hermitage", region: "asia"},
  {id: "DG-41", position:{latitude:19.5292117,longitude:98.0816168,sourceId:"tam-wua-map"}, name: "夜丰颂·Wat Pa Tam Wua", english: "Mae Hong Son · Wat Pa Tam Wua", region: "asia"},
  {id: "DG-42", position:{latitude:14+20/60+52.008/3600,longitude:100+33/60+38.016/3600,sourceId:"ayutthaya-maps"}, name: "大城·大城历史公园", english: "Ayutthaya · Historical Park", region: "asia"},
  {id: "DG-43", position:{latitude:21.148889,longitude:94.884444,sourceId:"bagan-component-one"}, name: "曼德勒省·蒲甘塔林", english: "Mandalay Region · Bagan", region: "asia"},
  {id: "DG-44", position:{latitude:16.81389,longitude:96.15697,sourceId:"mahasi-map"}, name: "仰光·马哈希禅修中心", english: "Yangon · Mahasi Meditation Centre", region: "asia"},
  {id: "DG-45", position:{latitude:19+53/60+20.004/3600,longitude:102+7/60+59.988/3600,sourceId:"UNESCO-WHC-479"}, name: "琅勃拉邦·香通寺与古城", english: "Luang Prabang · Wat Xieng Thong and the old town", region: "asia"},
  {id: "DG-46", position:bayonPosition, name: "暹粒·吴哥通王城与巴戎寺", english: "Siem Reap · Angkor Thom and Bayon", region: "asia"},
  {id: "DG-47", position:{latitude:16.43855,longitude:107.57299,sourceId:"tuhieu-location"}, name: "顺化·慈孝寺", english: "Huế · Từ Hiếu Pagoda", region: "asia"},
  {id: "DG-48", position:{latitude:21+9/60+11.22/3600,longitude:106+42/60+55.69/3600,sourceId:"yentu-components"}, name: "广宁·安子山", english: "Quảng Ninh · Yên Tử", region: "asia"},
  {id: "DG-49", position:regionalReviews["DG-49"].position, name: "中爪哇马格朗·婆罗浮屠", english: "Magelang, Central Java · Borobudur", region: "asia"},
  {id: "DG-50", position:{latitude:5.39972,longitude:100.27389,sourceId:"kekloksi-osm"}, name: "槟城亚依淡·极乐寺", english: "Air Itam, Penang · Kek Lok Si", region: "asia"},
  {id: "DG-51", position:brighthillPosition, name: "光明山普觉禅寺", english: "Kong Meng San Phor Kark See Monastery", region: "asia"},
  {id: "DG-52", position:firstFiveEvidence["DG-52"].position, walkUrl:"/monastery/earth/sites/DG-52#first-walk", name: "和歌山·高野山", english: "Wakayama · Mount Kōya", region: "asia"},
  {id: "DG-53", position:{latitude:36.05569,longitude:136.35607,sourceId:"eiheiji-osm"}, name: "福井·永平寺", english: "Fukui · Eiheiji", region: "asia"},
  {id: "DG-54", position:{latitude:34+54/60+50/3600,longitude:135+48/60+27/3600,sourceId:"manpukuji-map"}, name: "京都宇治·黄檗山万福寺", english: "Uji, Kyoto · Manpukuji", region: "asia"},
  {id: "DG-55", position:{latitude:35.3320244,longitude:139.5552687,sourceId:"kenchoji-map"}, name: "神奈川镰仓·建长寺", english: "Kamakura · Kenchōji", region: "asia"},
  {id: "DG-56", position:{latitude:35+4/60+14.46/3600,longitude:135+50/60+29.02/3600,sourceId:"UNESCO-WHC-688-maps"}, name: "滋贺与京都交界·比叡山延历寺", english: "Shiga and Kyoto · Enryakuji on Mount Hiei", region: "asia"},
  {id: "DG-57", walkUrl:"/monastery/earth/sites/DG-57#first-walk", position:secondFiveEvidence["DG-57"].position, name: "全罗南道顺天·松广寺", english: "Suncheon · Songgwangsa", region: "asia"},
  {id: "DG-58", position:haeinsaPosition, name: "庆尚南道陕川·海印寺", english: "Hapcheon · Haeinsa", region: "asia"},
  {id: "DG-59", walkUrl:"/monastery/earth/sites/DG-59#first-walk", position:secondFiveEvidence["DG-59"].position, name: "庆尚南道梁山·通度寺", english: "Yangsan · Tongdosa", region: "asia"},
  {id: "DG-60", position:{latitude:47+12/60+13/3600,longitude:102+50/60+27/3600,sourceId:"erdene-summary"}, name: "哈拉和林·额尔德尼召与鄂尔浑谷地", english: "Kharkhorin · Erdene Zuu and the Orkhon Valley", region: "asia"},
  {id: "DG-61", position:firstFiveEvidence["DG-61"].position, walkUrl:"/monastery/earth/sites/DG-61#first-walk", name: "多尔多涅与吉伦特一带·法国梅村", english: "Dordogne and Gironde · Plum Village", region: "europe"},
  {id: "DG-62", position:{latitude:44.999555,longitude:1.061211,sourceId:"dhagpo-contact"}, name: "多尔多涅·Dhagpo Kagyu Ling", english: "Dordogne · Dhagpo Kagyu Ling", region: "europe"},
  {id: "DG-63", position:{latitude:51.79221,longitude:-0.52152,sourceId:"amaravati-map"}, name: "赫特福德郡·阿玛拉瓦蒂寺", english: "Hertfordshire · Amaravati Buddhist Monastery", region: "europe"},
  {id: "DG-64", position:samyelingPosition, name: "苏格兰埃斯克河谷·萨姆耶林", english: "Eskdalemuir · Samye Ling", region: "europe"},
  {id: "DG-65", position:{latitude:52.63569,longitude:13.302834,sourceId:"frohnau-map"}, name: "柏林弗罗瑙·佛教之家", english: "Frohnau, Berlin · Buddhist House", region: "europe"},
  {id: "DG-66", position:{latitude:43.43055,longitude:10.56091,sourceId:"pomaia-map"}, name: "托斯卡纳波马亚·宗喀巴喇嘛学院", english: "Pomaia, Tuscany · Lama Tzong Khapa Institute", region: "europe"},
  {id: "DG-67", position:{latitude:36.93902,longitude:-3.38562,sourceId:"oseling-map"}, name: "格拉纳达阿尔普哈拉·O Sel Ling", english: "Alpujarra, Granada · O Sel Ling", region: "europe"},
  {id: "DG-68", position:{latitude:47.43659,longitude:8.80269,sourceId:"rikon-osm"}, name: "苏黎世州里孔·西藏研究院与寺院", english: "Rikon, Zürich · Tibet Institute", region: "europe"},
  {id: "DG-69", position:talmagePosition, name: "加州塔尔梅奇·万佛圣城", english: "Talmage, California · City of Ten Thousand Buddhas", region: "north-america"},
  {id: "DG-70", position:{latitude:36.2335,longitude:-121.5503,sourceId:"tassajara-location"}, name: "加州大瑟尔内陆·塔萨哈拉禅山中心", english: "Inland Big Sur, California · Tassajara Zen Mountain Center", region: "north-america"},
  {id: "DG-71", position:firstFiveEvidence["DG-71"].position, walkUrl:"/monastery/earth/sites/DG-71#first-walk", name: "加州埃斯孔迪多·鹿苑寺", english: "Escondido, California · Deer Park Monastery", region: "north-america"},
  {id: "DG-72", position:newportPosition, name: "华盛顿州纽波特·舍卫寺 Sravasti Abbey", english: "Newport, Washington · Sravasti Abbey", region: "north-america"},
  {id: "DG-73", position:{latitude:42+27.07/60,longitude:-(72+7.47/60),sourceId:"ims-coordinates"}, name: "马萨诸塞州巴雷·内观禅修协会 IMS", english: "Barre, Massachusetts · Insight Meditation Society", region: "north-america"},
  {id: "DG-74", position:{latitude:50.43143, longitude:-120.18494, sourceId:"birken-osm"}, name: "不列颠哥伦比亚·Birken 森林寺", english: "British Columbia · Birken Forest Monastery", region: "north-america"},
  {id: "DG-75", position:{latitude:-23.5856617, longitude:-46.8824662, sourceId:"zulai-map"}, name: "圣保罗州科蒂亚·如来寺 Zu Lai", english: "Cotia, São Paulo · Zu Lai Temple", region: "south-america"},
  {id: "DG-76", position:{latitude:-(29+29/60+30.840/3600), longitude:-(50+44/60+25.836/3600), sourceId:"khadro-ling-wikidata"}, name: "南里奥格兰德州三冠市·Khadro Ling", english: "Três Coroas, Rio Grande do Sul · Khadro Ling", region: "south-america"},
  {id: "DG-77", position:{latitude:-32.4149366, longitude:116.0093429, sourceId:"bswa-bodhinyana-directions"}, name: "西澳塞彭坦·菩提林寺 Bodhinyana", english: "Serpentine, Western Australia · Bodhinyana Monastery", region: "oceania"},
  {id: "DG-78", position:{latitude:-(34+28/60), longitude:150+50/60+55/3600, sourceId:"nantien-wikidata"}, name: "新南威尔士伍伦贡·南天寺", english: "Wollongong, New South Wales · Nan Tien Temple", region: "oceania"},
  {id: "DG-79", name: "下哈特斯托克斯谷·Bodhinyanarama", english: "Stokes Valley, Lower Hutt · Bodhinyanarama", region: "oceania"},
  {id: "DG-80", position:{latitude:-(25+49/60+29/3600), longitude:28+43/60+59/3600, sourceId:"za-nanhua-wikidata"}, name: "布龙克霍斯特斯普雷特·南华寺", english: "Bronkhorstspruit · Nan Hua Temple", region: "africa"},
  {id: "DG-81", name: "恩德培加鲁加·乌干达佛教中心", english: "Garuga, Entebbe · Uganda Buddhist Centre", region: "africa"},
];

// The first five are named in EARTH-25.02–06 and the next five in EARTH-26.02–06.
export const rankedSiteIds = new Set([
  'DG-52', 'DG-23', 'DG-61', 'DG-71', 'DG-01',
  'DG-57', 'DG-59', 'DG-24', 'DG-30', 'DG-25',
]);

export const emeiPlaces = [
  {id: "EMEI-C01", name: "报国寺"},
  {id: "EMEI-C02", name: "伏虎寺"},
  {id: "EMEI-C03", name: "雷音寺"},
  {id: "EMEI-C04", name: "纯阳殿"},
  {id: "EMEI-C05", name: "神水阁"},
  {id: "EMEI-C06", name: "中峰寺"},
  {id: "EMEI-C07", name: "广福寺"},
  {id: "EMEI-C08", name: "清音阁"},
  {id: "EMEI-C09", name: "白龙洞"},
  {id: "EMEI-C10", name: "牛心寺"},
  {id: "EMEI-C11", name: "洪椿坪"},
  {id: "EMEI-C12", name: "天池峰"},
  {id: "EMEI-C13", name: "九龙洞"},
  {id: "EMEI-C14", name: "仙峰寺"},
  {id: "EMEI-C15", name: "遇仙寺"},
  {id: "EMEI-C16", name: "万年寺"},
  {id: "EMEI-C17", name: "初殿"},
  {id: "EMEI-C18", name: "长生坪"},
  {id: "EMEI-C19", name: "洗象池"},
  {id: "EMEI-C20", name: "华严顶"},
  {id: "EMEI-C21", name: "雷洞坪"},
  {id: "EMEI-C22", name: "接引殿"},
  {id: "EMEI-C23", name: "卧云庵"},
  {id: "EMEI-C24", name: "太子坪"},
  {id: "EMEI-C25", name: "金顶"},
  {id: "EMEI-C26", name: "万佛顶"},
];
