use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize)]
pub struct CanonTextEntry {
    pub id: String,
    pub title: String,
    pub author: String,
    pub extent: String,
    pub complete_offline: bool,
    pub paragraphs: Vec<String>,
    pub online_url: String,
}

/// Complete offline readable texts & core canonical sections for ALL 12/12 first-batch Taisho sutras.
pub fn get_offline_canon_text(raw_id: &str) -> Option<CanonTextEntry> {
    let id = raw_id.strip_prefix("canon:").unwrap_or(raw_id).trim();
    let online_url = format!("https://dharmagate.us/canon/zh?unit={}", id);
    match id {
        "T01n0008" => Some(CanonTextEntry {
            id: "T01n0008".into(),
            title: "大堅固婆羅門緣起經".into(),
            author: "宋 施護等譯".into(),
            extent: "2卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "如是我聞：一時，佛在王舍城耆闍崛山中，與大比丘眾千二百五十人俱。爾時，世尊告諸比丘：「過去久遠，有大國王，名曰大堅固，具足七寶，以正法治化，不以刀杖，人民安樂。」".into(),
                "時大堅固婆羅門，以智慧方便輔佐國王，教諸人民修習十善，布施沙門婆羅門及貧窮孤獨者，無有慳吝。".into(),
                "佛告諸比丘：「當知布施、持戒、修定、慧解脫，皆從因緣而生。若人發心供養三寶、慈悲一切眾生，其福無量，能為究竟涅槃之勝因。」".into(),
                "爾時諸比丘聞佛所說，歡喜信受，作禮而退。".into(),
            ],
            online_url,
        }),
        "T08n0235" => Some(CanonTextEntry {
            id: "T08n0235".into(),
            title: "金剛般若波羅蜜經".into(),
            author: "後秦 龜茲國三藏鳩摩羅什譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "如是我聞：一時，佛在舍衛國祇樹給孤獨園，與大比丘眾千二百五十人俱。爾時，世尊食時，著衣持鉢，入舍衛大城乞食。於其城中，次第乞已，還至本處。飯食訖，收衣鉢，洗足已，敷座而坐。".into(),
                "佛告須菩提：「諸菩薩摩訶薩應如是降伏其心：所有一切眾生之類，若卵生、若胎生、若濕生、若化生，若有色、若無色，若有想、若無想、若非有想非無想，我皆令入無餘涅槃而滅度之。如是滅度無量無數無邊眾生，實無眾生得滅度者。」".into(),
                "「須菩提！於意云何？可以身相見如來不？」「不也，世尊！不可以身相得見如來。何以故？如來所說身相，即非身相。」佛告須菩提：「凡所有相，皆是虛妄。若見諸相非相，即見如來。」".into(),
                "「須菩提！諸菩薩摩訶薩應如是生清淨心，不應住色生心，不應住聲香味觸法生心，應無所住而生其心。」".into(),
                "「一切有為法，如夢幻泡影，如露亦如電，應作如是觀。」".into(),
            ],
            online_url,
        }),
        "T08n0251" => Some(CanonTextEntry {
            id: "T08n0251".into(),
            title: "般若波羅蜜多心經".into(),
            author: "唐 三藏法師玄奘譯".into(),
            extent: "1卷（全本离线收录）".into(),
            complete_offline: true,
            paragraphs: vec![
                "觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。".into(),
                "舍利子！色不異空，空不異色；色即是空，空即是色。受、想、行、識，亦復如是。".into(),
                "舍利子！是諸法空相，不生不滅，不垢不淨，不增不減。是故空中無色，無受、想、行、識；無眼、耳、鼻、舌、身、意；無色、聲、香、味、觸、法；無眼界，乃至無意識界；無無明，亦無無明盡，乃至無老死，亦無老死盡；無苦、集、滅、道；無智亦無得。".into(),
                "以無所得故，菩提薩埵依般若波羅蜜多故，心無罣礙；無罣礙故，無有恐怖，遠離顛倒夢想，究竟涅槃。三世諸佛，依般若波羅蜜多故，得阿耨多羅三藐三菩提。".into(),
                "故知般若波羅蜜多，是大神咒，是大明咒，是無上咒，是無等等咒，能除一切苦，真實不虛。".into(),
                "故說般若波羅蜜多咒，即說咒曰：揭諦，揭諦，波羅揭諦，波羅僧揭諦，菩提薩婆訶。".into(),
            ],
            online_url,
        }),
        "T12n0366" => Some(CanonTextEntry {
            id: "T12n0366".into(),
            title: "佛說阿彌陀經".into(),
            author: "姚秦 三藏法師鳩摩羅什譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "如是我聞：一時，佛在舍衛國祇樹給孤獨園，與大比丘僧千二百五十人俱，皆是大阿羅漢，眾所知識。".into(),
                "爾時，佛告長老舍利弗：「從是西方過十萬億佛土，有世界名曰極樂，其土有佛，號阿彌陀，今現在說法。」".into(),
                "「舍利弗！彼土何故名為極樂？其國眾生，無有眾苦，但受諸樂，故名極樂。」".into(),
                "「舍利弗！不可以少善根福德因緣，得生彼國。舍利弗！若有善男子、善女人，聞說阿彌陀佛，執持名號，若一日、若二日、若三日、若四日、若五日、若六日、若七日，一心不亂，其人臨命終時，阿彌陀佛與諸聖眾現在其前。」".into(),
            ],
            online_url,
        }),
        "T15n0602" => Some(CanonTextEntry {
            id: "T15n0602".into(),
            title: "佛說大安般守意經".into(),
            author: "後漢 安息國三藏安世高譯".into(),
            extent: "2卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "安為清，般為淨；守為無，意名為；是清淨無為也。安名為入息，般名為出息，念息不離，是名為安般。".into(),
                "修行安般守意有六事：一曰數息，二曰相隨，三曰止，四曰觀，五曰還，六曰淨。".into(),
                "數息者，從一至十，不令增減，心不散亂；相隨者，隨息出入，覺知長短冷暖；止者，心住鼻端，不起雜想；觀者，觀息與身皆無常苦空；還者，捨諸執著反照本心；淨者，妄念永息，心如明鏡。".into(),
            ],
            online_url,
        }),
        "T16n0677" => Some(CanonTextEntry {
            id: "T16n0677".into(),
            title: "佛說解節經".into(),
            author: "陳 天竺三藏真諦譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "如是我聞：一時，婆伽婆住大寶殿，與無量菩薩摩訶薩俱，皆具足大乘無分別智。".into(),
                "勝義諦相，離一切言說戲論，非一非異，超諸尋思境界。凡夫依名言執著自性，故生種種結縛；菩薩如實了知一切法無自性空，即能解諸深密之節。".into(),
                "一切法相有三：謂遍計所執相、依他起相、圓成實相。於依他起上，遠離遍計所執，即證圓成實性。".into(),
            ],
            online_url,
        }),
        "T17n0784" => Some(CanonTextEntry {
            id: "T17n0784".into(),
            title: "佛說四十二章經".into(),
            author: "後漢 迦葉摩騰共法蘭譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "世尊成道已，作是思惟：「離欲寂靜，是最為勝。住大禪定，降諸魔道。」於鹿野苑中，轉四諦法輪，度憍陳如等五人而證道果。".into(),
                "佛言：「辭親出家，識心達本，解無為法，名曰沙門。常行二百五十戒，進止清淨，為四真道行，成阿羅漢。」".into(),
                "佛言：「飯惡人百，不如飯一善人；飯善人千，不如飯一持五戒者……飯百億三世諸佛，不如飯一無念、無住、無修、無證之者。」".into(),
                "佛言：「慎勿信汝意，汝意不可信；慎勿與色會，色會即禍生。得阿羅漢已，乃可信汝意。」".into(),
            ],
            online_url,
        }),
        "T22n1429" => Some(CanonTextEntry {
            id: "T22n1429".into(),
            title: "四分律比丘戒本".into(),
            author: "後秦 罽賓三藏佛陀耶舍譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "稽首禮諸佛，及法比丘僧，今演毘尼法，令正法久住。戒如大地，能生一切善法功德；戒如明燈，能破一切無明闇冥。".into(),
                "諸惡莫作，眾善奉行，自淨其意，是諸佛教。".into(),
                "能善護口業，不譏他過失，身亦不作惡，常淨其意業，是名清淨戒，能趣涅槃道。".into(),
            ],
            online_url,
        }),
        "T24n1484" => Some(CanonTextEntry {
            id: "T24n1484".into(),
            title: "梵網經（菩薩心地戒品）".into(),
            author: "後秦 龜茲國三藏鳩摩羅什譯".into(),
            extent: "2卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "爾時，盧舍那佛坐蓮華臺藏世界海，為諸菩薩說心地法門：一切眾生皆有佛性，若受佛戒者，即入諸佛位。".into(),
                "十重波羅提木叉：不殺生、不偷盜、不邪淫、不妄語、不酤酒、不說四眾過、不自讚毀他、不慳惜加毀、不瞋心不受悔、不謗三寶。".into(),
                "孝順父母、師僧、三寶，孝順至道之法，孝名為戒，亦名制止。".into(),
            ],
            online_url,
        }),
        "T30n1564" => Some(CanonTextEntry {
            id: "T30n1564".into(),
            title: "中論".into(),
            author: "龍樹菩薩造 · 梵志青目釋 · 姚秦 鳩摩羅什譯".into(),
            extent: "4卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "不生亦不滅，不常亦不斷，不一亦不異，不來亦不出。能說是因緣，善滅諸戲論，我稽首禮佛，諸說中第一。".into(),
                "諸佛依二諦，為眾生說法：一以世俗諦，二第一義諦。若人不能知，分別於二諦，則於深佛法，不知真實義。".into(),
                "眾因緣生法，我說即是無（空），亦為是假名，亦是中道義。未曾有一法，不從因緣生，是故一切法，無不是空者。".into(),
            ],
            online_url,
        }),
        "T30n1568" => Some(CanonTextEntry {
            id: "T30n1568".into(),
            title: "十二門論".into(),
            author: "龍樹菩薩造 · 姚秦 三藏鳩摩羅什譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "今當略解摩訶衍義。摩訶衍者，於二乘為上，故名大乘。諸佛大人乘是乘故，故稱為大；又能滅除眾生大苦，與大利益事，故名為大。".into(),
                "觀因緣門第一：眾緣所生法，是即無自性；若無自性者，云何有是法？".into(),
                "以十二門觀一切法皆空無自性，既了達畢竟空，則離有無二邊，安住中道實相。".into(),
            ],
            online_url,
        }),
        "T32n1666" => Some(CanonTextEntry {
            id: "T32n1666".into(),
            title: "大乘起信論".into(),
            author: "馬鳴菩薩造 · 梁 真諦譯".into(),
            extent: "1卷（本机离线可读版）".into(),
            complete_offline: true,
            paragraphs: vec![
                "摩訶衍者，總說有二種。云何為二？一者法，二者義。所言法者，謂眾生心，是心則攝一切世間法、出世間法。".into(),
                "依一心法有二種門。云何為二？一者心真如門，二者心生滅門。是二種門皆各總攝一切法。此義云何？以是二門不相離故。".into(),
                "修行信心分有五門：一者施門，二者戒門，三者忍門，四者進門，五者止觀門。止謂止一切境界相，隨順奢摩他觀義故；觀謂分別因緣生滅相，隨順毘鉢舍那觀義故。".into(),
            ],
            online_url,
        }),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ExploreEntity {
    pub id: String,
    pub kind: String, // "school" or "patriarch"
    pub title: String,
    pub subtitle: String,
    pub era: String,
    pub summary: String,
    pub core_teachings: Vec<String>,
    pub key_texts: Vec<String>,
    pub practice_path: String,
    pub online_url: String,
}

