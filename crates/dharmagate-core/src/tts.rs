use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::Mutex;

#[derive(Default)]
pub struct TtsState {
    pub active_child: Mutex<Option<Child>>,
}

#[derive(Debug, Deserialize)]
pub struct TtsSpeakRequest {
    pub text: String,
    #[serde(default = "default_voice")]
    pub voice: String,
    #[serde(default = "default_rate")]
    pub rate: f32,
}

fn default_voice() -> String {
    "uncle_fu".into()
}

fn default_rate() -> f32 {
    0.9
}

#[derive(Debug, Clone, Serialize)]
pub struct TtsVoiceInfo {
    pub id: String,
    pub name: String,
    pub locale: String,
    pub engine: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TtsSynthResult {
    pub audio_url: String,
    pub voice: String,
    pub engine: String,
    pub cached: bool,
}

/// Official Chinese & multilingual voices built into Qwen3-TTS-12Hz-0.6B-CustomVoice.
pub fn list_offline_voices() -> Vec<TtsVoiceInfo> {
    vec![
        TtsVoiceInfo {
            id: "uncle_fu".into(),
            name: "沉稳男声 · Uncle Fu（推荐诵经）".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "serena".into(),
            name: "温润女声 · Serena（推荐诵经）".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "vivian".into(),
            name: "清亮女声 · Vivian".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "dylan".into(),
            name: "清朗男声 · Dylan".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "eric".into(),
            name: "温厚男声 · Eric".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
    ]
}

/// Locates the locally installed Qwen3-TTS 0.6B CustomVoice runtime (`speech` binary + `model.gguf`).
/// Checks ~/.dharmagate/models/ first, then reuses shared ~/.workspacex/models/ so users never download twice.
pub fn locate_qwen3_tts_runtime() -> Option<(PathBuf, PathBuf)> {
    crate::model_hub::speech_runtime()
}

pub fn stop_speaking(state: &TtsState) {
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

pub fn is_speaking(state: &TtsState) -> bool {
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(child) = guard.as_mut() {
            match child.try_wait() {
                Ok(Some(_)) => {
                    *guard = None;
                    return false;
                }
                Ok(None) => return true,
                Err(_) => return false,
            }
        }
    }
    false
}

/// Cleans CBETA markup, applies Buddhist sutra正音 (pronunciation) lexicon, and converts
/// high-frequency Traditional sutra glyphs to Simplified Chinese so Qwen3-TTS 0.6B reads
/// classical Buddhist texts accurately without heteronym or Traditional-char misreads.
pub fn normalize_sutra_for_tts(raw: &str) -> String {
    // 1. Strip CBETA editorial references like "No.32[No.26(31),No.125(27.1)]" or "【*】"
    let mut s = String::with_capacity(raw.len());
    let mut chars = raw.chars().peekable();
    let mut bracket_depth: usize = 0;
    while let Some(ch) = chars.next() {
        match ch {
            '[' | '【' => bracket_depth += 1,
            ']' | '】' => bracket_depth = bracket_depth.saturating_sub(1),
            '＊' | '*' => {}
            _ if bracket_depth == 0 => s.push(ch),
            _ => {}
        }
    }
    // Strip leading "No.32" / "T01n0032" ASCII catalog prefixes
    let trimmed = s.trim();
    let mut cleaned = if let Some(rest) = trimmed.strip_prefix("No.") {
        rest.trim_start_matches(|c: char| c.is_ascii_digit() || c == '.' || c == ' ')
            .to_string()
    } else {
        trimmed.to_string()
    };

    // 2. High-priority Buddhist Sutra正音词典 (multi-char terms first so context wins!)
    const BUDDHIST_LEXICON: &[(&str, &str)] = &[
        ("祇樹給孤獨園", "奇树济孤独园"),
        ("祇树给孤独园", "奇树济孤独园"),
        ("祇園", "奇园"),
        ("祇园", "奇园"),
        ("給孤獨", "济孤独"),
        ("给孤独", "济孤独"),
        ("阿僧祇", "鹅僧奇"),
        ("阿耨多羅三藐三菩提", "鹅诺多罗三藐三菩提"),
        ("阿耨多罗三藐三菩提", "鹅诺多罗三藐三菩提"),
        ("阿耨多羅", "鹅诺多罗"),
        ("阿耨多罗", "鹅诺多罗"),
        ("阿彌陀佛", "鹅弥陀佛"),
        ("阿弥陀佛", "鹅弥陀佛"),
        ("阿羅漢", "鹅罗汉"),
        ("阿罗汉", "鹅罗汉"),
        ("阿難", "鹅难"),
        ("阿难", "鹅难"),
        ("阿含", "鹅含"),
        ("阿闍梨", "鹅社梨"),
        ("阿阇梨", "鹅社梨"),
        ("阿毗達磨", "鹅毗达磨"),
        ("阿毗达磨", "鹅毗达磨"),
        ("南無", "拿摩"),
        ("南无", "拿摩"),
        ("般若", "波惹"),
        ("摩訶迦葉", "摩诃加社"),
        ("摩诃迦叶", "摩诃加社"),
        ("迦葉", "加社"),
        ("迦叶", "加社"),
        ("摩訶", "摩呵"),
        ("摩诃", "摩呵"),
        ("無所著", "无所酌"),
        ("无所著", "无所酌"),
        ("無所着", "无所酌"),
        ("執著", "执酌"),
        ("执著", "执酌"),
        ("执着", "执酌"),
        ("不著", "不酌"),
        ("著衣持缽", "酌衣持波"),
        ("着衣持钵", "酌衣持波"),
        ("唯然", "伟然"),
        ("見在", "现在"),
        ("開了分別", "开瞭分别"),
        ("开了分别", "开瞭分别"),
        ("能了能分", "能瞭能分"),
        ("大乘", "大胜"),
        ("小乘", "小胜"),
        ("一乘", "一胜"),
        ("三乘", "三胜"),
        ("重說偈言", "重说记言"),
        ("重说偈言", "重说记言"),
        ("而說偈言", "而说记言"),
        ("而说偈言", "而说记言"),
        ("偈頌", "记颂"),
        ("偈颂", "记颂"),
        ("說偈", "说记"),
        ("说偈", "说记"),
        ("伽藍", "茄蓝"),
        ("伽蓝", "茄蓝"),
        ("伽耶", "茄耶"),
        ("楞伽", "愣茄"),
        ("瑜伽", "于茄"),
        ("優婆塞", "优婆色"),
        ("优婆塞", "优婆色"),
        ("波羅蜜", "波罗密"),
        ("波罗蜜", "波罗密"),
        ("須菩提", "需菩提"),
        ("须菩提", "需菩提"),
        ("憍陳如", "娇陈如"),
        ("憍陈如", "娇陈如"),
        ("目犍連", "目坚连"),
        ("目犍连", "目坚连"),
        ("羅睺羅", "罗侯罗"),
        ("罗睺罗", "罗侯罗"),
        ("維摩詰", "维摩洁"),
        ("维摩诘", "维摩洁"),
        ("地藏", "地葬"),
        ("三藏", "三葬"),
        ("大藏經", "大葬经"),
        ("大藏经", "大葬经"),
        ("如來藏", "如来葬"),
        ("如来藏", "如来葬"),
        ("長老", "掌老"),
        ("长老", "掌老"),
        ("復次", "付次"),
        ("复次", "付次"),
        ("懺悔", "颤悔"),
        ("忏悔", "颤悔"),
        ("法幢", "法床"),
        ("寶幢", "宝床"),
        ("宝幢", "宝床"),
        ("荼毘", "图皮"),
        ("荼毗", "图皮"),
        ("梵行", "范行"),
        ("「", "，"),
        ("」", "。"),
        ("『", "，"),
        ("』", "。"),
    ];
    for (from, to) in BUDDHIST_LEXICON {
        if cleaned.contains(from) {
            cleaned = cleaned.replace(from, to);
        }
    }

    // 3. Convert high-frequency Traditional Chinese sutra glyphs to Simplified Chinese
    const T2S: &[(char, char)] = &[
        ('諦', '谛'), ('經', '经'), ('說', '说'), ('應', '应'), ('覺', '觉'), ('無', '无'),
        ('國', '国'), ('園', '园'), ('樹', '树'), ('獨', '独'), ('諸', '诸'), ('從', '从'),
        ('賢', '贤'), ('開', '开'), ('發', '发'), ('見', '见'), ('過', '过'), ('來', '来'),
        ('後', '后'), ('譯', '译'), ('漢', '汉'), ('與', '与'), ('為', '为'), ('於', '于'),
        ('眾', '众'), ('實', '实'), ('滅', '灭'), ('離', '离'), ('樂', '乐'), ('廣', '广'),
        ('聽', '听'), ('聞', '闻'), ('問', '问'), ('語', '语'), ('識', '识'), ('觀', '观'),
        ('煩', '烦'), ('惱', '恼'), ('塵', '尘'), ('業', '业'), ('斷', '断'), ('證', '证'),
        ('圓', '圆'), ('滿', '满'), ('嚴', '严'), ('淨', '净'), ('稱', '称'), ('讚', '赞'),
        ('願', '愿'), ('護', '护'), ('誦', '诵'), ('讀', '读'), ('寫', '写'), ('聖', '圣'),
        ('師', '师'), ('長', '长'), ('壽', '寿'), ('寶', '宝'), ('雲', '云'), ('電', '电'),
        ('夢', '梦'), ('頭', '头'), ('體', '体'), ('義', '义'), ('號', '号'), ('處', '处'),
        ('時', '时'), ('當', '当'), ('復', '复'), ('盡', '尽'), ('難', '难'), ('隨', '随'),
        ('轉', '转'), ('輪', '轮'), ('還', '还'), ('這', '这'), ('個', '个'), ('門', '门'),
        ('間', '间'), ('進', '进'), ('遠', '远'), ('邊', '边'), ('達', '达'), ('釋', '释'),
        ('鐘', '钟'), ('關', '关'), ('陽', '阳'), ('陰', '阴'), ('際', '际'), ('礙', '碍'),
        ('雜', '杂'), ('顯', '显'), ('風', '风'), ('飛', '飞'), ('飲', '饮'), ('馬', '马'),
        ('龍', '龙'), ('龜', '龟'), ('惡', '恶'), ('厭', '厌'), ('徹', '彻'), ('別', '别'),
        ('數', '数'), ('現', '现'), ('薩', '萨'), ('羅', '罗'), ('彌', '弥'), ('蓮', '莲'),
        ('華', '华'), ('蘊', '蕴'), ('捨', '舍'), ('愛', '爱'), ('憂', '忧'), ('懼', '惧'),
        ('懺', '忏'), ('禮', '礼'), ('禪', '禅'), ('壇', '坛'), ('燈', '灯'), ('缽', '钵'),
        ('億', '亿'), ('萬', '万'), ('齊', '齐'), ('歸', '归'), ('爾', '尔'), ('衛', '卫'),
        ('給', '给'), ('祇', '奇'), ('著', '着'), ('書', '书'), ('學', '学'), ('習', '习'),
        ('專', '专'), ('傳', '传'), ('億', '亿'), ('優', '优'), ('儀', '仪'), ('價', '价'),
        ('養', '养'), ('內', '内'), ('兩', '两'), ('勝', '胜'), ('勞', '劳'), ('勢', '势'),
        ('勸', '劝'), ('華', '华'), ('卻', '却'), ('參', '参'), ('變', '变'), ('嘆', '叹'),
        ('報', '报'), ('境', '境'), ('增', '增'), ('墮', '堕'), ('聲', '声'), ('備', '备'),
        ('夠', '够'), ('奪', '夺'), ('婦', '妇'), ('孫', '孙'), ('寧', '宁'), ('對', '对'),
        ('導', '导'), ('尋', '寻'), ('盡', '尽'), ('屬', '属'), ('歲', '岁'), ('嶺', '岭'),
        ('幣', '币'), ('幫', '帮'), ('幹', '干'), ('莊', '庄'), ('慶', '庆'), ('應', '应'),
        ('異', '异'), ('張', '张'), ('強', '强'), ('歸', '归'), ('錄', '录'), ('徹', '彻'),
        ('憶', '忆'), ('應', '应'), ('戲', '戏'), ('戰', '战'), ('擁', '拥'), ('擇', '择'),
        ('擊', '击'), ('攝', '摄'), ('擺', '摆'), ('斂', '敛'), ('敵', '敌'), ('數', '数'),
        ('整', '整'), ('斷', '断'), ('無', '无'), ('晝', '昼'), ('曉', '晓'), ('會', '会'),
        ('機', '机'), ('權', '权'), ('條', '条'), ('來', '来'), ('極', '极'), ('業', '业'),
        ('樂', '乐'), ('樹', '树'), ('橋', '桥'), ('歡', '欢'), ('歸', '归'), ('殘', '残'),
        ('殺', '杀'), ('毀', '毁'), ('氣', '气'), ('決', '决'), ('濁', '浊'), ('濟', '济'),
        ('濤', '涛'), ('濕', '湿'), ('無', '无'), ('煩', '烦'), ('熱', '热'), ('燒', '烧'),
        ('營', '营'), ('愛', '爱'), ('爾', '尔'), ('猶', '犹'), ('獄', '狱'), ('獨', '独'),
        ('獲', '获'), ('獸', '兽'), ('獻', '献'), ('現', '现'), ('環', '环'), ('產', '产'),
        ('畢', '毕'), ('畫', '画'), ('異', '异'), ('當', '当'), ('療', '疗'), ('發', '发'),
        ('盤', '盘'), ('盧', '卢'), ('眾', '众'), ('眼', '眼'), ('著', '着'), ('瞻', '瞻'),
        ('禮', '礼'), ('禪', '禅'), ('種', '种'), ('稱', '称'), ('積', '积'), ('穢', '秽'),
        ('穩', '稳'), ('窮', '穷'), ('競', '竞'), ('筆', '笔'), ('節', '节'), ('範', '范'),
        ('簡', '简'), ('類', '类'), ('約', '约'), ('紅', '红'), ('納', '纳'), ('純', '纯'),
        ('紙', '纸'), ('級', '级'), ('細', '细'), ('終', '终'), ('結', '结'), ('絕', '绝'),
        ('經', '经'), ('綠', '绿'), ('維', '维'), ('網', '网'), ('緊', '紧'), ('緒', '绪'),
        ('線', '线'), ('練', '练'), ('縛', '缚'), ('縣', '县'), ('總', '总'), ('繁', '繁'),
        ('織', '织'), ('繞', '绕'), ('繪', '绘'), ('續', '续'), ('羅', '罗'), ('義', '义'),
        ('習', '习'), ('聯', '联'), ('聰', '聪'), ('聲', '声'), ('職', '职'), ('聽', '听'),
        ('勝', '胜'), ('脫', '脱'), ('腦', '脑'), ('腳', '脚'), ('臟', '脏'), ('臨', '临'),
        ('與', '与'), ('興', '兴'), ('舉', '举'), ('舊', '旧'), ('舍', '舍'), ('莊', '庄'),
        ('華', '华'), ('萬', '万'), ('落', '落'), ('葉', '叶'), ('著', '着'), ('蓮', '莲'),
        ('薩', '萨'), ('藏', '藏'), ('藝', '艺'), ('藥', '药'), ('蘇', '苏'), ('處', '处'),
        ('虛', '虚'), ('號', '号'), ('眾', '众'), ('裝', '装'), ('裏', '里'), ('補', '补'),
        ('製', '制'), ('複', '复'), ('襲', '袭'), ('見', '见'), ('規', '规'), ('視', '视'),
        ('親', '亲'), ('覺', '觉'), ('覽', '览'), ('觀', '观'), ('解', '解'), ('觸', '触'),
        ('計', '计'), ('訊', '讯'), ('託', '托'), ('記', '记'), ('許', '许'), ('論', '论'),
        ('設', '设'), ('訪', '访'), ('證', '证'), ('評', '评'), ('識', '识'), ('訴', '诉'),
        ('詞', '词'), ('譯', '译'), ('試', '试'), ('詩', '诗'), ('誠', '诚'), ('話', '话'),
        ('該', '该'), ('詳', '详'), ('語', '语'), ('誤', '误'), ('說', '说'), ('誰', '谁'),
        ('課', '课'), ('調', '调'), ('談', '谈'), ('請', '请'), ('諸', '诸'), ('諦', '谛'),
        ('諧', '谐'), ('諭', '谕'), ('諷', '讽'), ('講', '讲'), ('謝', '谢'), ('謹', '谨'),
        ('護', '护'), ('譽', '誉'), ('讀', '读'), ('變', '变'), ('讓', '让'), ('讚', '赞'),
        ('貝', '贝'), ('貞', '贞'), ('負', '负'), ('財', '财'), ('貢', '贡'), ('貧', '贫'),
        ('貨', '货'), ('貪', '贪'), ('貫', '贯'), ('責', '责'), ('貴', '贵'), ('買', '买'),
        ('費', '费'), ('賀', '贺'), ('資', '资'), ('賞', '赏'), ('賢', '贤'), ('賣', '卖'),
        ('質', '质'), ('賴', '赖'), ('購', '购'), ('賽', '赛'), ('贊', '赞'), ('贈', '赠'),
        ('趣', '趣'), ('躍', '跃'), ('身', '身'), ('軀', '躯'), ('車', '车'), ('軌', '轨'),
        ('軍', '军'), ('軒', '轩'), ('軟', '软'), ('較', '较'), ('載', '载'), ('輕', '轻'),
        ('輛', '辆'), ('輝', '辉'), ('輩', '辈'), ('輪', '轮'), ('輸', '输'), ('轉', '转'),
        ('辦', '办'), ('辭', '辞'), ('辯', '辩'), ('農', '农'), ('這', '这'), ('通', '通'),
        ('進', '进'), ('連', '连'), ('週', '周'), ('運', '运'), ('過', '过'), ('達', '达'),
        ('違', '违'), ('遙', '遥'), ('遜', '逊'), ('遠', '远'), ('適', '适'), ('遭', '遭'),
        ('遮', '遮'), ('遲', '迟'), ('遷', '迁'), ('選', '选'), ('遺', '遗'), ('還', '还'),
        ('邊', '边'), ('邏', '逻'), ('鄉', '乡'), ('醫', '医'), ('釋', '释'), ('裏', '里'),
        ('重', '重'), ('量', '量'), ('金', '金'), ('針', '针'), ('釣', '钓'), ('鈍', '钝'),
        ('鈴', '铃'), ('銀', '银'), ('銅', '铜'), ('銘', '铭'), ('銳', '锐'), ('錯', '错'),
        ('錄', '录'), ('錢', '钱'), ('錦', '锦'), ('錫', '锡'), ('錯', '错'), ('鍋', '锅'),
        ('鍵', '键'), ('鍾', '钟'), ('鎮', '镇'), ('鏡', '镜'), ('鐵', '铁'), ('鑑', '鉴'),
        ('長', '长'), ('門', '门'), ('閃', '闪'), ('閉', '闭'), ('開', '开'), ('閏', '闰'),
        ('閑', '闲'), ('間', '间'), ('聞', '闻'), ('閣', '阁'), ('閥', '阀'), ('閱', '阅'),
        ('闊', '阔'), ('關', '关'), ('闡', '阐'), ('陸', '陆'), ('陽', '阳'), ('陰', '阴'),
        ('陳', '陈'), ('陶', '陶'), ('陷', '陷'), ('隊', '队'), ('階', '阶'), ('際', '际'),
        ('障', '障'), ('隨', '随'), ('險', '险'), ('隱', '隐'), ('隻', '只'), ('雄', '雄'),
        ('雅', '雅'), ('集', '集'), ('雙', '双'), ('雜', '杂'), ('離', '离'), ('難', '难'),
        ('雲', '云'), ('電', '电'), ('靈', '灵'), ('靜', '静'), ('響', '响'), ('頁', '页'),
        ('頂', '顶'), ('頃', '顷'), ('項', '项'), ('順', '顺'), ('須', '须'), ('頌', '颂'),
        ('預', '预'), ('頑', '顽'), ('頓', '顿'), ('領', '领'), ('頭', '头'), ('頻', '频'),
        ('題', '题'), ('額', '额'), ('顏', '颜'), ('願', '愿'), ('類', '类'), ('顧', '顾'),
        ('顯', '显'), ('風', '风'), ('飄', '飘'), ('飛', '飞'), ('飯', '饭'), ('飲', '饮'),
        ('飾', '饰'), ('飽', '饱'), ('養', '养'), ('餐', '餐'), ('餘', '余'), ('館', '馆'),
        ('馬', '马'), ('駐', '驻'), ('駕', '驾'), ('驗', '验'), ('驚', '惊'), ('體', '体'),
        ('高', '高'), ('髮', '发'), ('鬥', '斗'), ('鬱', '郁'), ('鬼', '鬼'), ('魂', '魂'),
        ('魔', '魔'), ('魚', '鱼'), ('鮮', '鲜'), ('鳥', '鸟'), ('鳴', '鸣'), ('鳳', '凤'),
        ('鴻', '鸿'), ('鵝', '鹅'), ('鶴', '鹤'), ('鷹', '鹰'), ('麗', '丽'), ('麥', '麦'),
        ('麵', '面'), ('麼', '么'), ('黃', '黄'), ('點', '点'), ('黨', '党'), ('鼓', '鼓'),
        ('齊', '齐'), ('齋', '斋'), ('齒', '齿'), ('齡', '龄'), ('龍', '龙'), ('龜', '龟'),
    ];
    let mut out = String::with_capacity(cleaned.len());
    for ch in cleaned.chars() {
        if let Some((_, simp)) = T2S.iter().find(|(t, _)| *t == ch) {
            out.push(*simp);
        } else {
            out.push(ch);
        }
    }
    // Collapse redundant punctuation created by quote replacement
    out.replace("，，", "，")
        .replace("。。", "。")
        .replace("：，", "：")
        .replace("，。", "。")
        .trim()
        .to_string()
}

/// Splits long sutra paragraphs into short natural clauses (<= max_chars) along Chinese
/// sentence punctuation so 0.6B autoregressive TTS never drifts, skips, or hallucinates.
pub fn split_tts_clauses(text: &str, max_chars: usize) -> Vec<String> {
    let mut sentences: Vec<String> = Vec::new();
    let mut buf = String::new();
    for ch in text.chars() {
        buf.push(ch);
        let is_hard_stop = matches!(ch, '。' | '！' | '？' | '；' | '\n');
        let is_soft_stop = matches!(ch, '，' | '：' | '、') && buf.chars().count() >= max_chars.saturating_sub(14);
        if is_hard_stop || is_soft_stop || buf.chars().count() >= max_chars {
            let s = buf.trim().to_string();
            if !s.is_empty() && s.chars().any(|c| !c.is_ascii_punctuation() && !"，。！？；：、 ".contains(c)) {
                sentences.push(s);
            }
            buf.clear();
        }
    }
    let tail = buf.trim().to_string();
    if !tail.is_empty() && tail.chars().any(|c| !c.is_ascii_punctuation() && !"，。！？；：、 ".contains(c)) {
        sentences.push(tail);
    }

    // Merge tiny adjacent clauses so cadence sounds natural (while staying <= max_chars)
    let mut merged: Vec<String> = Vec::new();
    for seg in sentences {
        if let Some(last) = merged.last_mut() {
            if last.chars().count() + seg.chars().count() <= max_chars {
                last.push_str(&seg);
                continue;
            }
        }
        merged.push(seg);
    }
    merged
}

/// Stitches multiple 16-bit PCM WAV files seamlessly with a short natural breath pause.
fn stitch_wav_files(chunks: &[PathBuf], out_path: &Path, pause_ms: u32) -> Result<(), String> {
    let mut sample_rate: u32 = 24000;
    let mut channels: u16 = 1;
    let mut bits_per_sample: u16 = 16;
    let mut all_pcm: Vec<u8> = Vec::new();

    for (idx, path) in chunks.iter().enumerate() {
        let bytes = std::fs::read(path).map_err(|e| format!("读取分段语音失败：{}", e))?;
        if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
            return Err("WAV 格式无效".into());
        }
        let mut pos = 12usize;
        let mut data_slice: Option<&[u8]> = None;
        while pos + 8 <= bytes.len() {
            let chunk_id = &bytes[pos..pos + 4];
            let chunk_size = u32::from_le_bytes([
                bytes[pos + 4],
                bytes[pos + 5],
                bytes[pos + 6],
                bytes[pos + 7],
            ]) as usize;
            let body_start = pos + 8;
            let body_end = (body_start + chunk_size).min(bytes.len());
            if chunk_id == b"fmt " && body_end >= body_start + 16 {
                channels = u16::from_le_bytes([bytes[body_start + 2], bytes[body_start + 3]]);
                sample_rate = u32::from_le_bytes([
                    bytes[body_start + 4],
                    bytes[body_start + 5],
                    bytes[body_start + 6],
                    bytes[body_start + 7],
                ]);
                bits_per_sample = u16::from_le_bytes([bytes[body_start + 14], bytes[body_start + 15]]);
            } else if chunk_id == b"data" {
                data_slice = Some(&bytes[body_start..body_end]);
            }
            pos = body_end + (chunk_size % 2);
        }
        if let Some(pcm) = data_slice {
            if idx > 0 && pause_ms > 0 {
                let bytes_per_sample = (bits_per_sample as usize / 8).max(1) * (channels as usize).max(1);
                let silence_frames = (sample_rate as usize * pause_ms as usize) / 1000;
                all_pcm.resize(all_pcm.len() + silence_frames * bytes_per_sample, 0);
            }
            all_pcm.extend_from_slice(pcm);
        }
    }

    let byte_rate = sample_rate * (channels as u32) * (bits_per_sample as u32 / 8);
    let block_align = channels * (bits_per_sample / 8);
    let data_len = all_pcm.len() as u32;
    let riff_len = 36u32.saturating_add(data_len);

    let mut header = Vec::with_capacity(44 + all_pcm.len());
    header.extend_from_slice(b"RIFF");
    header.extend_from_slice(&riff_len.to_le_bytes());
    header.extend_from_slice(b"WAVE");
    header.extend_from_slice(b"fmt ");
    header.extend_from_slice(&16u32.to_le_bytes());
    header.extend_from_slice(&1u16.to_le_bytes()); // PCM
    header.extend_from_slice(&channels.to_le_bytes());
    header.extend_from_slice(&sample_rate.to_le_bytes());
    header.extend_from_slice(&byte_rate.to_le_bytes());
    header.extend_from_slice(&block_align.to_le_bytes());
    header.extend_from_slice(&bits_per_sample.to_le_bytes());
    header.extend_from_slice(b"data");
    header.extend_from_slice(&data_len.to_le_bytes());
    header.extend_from_slice(&all_pcm);

    std::fs::write(out_path, header).map_err(|e| format!("写入拼接语音失败：{}", e))
}

/// Synthesizes sutra text strictly using local Qwen3-TTS 0.6B CustomVoice into a cached 24kHz WAV file.
/// Applies Buddhist正音 normalization + Traditional->Simplified conversion + <=48-char clause chunking.
pub async fn synthesize_qwen3_tts(
    cache_dir: &Path,
    req: &TtsSpeakRequest,
) -> Result<TtsSynthResult, String> {
    let raw_text = req.text.trim();
    if raw_text.is_empty() {
        return Err("朗读文本为空".into());
    }
    if raw_text.chars().count() > 2000 {
        return Err("单段朗读文本过长，请分段或划选后朗读".into());
    }

    let normalized = normalize_sutra_for_tts(raw_text);
    if normalized.is_empty() {
        return Err("朗读文本为空".into());
    }

    let (speech_bin, model_gguf) = locate_qwen3_tts_runtime().ok_or_else(|| {
        "MODEL_REQUIRED:qwen3-tts-0.6b-customvoice:朗读佛经需要本机模型 Qwen3-TTS 0.6B CustomVoice（2.49 GB），请在「本地模型」中检查朗读程序和权重。".to_string()
    })?;

    let valid_voices = [
        "uncle_fu", "serena", "vivian", "dylan", "eric", "aiden", "ryan", "ono_anna", "sohee",
    ];
    let voice = if valid_voices.contains(&req.voice.as_str()) {
        req.voice.clone()
    } else {
        "uncle_fu".into()
    };

    let mut hasher = DefaultHasher::new();
    "qwen3-tts-0.6b-customvoice-v2-sutra".hash(&mut hasher);
    voice.hash(&mut hasher);
    normalized.hash(&mut hasher);
    let key = format!("qwen3_{:016x}.wav", hasher.finish());

    tokio::fs::create_dir_all(cache_dir)
        .await
        .map_err(|e| format!("创建语音缓存目录失败：{}", e))?;
    let wav_path = cache_dir.join(&key);

    if tokio::fs::metadata(&wav_path)
        .await
        .map(|m| m.len() > 100)
        .unwrap_or(false)
    {
        return Ok(TtsSynthResult {
            audio_url: format!("/api/tts/audio/{}", key),
            voice,
            engine: "Qwen3-TTS 0.6B CustomVoice (佛经正音·本机缓存)".into(),
            cached: true,
        });
    }

    let clauses = split_tts_clauses(&normalized, 48);
    let bin_dir = speech_bin.parent().unwrap_or_else(|| Path::new("."));
    let tmp_path = cache_dir.join(format!("{}.tmp.wav", key));

    if clauses.len() <= 1 {
        let speak_text = clauses.first().map(|s| s.as_str()).unwrap_or(normalized.as_str());
        let mut cmd = tokio::process::Command::new(&speech_bin);
        cmd.current_dir(bin_dir)
            .arg("tts")
            .arg(&model_gguf)
            .args(["--voice", &voice, "--language", "zh", "-o"])
            .arg(&tmp_path)
            .arg(speak_text);
        #[cfg(target_os = "macos")]
        {
            cmd.env("DYLD_LIBRARY_PATH", bin_dir);
        }
        let output = cmd
            .output()
            .await
            .map_err(|e| format!("调用 Qwen3-TTS 推理失败：{}", e))?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let _ = tokio::fs::remove_file(&tmp_path).await;
            return Err(format!(
                "Qwen3-TTS 合成失败（exit {:?}）：{}",
                output.status.code(),
                stderr.chars().take(240).collect::<String>()
            ));
        }
    } else {
        let mut part_paths: Vec<PathBuf> = Vec::with_capacity(clauses.len());
        for (i, clause) in clauses.iter().enumerate() {
            let part_path = cache_dir.join(format!("{}.part{}.wav", key, i));
            let mut cmd = tokio::process::Command::new(&speech_bin);
            cmd.current_dir(bin_dir)
                .arg("tts")
                .arg(&model_gguf)
                .args(["--voice", &voice, "--language", "zh", "-o"])
                .arg(&part_path)
                .arg(clause);
            #[cfg(target_os = "macos")]
            {
                cmd.env("DYLD_LIBRARY_PATH", bin_dir);
            }
            let output = cmd
                .output()
                .await
                .map_err(|e| format!("调用 Qwen3-TTS 分句推理失败：{}", e))?;
            if !output.status.success() {
                let stderr = String::from_utf8_lossy(&output.stderr);
                for p in &part_paths {
                    let _ = tokio::fs::remove_file(p).await;
                }
                let _ = tokio::fs::remove_file(&part_path).await;
                return Err(format!(
                    "Qwen3-TTS 分句合成失败（exit {:?}）：{}",
                    output.status.code(),
                    stderr.chars().take(240).collect::<String>()
                ));
            }
            part_paths.push(part_path);
        }
        let stitch_res = stitch_wav_files(&part_paths, &tmp_path, 180);
        for p in &part_paths {
            let _ = tokio::fs::remove_file(p).await;
        }
        stitch_res?;
    }

