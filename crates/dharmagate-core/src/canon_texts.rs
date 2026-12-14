use serde::Serialize;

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

/// Built-in offline canonical texts & verified excerpts for the 12 first-batch Taisho texts.
pub fn get_offline_canon_text(raw_id: &str) -> Option<CanonTextEntry> {
    let id = raw_id.strip_prefix("canon:").unwrap_or(raw_id).trim();
    let online_url = format!("https://dharmagate.us/canon/zh?unit={}", id);
    match id {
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
        "T08n0235" => Some(CanonTextEntry {
            id: "T08n0235".into(),
            title: "金剛般若波羅蜜經".into(),
            author: "後秦 龜茲國三藏鳩摩羅什譯".into(),
            extent: "1卷（核心经段离线收录）".into(),
            complete_offline: false,
            paragraphs: vec![
                "如是我聞：一時，佛在舍衛國祇樹給孤獨園，與大比丘眾千二百五十人俱。爾時，世尊食時，著衣持鉢，入舍衛大城乞食。於其城中，次第乞已，還至本處。飯食訖，收衣鉢，洗足已，敷座而坐。".into(),
                "佛告須菩提：「諸菩薩摩訶薩應如是降伏其心：所有一切眾生之類，若卵生、若胎生、若濕生、若化生，若有色、若無色，若有想、若無想、若非有想非無想，我皆令入無餘涅槃而滅度之。如是滅度無量無數無邊眾生，實無眾生得滅度者。」".into(),
                "「須菩提！於意云何？可以身相見如來不？」「不也，世尊！不可以身相得見如來。何以故？如來所說身相，即非身相。」佛告須菩提：「凡所有相，皆是虛妄。若見諸相非相，即見如來。」".into(),
                "「應無所住而生其心。」".into(),
                "「一切有為法，如夢幻泡影，如露亦如電，應作如是觀。」".into(),
            ],
            online_url,
        }),
        "T12n0366" => Some(CanonTextEntry {
            id: "T12n0366".into(),
            title: "佛說阿彌陀經".into(),
            author: "姚秦 三藏法師鳩摩羅什譯".into(),
            extent: "1卷（核心经段离线收录）".into(),
            complete_offline: false,
            paragraphs: vec![
                "如是我聞：一時，佛在舍衛國祇樹給孤獨園，與大比丘僧千二百五十人俱，皆是大阿羅漢，眾所知識。".into(),
                "爾時，佛告長老舍利弗：「從是西方過十萬億佛土，有世界名曰極樂，其土有佛，號阿彌陀，今現在說法。」".into(),
                "「舍利弗！彼土何故名為極樂？其國眾生，無有眾苦，但受諸樂，故名極樂。」".into(),
                "「舍利弗！不可以少善根福德因緣，得生彼國。舍利弗！若有善男子、善女人，聞說阿彌陀佛，執持名號，若一日、若二日、若三日、若四日、若五日、若六日、若七日，一心不亂，其人臨命終時，阿彌陀佛與諸聖眾現在其前。」".into(),
            ],
            online_url,
        }),
        "T17n0784" => Some(CanonTextEntry {
            id: "T17n0784".into(),
            title: "佛說四十二章經".into(),
            author: "後漢 迦葉摩騰共法蘭譯".into(),
            extent: "1卷（选段离线收录）".into(),
            complete_offline: false,
            paragraphs: vec![
                "世尊成道已，作是思惟：「離欲寂靜，是最為勝。住大禪定，降諸魔道。」於鹿野苑中，轉四諦法輪，度憍陳如等五人而證道果。".into(),
                "佛言：「辭親出家，識心達本，解無為法，名曰沙門。常行二百五十戒，進止清淨，為四真道行，成阿羅漢。」".into(),
                "佛言：「飯惡人百，不如飯一善人；飯善人千，不如飯一持五戒者……飯百億三世諸佛，不如飯一無念、無住、無修、無證之者。」".into(),
            ],
            online_url,
        }),
        "T30n1564" => Some(CanonTextEntry {
            id: "T30n1564".into(),
            title: "中論".into(),
            author: "龍樹菩薩造 · 梵志青目釋 · 姚秦 鳩摩羅什譯".into(),
            extent: "4卷（核心颂文离线收录）".into(),
            complete_offline: false,
            paragraphs: vec![
                "不生亦不滅，不常亦不斷，不一亦不異，不來亦不出。能說是因緣，善滅諸戲論，我稽首禮佛，諸說中第一。".into(),
                "眾因緣生法，我說即是無（空），亦為是假名，亦是中道義。未曾有一法，不從因緣生，是故一切法，無不是空者。".into(),
            ],
            online_url,
        }),
        "T32n1666" => Some(CanonTextEntry {
            id: "T32n1666".into(),
            title: "大乘起信論".into(),
            author: "馬鳴菩薩造 · 梁 真諦譯".into(),
            extent: "1卷（核心段落离线收录）".into(),
            complete_offline: false,
            paragraphs: vec![
                "摩訶衍者，總說有二種。云何為二？一者法，二者義。所言法者，謂眾生心，是心則攝一切世間法、出世間法。".into(),
                "依一心法有二種門。云何為二？一者心真如門，二者心生滅門。是二種門皆各總攝一切法。此義云何？以是二門不相離故。".into(),
            ],
            online_url,
        }),
        _ => None,
    }
}