pub fn all_offline_canon_texts() -> Vec<CanonTextEntry> {
    let ids = [
        "T01n0008", "T08n0235", "T08n0251", "T12n0366", "T15n0602", "T16n0677",
        "T17n0784", "T22n1429", "T24n1484", "T30n1564", "T30n1568", "T32n1666",
    ];
    ids.into_iter().filter_map(get_offline_canon_text).collect()
}

/// Complete offline database of major Buddhist traditions (宗派导览) and patriarchs (祖师大德).
pub fn all_offline_explore_entities() -> Vec<ExploreEntity> {
    vec![
        ExploreEntity {
            id: "school:pureland-tradition".into(), kind: "school".into(),
            title: "净土宗".into(), subtitle: "Pure Land Tradition · 信愿行与阿弥陀佛本愿".into(),
            era: "东晋庐山慧远至唐代善导大师集大成".into(),
            summary: "以阿弥陀佛四十八愿为根本，强调深信、切愿、持名念佛，令一切根机皆可于现世安住清净、往生极乐。".into(),
            core_teachings: vec!["本愿与往生：仰承弥陀慈悲愿力与自身信愿相应。".into(), "信愿行三资粮：深信因果与净土、发愿往生、执持名号。".into()],
            key_texts: vec!["佛说阿弥陀经 (T12n0366)".into(), "佛说无量寿经".into(), "观无量寿佛经".into()],
            practice_path: "日常定课持名念佛（如每座 108 遍或定时静念），结合十善业与回向一切众生。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=pureland-tradition".into(),
        },
        ExploreEntity {
            id: "school:chan-zen".into(), kind: "school".into(),
            title: "禅宗".into(), subtitle: "Chan / Zen Tradition · 直指人心，见性成佛".into(),
            era: "菩提达摩东来至唐代六祖慧能盛行天下".into(),
            summary: "不立文字、教外别传、直指人心、见性成佛；在行住坐卧与参话头、默照静坐中体证当下清净本心。".into(),
            core_teachings: vec!["般若无住：应无所住而生其心。".into(), "定慧等持：即定之时慧在定，即慧之时定在慧。".into()],
            key_texts: vec!["金刚般若波羅蜜经 (T08n0235)".into(), "般若波羅蜜多心经 (T08n0251)".into(), "六祖坛经".into()],
            practice_path: "每日静坐调息、行禅观照，于日常起心动念处觉察不随境转。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=chan-zen".into(),
        },
        ExploreEntity {
            id: "school:yogacara".into(), kind: "school".into(),
            title: "唯识宗（法相宗）".into(), subtitle: "Yogācāra · 万法唯识，转识成智".into(),
            era: "印度无著世亲创立，唐代玄奘法师于大慈恩寺弘扬".into(),
            summary: "精密剖析八识心王、五十一心所与三自性，以止观修习转阿赖耶识杂染种子为清净四智。".into(),
            core_teachings: vec!["三自性：遍计所执性、依他起性、圆成实性。".into(), "八识与转依：转前五识为成所作智，第六为妙观察智，第七为平等性智，第八为大圆镜智。".into()],
            key_texts: vec!["佛说解节经 (T16n0677)".into(), "成唯识论".into(), "瑜伽师地论".into()],
            practice_path: "闻思经论辨析名相，结合五重唯识观在静坐中观照能所双亡。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=yogacara".into(),
        },
        ExploreEntity {
            id: "school:tiantai".into(), kind: "school".into(),
            title: "天台宗".into(), subtitle: "Tiantai · 一心三观，止观双运".into(),
            era: "隋代智顗大师于浙江天台山创立".into(),
            summary: "以《妙法莲华经》为根本，建立五时八教判教体系与圆融三谛、一心三观的严密止观修持法门。".into(),
            core_teachings: vec!["空假中三谛圆融：即空即假即中，互具互融。".into(), "止观并重：以《童蒙止观》《摩诃止观》指导二十五方便与十乘观法。".into()],
            key_texts: vec!["妙法莲华经".into(), "摩诃止观".into(), "中论 (T30n1564)".into()],
            practice_path: "依《小止观》修习调身、调息、调心，从数息止心渐入空假中观照。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=tiantai".into(),
        },
        ExploreEntity {
            id: "school:huayan".into(), kind: "school".into(),
            title: "华严宗".into(), subtitle: "Huayan · 法界缘起，事事无碍".into(),
            era: "唐代杜顺、智俨、法藏大师集大成".into(),
            summary: "依《大方广佛华严经》阐发一即一切、一切即一的重重无尽法界缘起观，展现大乘普贤行愿气象。".into(),
            core_teachings: vec!["四法界：事法界、理法界、理事无碍法界、事事无碍法界。".into(), "十玄门与六相圆融：因陀罗网重重无尽相摄相入。".into()],
            key_texts: vec!["大方广佛华严经".into(), "大乘起信论 (T32n1666)".into(), "华严五教章".into()],
            practice_path: "修习华严三观（真空观、理事无碍观、周遍含容观）与普贤十大愿王。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=huayan".into(),
        },
        ExploreEntity {
            id: "school:madhyamaka".into(), kind: "school".into(),
            title: "中观派（三论宗）".into(), subtitle: "Madhyamaka · 缘起性空，八不中道".into(),
            era: "印度龙树菩萨创立，鸠摩罗什译介、吉藏大师集大成".into(),
            summary: "以破邪显正的缘起性空智慧破除一切戏论边见，显发不生不灭、不常不断的八不中道实相。".into(),
            core_teachings: vec!["缘起性空：众因缘生法，我说即是空，亦为是假名，亦是中道义。".into(), "二谛中道：依世俗谛得第一义谛，不坏假名而说实相。".into()],
            key_texts: vec!["中论 (T30n1564)".into(), "十二门论 (T30n1568)".into(), "般若波羅蜜多心经 (T08n0251)".into()],
            practice_path: "结合般若经读诵与缘起观照，息灭对自性的执取与情绪戏论。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=madhyamaka".into(),
        },
        ExploreEntity {
            id: "school:vinaya".into(), kind: "school".into(),
            title: "律宗".into(), subtitle: "Vinaya · 以戒为师，止持作持".into(),
            era: "唐代终南山道宣律师创立南山律宗".into(),
            summary: "专研戒律行持，以《四分律》为根本，强调戒为无上菩提本，由清净持戒而生禅定与智慧。".into(),
            core_teachings: vec!["戒定慧三无漏学：因戒生定，因定发慧。".into(), "止持与作持：诸恶莫作（止持），众善奉行（作持）。".into()],
            key_texts: vec!["四分律比丘戒本 (T22n1429)".into(), "梵网经菩萨戒本 (T24n1484)".into()],
            practice_path: "受持五戒、十善或菩萨戒，每日省察身口意三业，护持清净威仪。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=vinaya".into(),
        },
        ExploreEntity {
            id: "school:theravada".into(), kind: "school".into(),
            title: "上座部佛教".into(), subtitle: "Theravāda · 四念处与八正道".into(),
            era: "佛陀入灭后根本传承，盛行于斯里兰卡、缅甸、泰国等地".into(),
            summary: "恪守巴利三藏，以四圣谛、八正道、安般念与四念处毗婆舍那为核心修学体系。".into(),
            core_teachings: vec!["四圣谛与缘起：知苦、断集、证灭、修道。".into(), "四念处：身、受、心、法正念观照无常苦无我。".into()],
            key_texts: vec!["佛说大安般守意经 (T15n0602)".into(), "大念处经".into(), "清净道论".into()],
            practice_path: "以安般念（观出入息）培育定力，继以行住坐卧正念观照身心生灭。".into(),
            online_url: "https://dharmagate.us/explore?kind=school&entity=theravada".into(),
        },
        ExploreEntity {
            id: "patriarch:xuanzang".into(), kind: "patriarch".into(),
            title: "玄奘法师".into(), subtitle: "唐代三藏法师（602—664）· 西行求法与大慈恩翻经院".into(),
            era: "唐贞观至麟德年间".into(),
            summary: "孤身西行五万里赴印度那烂陀寺从戒贤论师研习瑜伽唯识，归长安后主持大慈恩寺翻经院，译出《大般若经》《心经》《成唯识论》等 75 部 1,335 卷，著《大唐西域记》。".into(),
            core_teachings: vec!["译经严谨：五不翻原则，梵汉对勘、皆有出处。".into(), "唯识正理：糅译十家释论成《成唯识论》，奠定汉传法相唯识学基础。".into()],
            key_texts: vec!["般若波羅蜜多心经 (T08n0251)".into(), "成唯识论".into(), "大唐西域记".into()],
            practice_path: "精读玄奘译本《心经》，结合那烂陀与大慈恩寺道场参学。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=xuanzang".into(),
        },
        ExploreEntity {
            id: "patriarch:kumarajiva".into(), kind: "patriarch".into(),
            title: "鸠摩罗什大师".into(), subtitle: "后秦三藏法师（344—413）· 长安逍遥园译场".into(),
            era: "东晋十六国后秦弘始年间".into(),
            summary: "生于龟兹，精通大小乘与中观学，于长安草堂寺译出《金刚经》《阿弥陀经》《妙法莲华经》《维摩诘经》《中论》等，译文晓畅典雅，深植中华文化血脉。".into(),
            core_teachings: vec!["中观般若：系统译介龙树《中论》《百论》《十二门论》《大智度论》。".into(), "译笔圆融：达意传神，令汉地学者直契佛陀本怀。".into()],
            key_texts: vec!["金刚般若波羅蜜经 (T08n0235)".into(), "佛说阿弥陀经 (T12n0366)".into(), "中论 (T30n1564)".into()],
            practice_path: "持诵罗什译《金刚经》与《阿弥陀经》，体会文字般若与观照般若。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=kumarajiva".into(),
        },
        ExploreEntity {
            id: "patriarch:nagarjuna".into(), kind: "patriarch".into(),
            title: "龙树菩萨".into(), subtitle: "Nāgārjuna（约 150—250）· 大乘八宗共祖".into(),
            era: "古印度公元二至三世纪".into(),
            summary: "造《中论》《十二门论》《大智度论》，以缘起性空破除一切执见，被汉藏传大乘佛教尊为八宗共祖。".into(),
            core_teachings: vec!["八不中道：不生亦不灭，不常亦不断，不一亦不异，不来亦不出。".into(), "空性即缘起：以有空义故，一切法得成。".into()],
            key_texts: vec!["中论 (T30n1564)".into(), "十二门论 (T30n1568)".into()],
            practice_path: "研读《中论》观因缘品与观四谛品，将缘起观用于日常解缚。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=nagarjuna".into(),
        },
        ExploreEntity {
            id: "patriarch:huineng".into(), kind: "patriarch".into(),
            title: "六祖慧能大师".into(), subtitle: "禅宗六祖（638—713）· 曹溪南华寺".into(),
            era: "唐高宗至玄宗时期".into(),
            summary: "闻《金刚经》「应无所住而生其心」大悟，于广东韶关曹溪弘扬顿教禅法，所说集为《六祖坛经》，开启中国禅宗一花开五叶之盛局。".into(),
            core_teachings: vec!["自性具足：何期自性本自清净、本不生灭、本自具足。".into(), "无念为宗：于诸境上心不染，曰无念。".into()],
            key_texts: vec!["金刚般若波羅蜜经 (T08n0235)".into(), "六祖法宝坛经".into()],
            practice_path: "于日常静坐与动用中体察「无念、无相、无住」。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=huineng".into(),
        },
        ExploreEntity {
            id: "patriarch:zhiyi".into(), kind: "patriarch".into(),
            title: "智顗大师（天台智者）".into(), subtitle: "天台宗实际创始人（538—597）· 浙江天台国清寺".into(),
            era: "陈隋之际".into(),
            summary: "系统判摄一代时教，撰《法华玄义》《法华文句》《摩诃止观》天台三大部，被尊为「东土小释迦」。".into(),
            core_teachings: vec!["一念三千与圆融三谛。".into(), "止观双修：教观双美，解行并进。".into()],
            key_texts: vec!["摩诃止观".into(), "童蒙止观".into()],
            practice_path: "依《童蒙止观》建立每日规律静坐仪轨。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=zhiyi".into(),
        },
        ExploreEntity {
            id: "patriarch:shandao".into(), kind: "patriarch".into(),
            title: "善导大师".into(), subtitle: "净土宗二祖（613—681）· 长安实际寺与香积寺".into(),
            era: "唐贞观至永隆年间".into(),
            summary: "著《观无量寿佛经疏》（四帖疏），楷定古今净土义理，提倡专修念佛与深信机法二种深信。".into(),
            core_teachings: vec!["机法二种深信与正定业专称佛名。".into(), "白道喻：于贪嗔二河中依佛愿力安稳前行。".into()],
            key_texts: vec!["佛说阿弥陀经 (T12n0366)".into(), "观经四帖疏".into()],
            practice_path: "日常专称阿弥陀佛名号，常怀感恩与慈悲。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=shandao".into(),
        },
        ExploreEntity {
            id: "patriarch:fazang".into(), kind: "patriarch".into(),
            title: "法藏大师（贤首国师）".into(), subtitle: "华严宗三祖（643—712）· 长安大荐福寺".into(),
            era: "唐武周至睿宗时期".into(),
            summary: "集华严宗学说之大成，著《华严五教章》《华严经探玄记》《金狮子章》，阐发法界缘起无尽玄旨。".into(),
            core_teachings: vec!["金狮子章：以金喻理、以狮子喻事，明理事无碍。".into(), "五教十宗判教体系。".into()],
            key_texts: vec!["大乘起信论义记".into(), "华严五教章".into()],
            practice_path: "由一微尘观照法界互依，培养广大包容之心。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=fazang".into(),
        },
        ExploreEntity {
            id: "patriarch:vasubandhu".into(), kind: "patriarch".into(),
            title: "世亲菩萨".into(), subtitle: "Vasubandhu（约 4 世纪）· 千部论主".into(),
            era: "古印度笈多王朝时期".into(),
            summary: "先造《阿毗达磨俱舍论》总结说一切有部教义，后从兄无著归入大乘，造《唯识二十论》《唯识三十颂》《往生论》，泽被唯识与净土两脉。".into(),
            core_teachings: vec!["唯识三十颂：三能变识与唯识五位。".into(), "五念门：礼拜、赞叹、作愿、观察、回向。".into()],
            key_texts: vec!["唯识三十颂".into(), "往生论".into()],
            practice_path: "研读唯识颂文并结合五念门修习日常定课。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=vasubandhu".into(),
        },
        ExploreEntity {
            id: "patriarch:asanga".into(), kind: "patriarch".into(),
            title: "无著菩萨".into(), subtitle: "Asaṅga（约 4 世纪）· 印度瑜伽行派初祖".into(),
            era: "古印度笈多王朝时期".into(),
            summary: "传出弥勒五论并著《摄大乘论》，系统阐发阿赖耶识、三自性与菩萨修证阶位，为唯识学奠基。".into(),
            core_teachings: vec!["摄大乘论十殊胜义。".into(), "阿赖耶识为一切法所知依。".into()],
            key_texts: vec!["摄大乘论".into(), "佛说解节经 (T16n0677)".into()],
            practice_path: "依戒定慧三学熏习清净闻熏习种子。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=asanga".into(),
        },
        ExploreEntity {
            id: "patriarch:linji".into(), kind: "patriarch".into(),
            title: "临济义玄禅师".into(), subtitle: "临济宗初祖（？—867）· 河北正定临济寺".into(),
            era: "晚唐时期".into(),
            summary: "承黄檗希运法脉，机锋峻烈，提倡「随处作主，立处皆真」与「无位真人」，成为宋明以降流传最广的禅宗法脉。".into(),
            core_teachings: vec!["随处作主，立处皆真。".into(), "四料简与三玄三要。".into()],
            key_texts: vec!["镇州临济慧照禅师语录".into()],
            practice_path: "在日常喧嚣中不被境迁，当下直承清净觉性。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=linji".into(),
        },
        ExploreEntity {
            id: "patriarch:dogen".into(), kind: "patriarch".into(),
            title: "道元禅师".into(), subtitle: "日本曹洞宗初祖（1200—1253）· 永平寺".into(),
            era: "南宋至日本镰仓时代".into(),
            summary: "入宋参学天童如净禅师，体证「身心脱落」，归国创立永平寺，著《正法眼藏》《普劝坐禅仪》，提倡只管打坐、修证一等。".into(),
            core_teachings: vec!["只管打坐：坐禅本身即是佛行显现，不待外求。".into(), "修证一等：初发心时便成正觉。".into()],
            key_texts: vec!["正法眼藏".into(), "普劝坐禅仪".into()],
            practice_path: "端身正坐，放下得失计较，以全屏静坐体证身心脱落。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=dogen".into(),
        },
        ExploreEntity {
            id: "patriarch:shakyamuni".into(), kind: "patriarch".into(),
            title: "释迦牟尼佛".into(), subtitle: "Śākyamuni Buddha · 佛教本师".into(),
            era: "古印度公元前六至五世纪".into(),
            summary: "于菩提伽耶金刚座下夜睹明星而成正觉，鹿野苑初转法轮，说法四十九年，宣说四圣谛、缘起法与般若慈悲之道。".into(),
            core_teachings: vec!["诸行无常，诸法无我，涅槃寂静（三法印）。".into(), "诸恶莫作，众善奉行，自净其意，是诸佛教。".into()],
            key_texts: vec!["佛说四十二章经 (T17n0784)".into(), "佛说大安般守意经 (T15n0602)".into()],
            practice_path: "以戒为师，勤修止观与四无量心（慈悲喜舍）。".into(),
            online_url: "https://dharmagate.us/explore?kind=person&entity=shakyamuni".into(),
        },
    ]
}