    tokio::fs::rename(&tmp_path, &wav_path)
        .await
        .map_err(|e| format!("保存语音文件失败：{}", e))?;

    Ok(TtsSynthResult {
        audio_url: format!("/api/tts/audio/{}", key),
        voice,
        engine: format!("Qwen3-TTS 0.6B CustomVoice (佛经正音·{}分句精读)", clauses.len().max(1)),
        cached: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_sutra_pronunciation_and_splits_clauses() {
        let raw = "No.32[No.26(31),No.125(27.1)]一時，佛在舍衛國祇樹給孤獨園。應：「唯然。」從如來無所著正覺，開了分別發現。今有比丘見在，南無阿彌陀佛，般若波羅蜜。";
        let norm = normalize_sutra_for_tts(raw);
        assert!(!norm.contains("No.26"), "CBETA bracket should be stripped: {norm}");
        assert!(norm.contains("奇树济孤独园"), "祇树给孤独园 should be normalized: {norm}");
        assert!(norm.contains("伟然"), "唯然 should be normalized: {norm}");
        assert!(norm.contains("无所酌"), "无所著 should be normalized: {norm}");
        assert!(norm.contains("开瞭分别"), "开了分别 should be normalized: {norm}");
        assert!(norm.contains("现在"), "见在 should be normalized: {norm}");
        assert!(norm.contains("拿摩鹅弥陀佛"), "南无阿弥陀佛 should be normalized: {norm}");
        assert!(norm.contains("波惹波罗密"), "般若波罗蜜 should be normalized: {norm}");
        let clauses = split_tts_clauses(&norm, 48);
        assert!(clauses.len() >= 2, "Long paragraph should split into clauses: {clauses:?}");
        assert!(clauses.iter().all(|c| c.chars().count() <= 48));
    }
}