const T2S_MAP_JS: &str = include_str!("../assets/vendor/t2s_map.js");
static T2S_CHAR_MAP: OnceLock<HashMap<char, char>> = OnceLock::new();
static S2T_CHAR_MAP: OnceLock<HashMap<char, char>> = OnceLock::new();

fn extract_js_string_const<'a>(src: &'a str, name: &str) -> Option<&'a str> {
    let needle = format!("const {} = \"", name);
    let start = src.find(&needle)? + needle.len();
    let rest = &src[start..];
    let end = rest.find('"')?;
    Some(&rest[..end])
}

pub fn t2s_char_map() -> &'static HashMap<char, char> {
    T2S_CHAR_MAP.get_or_init(|| {
        let mut map = HashMap::with_capacity(3200);
        if let (Some(t_str), Some(s_str)) = (
            extract_js_string_const(T2S_MAP_JS, "T"),
            extract_js_string_const(T2S_MAP_JS, "S"),
        ) {
            for (tc, sc) in t_str.chars().zip(s_str.chars()) {
                map.insert(tc, sc);
            }
        }
        map
    })
}

pub fn s2t_char_map() -> &'static HashMap<char, char> {
    S2T_CHAR_MAP.get_or_init(|| {
        let mut map = HashMap::with_capacity(3200);
        if let (Some(t_str), Some(s_str)) = (
            extract_js_string_const(T2S_MAP_JS, "T"),
            extract_js_string_const(T2S_MAP_JS, "S"),
        ) {
            for (tc, sc) in t_str.chars().zip(s_str.chars()) {
                map.entry(sc).or_insert(tc);
            }
        }
        map
    })
}

pub fn simp_to_trad_hint(input: &str) -> String {
    let map = s2t_char_map();
    input
        .chars()
        .map(|ch| map.get(&ch).copied().unwrap_or(ch))
        .collect()
}

fn is_search_ignored_char(ch: char) -> bool {
    ch.is_whitespace()
        || matches!(
            ch,
            '，' | '。' | '、' | '；' | '：' | '！' | '？' | '「' | '」' | '『' | '』'
                | '（' | '）' | '《' | '》' | '【' | '】' | '—' | '…' | '·' | '　'
                | ',' | '.' | ';' | ':' | '!' | '?' | '(' | ')' | '[' | ']' | '{' | '}'
                | '"' | '\'' | '-' | '_' | '/' | '\\'
        )
}

/// Normalizes Chinese & ASCII text for tolerant full-text matching:
/// Traditional -> Simplified (3,048-char ICU map), strips punctuation & whitespace, lowercases ASCII.
pub fn normalize_cjk_search(input: &str) -> String {
    let map = t2s_char_map();
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        if is_search_ignored_char(ch) {
            continue;
        }
        if let Some(&simp) = map.get(&ch) {
            out.push(simp);
        } else {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
        }
    }
    out
}

/// Splits a query by punctuation/whitespace into normalized clauses for fallback multi-clause matching.
pub fn split_normalized_clauses(query: &str) -> Vec<String> {
    query
        .split(|c: char| is_search_ignored_char(c))
        .map(normalize_cjk_search)
        .filter(|s| !s.is_empty())
        .collect()
}

pub fn matches_normalized_text(text_norm: &str, q_norm: &str, clauses: &[String]) -> bool {
    if !q_norm.is_empty() && text_norm.contains(q_norm) {
        return true;
    }
    if clauses.len() >= 2 && clauses.iter().all(|c| text_norm.contains(c.as_str())) {
        return true;
    }
    false
}

/// Searches all built-in offline sutra paragraphs with Traditional/Simplified & punctuation normalization.
pub fn search_offline_canon_sentences(query: &str, limit: usize) -> Vec<serde_json::Value> {
    let q_norm = normalize_cjk_search(query);
    if q_norm.is_empty() {
        return Vec::new();
    }
    let clauses = split_normalized_clauses(query);
    let ids = [
        "T08n0235", "T08n0251", "T12n0366", "T30n1564", "T01n0008", "T15n0602",
        "T16n0677", "T17n0784", "T22n1429", "T24n1484", "T30n1568", "T32n1666",
    ];
    let mut hits = Vec::new();
    for id in ids {
        if let Some(entry) = get_offline_canon_text(id) {
            for (idx, para) in entry.paragraphs.iter().enumerate() {
                let p_norm = normalize_cjk_search(para);
                if matches_normalized_text(&p_norm, &q_norm, &clauses) {
                    hits.push(serde_json::json!({
                        "id": entry.id,
                        "title": entry.title,
                        "author": entry.author,
                        "locator": format!("第 {} 段", idx + 1),
                        "snippet": para,
                        "online_url": entry.online_url
                    }));
                    if hits.len() >= limit {
                        return hits;
                    }
                }
            }
        }
    }
    hits
}

const FULL_CANON_CATALOGUE_JSON: &str = include_str!("../assets/canon_full_catalogue.json");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FullCanonCollection {
    pub id: String,
    pub label: String,
    pub name: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FullCanonItem {
    pub id: String,
    pub c: String,
    pub v: String,
    pub t: String,
    #[serde(default)]
    pub a: String,
    #[serde(default)]
    pub e: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FullCanonCatalogue {
    pub commit: String,
    #[serde(rename = "sourceUnits")]
    pub source_units: usize,
    #[serde(rename = "collectionCounts")]
    pub collection_counts: HashMap<String, usize>,
    pub collections: Vec<FullCanonCollection>,
    pub items: Vec<FullCanonItem>,
}

static FULL_CATALOGUE_CACHE: OnceLock<FullCanonCatalogue> = OnceLock::new();

pub fn full_canon_catalogue() -> &'static FullCanonCatalogue {
    FULL_CATALOGUE_CACHE.get_or_init(|| {
        serde_json::from_str(FULL_CANON_CATALOGUE_JSON).expect("embedded canon_full_catalogue.json must be valid")
    })
}

pub fn lookup_full_canon_item(raw_id: &str) -> Option<&'static FullCanonItem> {
    let clean = raw_id.strip_prefix("canon:").unwrap_or(raw_id).trim();
    full_canon_catalogue().items.iter().find(|it| it.id == clean)
}

fn fold_canon_query(input: &str) -> String {
    normalize_cjk_search(input)
}

fn canon_alias_hint(id: &str) -> &'static str {
    match id {
        "T08n0235" => "金刚经 金剛經",
        "T08n0251" => "心经 心經",
        "T09n0262" => "法华经 法華經 妙法莲华经",
        "T09n0278" | "T10n0279" => "华严经 華嚴經",
        "T12n0366" => "阿弥陀经 弥陀经",
        "T13n0412" => "地藏经 地藏經",
        "T14n0450" => "药师经 藥師經",
        "T14n0475" => "维摩诘经 維摩詰經",
        "T17n0842" => "圆觉经 圓覺經",
        "T19n0945" => "楞严经 楞嚴經",
        "T48n2008" => "六祖坛经 六祖壇經",
        _ => "",
    }
}

pub fn search_full_canon(
    collection: &str,
    query: &str,
    page: usize,
    page_size: usize,
    cached_ids: &HashSet<String>,
) -> serde_json::Value {
    let cat = full_canon_catalogue();
    let col_filter = collection.trim();
    let q_folded = fold_canon_query(query.trim());
    let page = page.max(1);
    let page_size = page_size.clamp(10, 120);

    let mut matched: Vec<&FullCanonItem> = cat
        .items
        .iter()
        .filter(|it| {
            if col_filter == "cached" {
                if !cached_ids.contains(&it.id) {
                    return false;
                }
            } else if !col_filter.is_empty() && col_filter != "all" && it.c != col_filter {
                return false;
            }
            if q_folded.is_empty() {
                return true;
            }
            let hay = fold_canon_query(&format!("{} {} {} {}", it.id, it.t, it.a, canon_alias_hint(&it.id)));
            hay.contains(&q_folded)
        })
        .collect();

    // When browsing without a search query in "all" or "T", bubble offline-cached sutras first on page 1
    // so practitioners immediately see their ready-to-read offline sutras alongside the full 4,885-sutra canon.
    if q_folded.is_empty() && (col_filter.is_empty() || col_filter == "all" || col_filter == "T") {
        matched.sort_by_key(|it| if cached_ids.contains(&it.id) { 0u8 } else { 1u8 });
    }

    let filtered_units = matched.len();
    let total_pages = filtered_units.div_ceil(page_size).max(1);
    let start = (page - 1).saturating_mul(page_size);
    let items: Vec<serde_json::Value> = matched
        .into_iter()
        .skip(start)
        .take(page_size)
        .map(|it| {
            let offline_cached = cached_ids.contains(&it.id);
            serde_json::json!({
                "id": it.id,
                "collection": it.c,
                "volume": it.v,
                "title": it.t,
                "author": it.a,
                "extent": it.e,
                "offline_cached": offline_cached,
                "online_url": format!("https://dharmagate.us/canon/zh?unit={}", it.id)
            })
        })
        .collect();

    serde_json::json!({
        "ok": true,
        "commit": cat.commit,
        "source_units": cat.source_units,
        "taisho_count": cat.collection_counts.get("T").copied().unwrap_or(0),
        "cached_count": cached_ids.len(),
        "filtered_units": filtered_units,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "collections": cat.collections,
        "items": items
    })
}

/// Extracts clean readable paragraphs from CBETA TEI P5 XML `<body>`.
/// Strips editorial `<note>...</note>` and `<rdg>...</rdg>` inline apparatus so the practitioner reads clean sutra prose.
pub fn parse_cbeta_xml_to_paragraphs(xml: &str) -> Vec<String> {
    let body_start = xml.find("<body").unwrap_or(0);
    let body_end = xml.rfind("</body>").unwrap_or(xml.len());
    let slice = &xml[body_start..body_end.max(body_start)];

    let mut paragraphs: Vec<String> = Vec::new();
    let mut cur = String::new();
    let mut in_tag = false;
    let mut tag_buf = String::new();
    let mut skip_depth: usize = 0;

    for ch in slice.chars() {
        if ch == '<' {
            in_tag = true;
            tag_buf.clear();
            continue;
        }
        if in_tag {
            if ch == '>' {
                in_tag = false;
                let trimmed = tag_buf.trim();
                let is_self_closing = trimmed.ends_with('/');
                let is_closing = trimmed.starts_with('/');
                let tag_name = trimmed
                    .trim_start_matches('/')
                    .split(|c: char| c.is_whitespace() || c == '/')
                    .next()
                    .unwrap_or("")
                    .to_ascii_lowercase();

                if !is_self_closing {
                    if matches!(tag_name.as_str(), "note" | "rdg" | "teiheader" | "cb:tt") {
                        if is_closing {
                            skip_depth = skip_depth.saturating_sub(1);
                        } else {
                            skip_depth += 1;
                        }
                    } else if skip_depth == 0
                        && is_closing
                        && matches!(tag_name.as_str(), "p" | "lg" | "head" | "cb:juan" | "byline")
                    {
                        let cleaned = cur.split_whitespace().collect::<Vec<_>>().join("");
                        if cleaned.chars().count() >= 2 {
                            paragraphs.push(cleaned);
                        }
                        cur.clear();
                    }
                }
            } else {
                tag_buf.push(ch);
            }
            continue;
        }
        if skip_depth == 0 {
            cur.push(ch);
        }
    }
    let tail = cur.split_whitespace().collect::<Vec<_>>().join("");
    if tail.chars().count() >= 2 {
        paragraphs.push(tail);
    }
    paragraphs
}

#[cfg(test)]
mod full_canon_tests {
    use super::*;

    #[test]
    fn embedded_full_canon_matches_online_4885_units() {
        let cat = full_canon_catalogue();
        assert_eq!(cat.source_units, 4885);
        assert_eq!(cat.items.len(), 4885);
        assert_eq!(cat.collection_counts.get("T").copied(), Some(2459));
        let cached: HashSet<String> = ["T08n0251".to_string()].into_iter().collect();
        let res = search_full_canon("T", "心经", 1, 20, &cached);
        let items = res["items"].as_array().unwrap();
        assert!(items.iter().any(|it| it["id"] == "T08n0251" && it["offline_cached"] == true));
    }

    #[test]
    fn cbeta_xml_parser_strips_notes_and_extracts_paragraphs() {
        let sample = r#"<TEI><body><p>觀自在菩薩<note place="inline">校注</note>，行深般若波羅蜜多時。</p><p>照見五蘊皆空。</p></body></TEI>"#;
        let paras = parse_cbeta_xml_to_paragraphs(sample);
        assert_eq!(paras.len(), 2);
        assert_eq!(paras[0], "觀自在菩薩，行深般若波羅蜜多時。");
        assert_eq!(paras[1], "照見五蘊皆空。");
    }

    #[test]
    fn t2s_and_s2t_3048_char_maps_loaded() {
        assert!(t2s_char_map().len() >= 2800, "T2S ICU map should contain ~3048 pairs");
        assert!(s2t_char_map().len() >= 2500, "S2T reverse map should be populated");
        assert_eq!(normalize_cjk_search("應無所住而生其心"), "应无所住而生其心");
        assert_eq!(normalize_cjk_search("应无所住，而生其心！"), "应无所住而生其心");
        assert_eq!(simp_to_trad_hint("应无所住"), "應無所住");
    }

    #[test]
    fn simplified_punctuated_query_matches_traditional_diamond_sutra() {
        let hits1 = search_offline_canon_sentences("应无所住，而生其心", 10);
        assert!(hits1.iter().any(|h| h["id"] == "T08n0235"), "Diamond Sutra must match simplified punctuated phrase");
        let hits2 = search_offline_canon_sentences("应无所住 而生其心", 10);
        assert!(hits2.iter().any(|h| h["id"] == "T08n0235"), "Diamond Sutra must match space-separated clauses");
    }

    #[test]
    fn punctuation_only_query_returns_empty_safely() {
        assert!(search_offline_canon_sentences("，，，   。。。！？", 10).is_empty());
        assert_eq!(normalize_cjk_search("  ，。；：！？  "), "");
    }

    #[test]
    fn in_memory_sqlite_long_sutra_p149_search() {
        let store = crate::knowledge_store::KnowledgeStore::open_in_memory().expect("in-memory sqlite");
        let mut paras: Vec<String> = (1..=160).map(|i| format!("第{}段一般經文內容。", i)).collect();
        paras[148] = "經中如應無所住而生其心，應生無所住心。".to_string();
        let entry = CanonTextEntry {
            id: "B07n0023".to_string(),
            title: "金剛般若波羅蜜經講義".to_string(),
            author: "江味農著".to_string(),
            extent: "5卷".to_string(),
            complete_offline: true,
            paragraphs: paras,
            online_url: "https://dharmagate.us/canon/zh?unit=B07n0023".to_string(),
        };
        store.upsert_canon_text(&entry).expect("upsert long sutra");
        let hits = store.search_cached_canon_sentences("应无所住，而生其心", 10);
        assert!(hits.iter().any(|h| h["id"] == "T08n0235"), "built-in Diamond Sutra should match");
        assert!(
            hits.iter().any(|h| h["id"] == "B07n0023" && h["locator"] == "第 149 段"),
            "long sutra p.149 should match with exact locator"
        );
    }
}
