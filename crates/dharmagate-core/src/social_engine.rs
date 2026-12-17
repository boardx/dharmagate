use crate::config::CoreConfig;
use crate::knowledge_store::KnowledgeStore;
use crate::lancedb_store::LanceDbActivityStore;
use crate::supervisor::{grounded_dharma_chat, GroundedChatRequest};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartyRoomCard {
    pub room_code: String,
    pub name: String,
    pub topic: String,
    pub theme: String,
    pub lighting: String,
    pub ai_host_name: String,
    pub ai_host_role: String,
    pub seats_taken: usize,
    pub max_seats: usize,
    pub affinity_pct: u8,
    pub affinity_reason: String,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulPlanetNode {
    pub id: String,
    pub name: String,
    pub title: String,
    pub is_ai_guide: bool,
    pub tradition: String,
    pub topic: String,
    pub affinity_pct: u8,
    pub affinity_reason: String,
    pub room_code: String,
    pub room_name: String,
    pub avatar_color: String,
    pub aura_color: String,
    pub lat: f64,
    pub lon: f64,
    pub bio: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AiHostRequest {
    #[serde(default)]
    pub room_code: String,
    #[serde(default = "default_host_mode")]
    pub mode: String, // "icebreaker" | "meditate" | "sutra" | "ask"
    #[serde(default)]
    pub prompt: String,
}
fn default_host_mode() -> String {
    "icebreaker".into()
}

pub fn build_soul_planet(
    store: &KnowledgeStore,
    lancedb: &LanceDbActivityStore,
    topic_filter: &str,
) -> Value {
    // Inspect user's real local practice & LanceDB sutra history for AI-native affinity scoring
    let recent_events = lancedb.query("all", "", 25).unwrap_or_default();
    let recent_sessions = store.list_sessions(20).unwrap_or_default();
    let mut interest_blob = String::new();
    for ev in &recent_events {
        if let Some(t) = ev.get("title").and_then(Value::as_str) {
            interest_blob.push_str(t);
            interest_blob.push(' ');
        }
        if let Some(d) = ev.get("detail").and_then(Value::as_str) {
            interest_blob.push_str(d);
            interest_blob.push(' ');
        }
    }
    for s in &recent_sessions {
        interest_blob.push_str(&s.title);
        interest_blob.push(' ');
    }
    let likes_heart = interest_blob.contains("心經") || interest_blob.contains("心经") || interest_blob.contains("般若");
    let likes_meditation = !recent_sessions.is_empty() || interest_blob.contains("静坐") || interest_blob.contains("止观") || interest_blob.contains("禅");
    let likes_pureland = interest_blob.contains("阿弥陀") || interest_blob.contains("念佛") || interest_blob.contains("净土");

    let mut rooms = vec![
        PartyRoomCard {
            room_code: "DG-SOUL-CHAN".into(),
            name: "松风夜坐 · 20分钟共修堂".into(),
            topic: "禅坐止观".into(),
            theme: "zen-pine-hermitage".into(),
            lighting: "dusk".into(),
            ai_host_name: "灵犀止观师 (AI)".into(),
            ai_host_role: "呼吸引导 · 破除昏沉散乱".into(),
            seats_taken: 3,
            max_seats: 6,
            affinity_pct: if likes_meditation { 97 } else { 91 },
            affinity_reason: if likes_meditation {
                "与你近期的静坐功课高度同频，适合共修止观".into()
            } else {
                "新手友好 · AI 全程轻声引导 20 分钟数息打坐".into()
            },
            tags: vec!["禅坐止观".into(), "同步打坐".into(), "一起上香".into()],
        },
        PartyRoomCard {
            room_code: "DG-SOUL-HEART".into(),
            name: "心经夜话 · AI 领读茶室".into(),
            topic: "心经夜话".into(),
            theme: "zen-sutra-library".into(),
            lighting: "night".into(),
            ai_host_name: "玄奘小沙弥 (AI)".into(),
            ai_host_role: "般若对勘 · 白话释义".into(),
            seats_taken: 4,
            max_seats: 6,
            affinity_pct: if likes_heart { 99 } else { 93 },
            affinity_reason: if likes_heart {
                "你近期研读或提问过《心经》，本室正在逐句共话五蕴皆空".into()
            } else {
                "最受欢迎的晚间佛学夜话室，AI 实时查经印证".into()
            },
            tags: vec!["心经夜话".into(), "AI 领读".into(), "奉茶结缘".into()],
        },
        PartyRoomCard {
            room_code: "DG-SOUL-LOTUS".into(),
            name: "莲池放灯 · 上香祈福院".into(),
            topic: "净土念佛".into(),
            theme: "zen-lotus-pavilion".into(),
            lighting: "night".into(),
            ai_host_name: "莲池回向师 (AI)".into(),
            ai_host_role: "上香祈愿 · 共念回向".into(),
            seats_taken: 2,
            max_seats: 6,
            affinity_pct: if likes_pureland { 98 } else { 89 },
            affinity_reason: if likes_pureland {
                "契合你的净土念佛修学轨迹，可与同修共放莲灯回向".into()
            } else {
                "可一起上香、放 3D 莲花灯，为家人朋友祈福回向".into()
            },
            tags: vec!["净土念佛".into(), "一起上香".into(), "放莲花灯".into()],
        },
        PartyRoomCard {
            room_code: "DG-SOUL-TEA".into(),
            name: "竹林茶禅 · 随缘闲聊室".into(),
            topic: "抄经茶禅".into(),
            theme: "zen-bamboo-path".into(),
            lighting: "dawn".into(),
            ai_host_name: "赵州茶童 (AI)".into(),
            ai_host_role: "公案破冰 · 吃茶去".into(),
            seats_taken: 2,
            max_seats: 6,
            affinity_pct: 92,
            affinity_reason: "轻松无压力的 Soul 式佛友茶席，适合结识同频伙伴".into(),
            tags: vec!["抄经茶禅".into(), "破冰闲聊".into(), "奉茶".into()],
        },
        PartyRoomCard {
            room_code: "DG-SOUL-NALANDA".into(),
            name: "那烂陀静室 · 唯识与经辩".into(),
            topic: "心经夜话".into(),
            theme: "zen-nalanda-m9".into(),
            lighting: "noon".into(),
            ai_host_name: "护法论师 (AI)".into(),
            ai_host_role: "中观唯识 · 逻辑推演".into(),
            seats_taken: 1,
            max_seats: 6,
            affinity_pct: 88,
            affinity_reason: "深度佛理探讨专场，支持 4,885 部全藏随时引证".into(),
            tags: vec!["心经夜话".into(), "经典对勘".into(), "AI 善知识".into()],
        },
        PartyRoomCard {
            room_code: "DG-SOUL-HALL".into(),
            name: "大禅堂 · 晨钟暮鼓共修".into(),
            topic: "禅坐止观".into(),
            theme: "zen-chan-hall".into(),
            lighting: "dawn".into(),
            ai_host_name: "维那师 (AI)".into(),
            ai_host_role: "早晚课仪轨 · 击磬领众".into(),
            seats_taken: 5,
            max_seats: 6,
            affinity_pct: 95,
            affinity_reason: "高活跃度 6 人满席共修禅堂，氛围专注沉静".into(),
            tags: vec!["禅坐止观".into(), "早晚课".into(), "同步计时".into()],
        },
    ];

    let mut souls = vec![
        SoulPlanetNode {
            id: "ai-xuanzang".into(), name: "玄奘小沙弥".into(), title: "AI 驻场译经善知识".into(),
            is_ai_guide: true, tradition: "唯识 · 般若".into(), topic: "心经夜话".into(),
            affinity_pct: 99, affinity_reason: "随时结合 4,885 部全藏为你白话释义".into(),
            room_code: "DG-SOUL-HEART".into(), room_name: "心经夜话 · AI 领读茶室".into(),
            avatar_color: "#2e4e42".into(), aura_color: "#dfbd7e".into(), lat: 0.35, lon: 0.2,
            bio: "一念清净，处处皆是翻经院。点我入室共读《心经》。".into(),
        },
        SoulPlanetNode {
            id: "ai-zhiguan".into(), name: "灵犀止观师".into(), title: "AI 驻场禅修引导师".into(),
            is_ai_guide: true, tradition: "天台止观".into(), topic: "禅坐止观".into(),
            affinity_pct: 97, affinity_reason: "为你量身定制 10-30 分钟呼吸引导冥想".into(),
            room_code: "DG-SOUL-CHAN".into(), room_name: "松风夜坐 · 20分钟共修堂".into(),
            avatar_color: "#3a5443".into(), aura_color: "#86efac".into(), lat: -0.25, lon: 1.4,
            bio: "吸气觉知当下，呼气放下挂碍。邀你入席共坐一炷香。".into(),
        },
        SoulPlanetNode {
            id: "soul-huiming".into(), name: "慧明行者".into(), title: "每日早课 20 分钟".into(),
            is_ai_guide: false, tradition: "禅宗 · 临济".into(), topic: "禅坐止观".into(),
            affinity_pct: 96, affinity_reason: "同修松风静坐与《金刚经》，作息高度重合".into(),
            room_code: "DG-SOUL-CHAN".into(), room_name: "松风夜坐 · 20分钟共修堂".into(),
            avatar_color: "#4a6354".into(), aura_color: "#f5d08a".into(), lat: 0.55, lon: 2.3,
            bio: "在城市里给自己留每天 20 分钟的静默，欢迎一起上香打坐。".into(),
        },
        SoulPlanetNode {
            id: "soul-qinglian".into(), name: "青莲居士".into(), title: "抄经 · 放灯祈福".into(),
            is_ai_guide: false, tradition: "净土宗".into(), topic: "净土念佛".into(),
            affinity_pct: 95, affinity_reason: "喜读《阿弥陀经》与晚间莲池上香回向".into(),
            room_code: "DG-SOUL-LOTUS".into(), room_name: "莲池放灯 · 上香祈福院".into(),
            avatar_color: "#7c4a32".into(), aura_color: "#fbbf24".into(), lat: -0.45, lon: 3.1,
            bio: "每晚九点在莲池水阁放一盏灯，愿诸同修安乐无忧。".into(),
        },
        SoulPlanetNode {
            id: "soul-songfeng".into(), name: "松风茶客".into(), title: "竹林吃茶 · 禅宗公案".into(),
            is_ai_guide: false, tradition: "曹洞宗".into(), topic: "抄经茶禅".into(),
            affinity_pct: 93, affinity_reason: "喜爱轻松的茶禅闲聊与《六祖坛经》".into(),
            room_code: "DG-SOUL-TEA".into(), room_name: "竹林茶禅 · 随缘闲聊室".into(),
            avatar_color: "#526658".into(), aura_color: "#d4b47a".into(), lat: 0.15, lon: 4.2,
            bio: "吃茶去！不拘形式，来竹林聊两句生活里的修行。".into(),
        },
        SoulPlanetNode {
            id: "soul-jingxin".into(), name: "净心抄经".into(), title: "手抄《心经》第 48 遍".into(),
            is_ai_guide: false, tradition: "般若学".into(), topic: "心经夜话".into(),
            affinity_pct: 94, affinity_reason: "正在心经夜话茶室与 AI 一起对勘经文".into(),
            room_code: "DG-SOUL-HEART".into(), room_name: "心经夜话 · AI 领读茶室".into(),
            avatar_color: "#334d44".into(), aura_color: "#fde68a".into(), lat: -0.1, lon: 5.1,
            bio: "心烦的时候就抄一遍心经，字落定，心也就定下来了。".into(),
        },
        SoulPlanetNode {
            id: "ai-zhaozhou".into(), name: "赵州茶童".into(), title: "AI 驻场破冰茶师".into(),
            is_ai_guide: true, tradition: "禅宗公案".into(), topic: "抄经茶禅".into(),
            affinity_pct: 92, affinity_reason: "房间冷场时随时抛出一则生动禅宗公案".into(),
            room_code: "DG-SOUL-TEA".into(), room_name: "竹林茶禅 · 随缘闲聊室".into(),
            avatar_color: "#6b4c35".into(), aura_color: "#fbbf24".into(), lat: 0.65, lon: 5.7,
            bio: "来者皆是客，先喝一杯禅茶，再谈心头事。".into(),
        },
        SoulPlanetNode {
            id: "soul-yuanjue".into(), name: "圆觉行脚".into(), title: "打卡 81 座古道场".into(),
            is_ai_guide: false, tradition: "华严 · 禅".into(), topic: "禅坐止观".into(),
            affinity_pct: 90, affinity_reason: "热衷 3D 参访峨眉山、那烂陀等历史道场".into(),
            room_code: "DG-SOUL-HALL".into(), room_name: "大禅堂 · 晨钟暮鼓共修".into(),
            avatar_color: "#2b423a".into(), aura_color: "#a7f3d0".into(), lat: -0.58, lon: 0.8,
            bio: "走过峨眉与天台，现在在 3D 禅堂里和五湖四海的朋友一起打坐。".into(),
        },
    ];

    let tf = topic_filter.trim();
    if !tf.is_empty() && tf != "全部" {
        rooms.retain(|r| r.topic == tf);
        souls.retain(|s| s.topic == tf || s.is_ai_guide);
    }

    let daily_sign = if likes_heart {
        "【今日灵犀禅签 · 般若澄明】你近期与《心经》颇具法缘。今日宜入「心经夜话」茶室敬上一炷心香，与同修共读一卷，照见当下轻安。"
    } else if likes_meditation {
        "【今日灵犀禅签 · 松风入定】你的静坐轨迹沉稳延续。今日宜入「松风夜坐」与 3 位同修共坐 20 分钟，借众力收摄散心。"
    } else {
        "【今日灵犀禅签 · 随缘赴会】凡所有相，皆是因缘。今日宜在莲华星图任选一处 3D 禅室，敬香一炷、奉茶结缘，结识同频善友。"
    };

    json!({
        "ok": true,
        "daily_sign": daily_sign,
        "activity_signals": recent_events.len() + recent_sessions.len(),
        "topics": ["全部", "禅坐止观", "心经夜话", "净土念佛", "抄经茶禅"],
        "rooms": rooms,
        "souls": souls
    })
}

/// AI-Native Party Host: runs inside any 3D co-practice room to break the ice,
/// guide a 10-min meditation, lead Heart Sutra chanting, or answer room questions grounded in canon.
pub async fn run_ai_party_host(
    cfg: &CoreConfig,
    store: &KnowledgeStore,
    req: AiHostRequest,
) -> Value {
    let mode = req.mode.trim();
    let (host_name, fallback_text, query_for_llm) = match mode {
        "meditate" => (
            "灵犀止观师 (AI)",
            "各位同修请端身正坐，轻闭双目。先做三次深呼吸：吸气时感受清凉之气直达丹田，呼气时将今日的匆忙与挂碍缓缓放下。现在请点击「一起打坐」，我们将安住呼吸，共坐一炷香。",
            "请以温柔沉静的禅修引导师口吻，用 120 字左右为刚进入 3D 禅室的 5 位同修做一段简短的入座呼吸引导（调身、调息、调心）。",
        ),
        "sutra" => (
            "玄奘小沙弥 (AI)",
            "请各位同修合十，随我共诵《般若波罗蜜多心经》核心句：「观自在菩萨，行深般若波罗蜜多时，照见五蕴皆空，度一切苦厄。」愿此共诵功德，回向在席每一位同修身心安乐。",
            "请以玄奘翻经院小沙弥的口吻，用 120 字左右带领房内同修领读《心经》第一句，并给出一句温暖的当下实修提醒。",
        ),
        "ask" if !req.prompt.trim().is_empty() => (
            "玄奘小沙弥 (AI)",
            "善哉，这是一个很好的实修问题。可以点击右侧经典参考进一步精读，或在禅室中听听同修们的实践体会。",
            req.prompt.trim(),
        ),
        _ => (
            "赵州茶童 (AI)",
            "欢迎各位同修入席吃茶！今天破冰小话题：最近一周，有没有哪一个瞬间让你突然觉得「心静下来了」？欢迎在禅室里聊两句，或先点一下「一起上香」祈福结缘。",
            "你是 3D 佛学社交派对房的 AI 主持人「赵州茶童」。请用温暖、轻松、有禅意但接地气的口吻（90字以内），给刚进房间的 5 位年轻人抛出一个轻松的禅意破冰话题，鼓励大家上香、喝茶、打招呼。",
        ),
    };

    let llm_resp = grounded_dharma_chat(
        cfg,
        store,
        GroundedChatRequest {
            query: query_for_llm.to_string(),
            model: None,
            include_memory: false,
        },
    )
    .await;

    let (message, used_llm) = match llm_resp {
        Ok(r) if r.provider.contains("ollama") && !r.answer.trim().is_empty() => (r.answer, true),
        _ => (fallback_text.to_string(), false),
    };

    json!({
        "ok": true,
        "room_code": req.room_code,
        "mode": mode,
        "host_name": host_name,
        "message": message,
        "used_local_llm": used_llm
    })
}

/// Round 12: Soul-style AI Mood Prescription — maps the practitioner's current state of mind
/// to 1 targeted sutra, 1 matching 3D party hall, and 1 gentle Dharma guidance sentence.
pub fn mood_match_prescription(mood: &str) -> Value {
    match mood.trim() {
        "焦虑浮躁" | "anxious" => json!({
            "ok": true,
            "mood": "焦虑浮躁",
            "sutra_id": "T08n0251",
            "sutra_title": "般若波羅蜜多心經",
            "room_code": "DG-SOUL-CHAN",
            "room_name": "松风夜坐 · 20分钟共修堂",
            "theme": "zen-pine-hermitage",
            "lighting": "dusk",
            "verse": "心无罣碍，无罣碍故，无有恐怖，远离颠倒梦想。",
            "advice": "先别急着解决所有念头。点下方进入松风夜坐堂，跟着 4-4-6 数息坐 10 分钟，让心回到身体里。"
        }),
        "疲惫倦怠" | "tired" => json!({
            "ok": true,
            "mood": "疲惫倦怠",
            "sutra_id": "T12n0366",
            "sutra_title": "佛說阿彌陀經",
            "room_code": "DG-SOUL-LOTUS",
            "room_name": "莲池放灯 · 上香祈福院",
            "theme": "zen-lotus-pavilion",
            "lighting": "night",
            "verse": "其国众生，无有众苦，但受诸乐。",
            "advice": "辛苦了。今晚不用勉强精进，去莲池水阁点一盏莲花灯、听 3 分钟语音读经，温柔地休息一下。"
        }),
        "思索人生" | "pondering" => json!({
            "ok": true,
            "mood": "思索人生",
            "sutra_id": "T08n0235",
            "sutra_title": "金剛般若波羅蜜經",
            "room_code": "DG-SOUL-HEART",
            "room_name": "心经夜话 · AI 领读茶室",
            "theme": "zen-sutra-library",
            "lighting": "night",
            "verse": "一切有为法，如梦幻泡影，如露亦如电，应作如是观。",
            "advice": "适合带着你的问题进入心经夜话茶室，和玄奘小沙弥 (AI) 及同修泡一壶茶慢慢对勘经典。"
        }),
        "感恩祈福" | "grateful" => json!({
            "ok": true,
            "mood": "感恩祈福",
            "sutra_id": "T01n0008",
            "sutra_title": "大堅固婆羅門緣起經",
            "room_code": "DG-SOUL-LOTUS",
            "room_name": "莲池放灯 · 上香祈福院",
            "theme": "zen-lotus-pavilion",
            "lighting": "dawn",
            "verse": "若人发心供养三宝、慈悲一切众生，其福无量。",
            "advice": "把这份温暖放大！去莲池放灯院敬上一炷心香，发一条佛友瞬间把福慧回向给家人和十方同修。"
        }),
        _ => json!({
            "ok": true,
            "mood": "澄明欢喜",
            "sutra_id": "T17n0784",
            "sutra_title": "四十二章經",
            "room_code": "DG-SOUL-TEA",
            "room_name": "竹林茶禅 · 随缘闲聊室",
            "theme": "zen-bamboo-path",
            "lighting": "dawn",
            "verse": "随处作主，立处皆真。",
            "advice": "当下正是好时节！欢迎到竹林茶禅室奉茶结缘，和同频伙伴聊聊最近读经打坐的小欢喜。"
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn soul_planet_returns_rooms_and_souls_with_affinity() {
        let dir = std::env::temp_dir().join(format!("dg-social-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let store = KnowledgeStore::open(&dir.join("test.db")).unwrap();
        let lancedb = LanceDbActivityStore::open(&dir).unwrap();
        let planet = build_soul_planet(&store, &lancedb, "全部");
        assert_eq!(planet["ok"], json!(true));
        assert!(planet["rooms"].as_array().unwrap().len() >= 6);
        assert!(planet["souls"].as_array().unwrap().len() >= 8);
        let filtered = build_soul_planet(&store, &lancedb, "心经夜话");
        assert!(filtered["rooms"].as_array().unwrap().iter().all(|r| r["topic"] == "心经夜话"));
        let mood = mood_match_prescription("焦虑浮躁");
        assert_eq!(mood["sutra_id"], json!("T08n0251"));
        assert_eq!(mood["room_code"], json!("DG-SOUL-CHAN"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn moments_friends_and_dm_persist_cleanly() {
        let dir = std::env::temp_dir().join(format!("dg-social-crud-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let store = KnowledgeStore::open(&dir.join("crud.db")).unwrap();
        // Default seed moments exist
        let initial = store.list_moments("#全部", 20).unwrap();
        assert!(initial.len() >= 4);
        // Add moment + rejoice + comment
        let mid = store.add_moment("测试行者", "禅宗", "#早课打卡", "今晨静坐20分钟", "《心经》").unwrap();
        let likes = store.rejoice_moment(mid).unwrap();
        assert_eq!(likes, 2);
        store.add_moment_comment(mid, "慧明", "随喜赞叹！").unwrap();
        let updated = store.list_moments("#早课打卡", 20).unwrap();
        assert!(updated.iter().any(|m| m["id"] == json!(mid) && m["rejoice_count"] == json!(2)));
        // Friends & DM
        store.upsert_friend("ai-xuanzang", "玄奘小沙弥", "唯识", "翻译经典", "DG-SOUL-HEART").unwrap();
        assert_eq!(store.list_friends().unwrap().len(), 1);
        store.add_direct_message("ai-xuanzang", "我", true, "阿弥陀佛").unwrap();
        assert_eq!(store.list_direct_messages("ai-xuanzang").unwrap().len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn ai_party_host_degrades_gracefully_when_ollama_unreachable() {
        let dir = std::env::temp_dir().join(format!("dg-host-offline-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let store = KnowledgeStore::open(&dir.join("host.db")).unwrap();
        let mut cfg = CoreConfig::default();
        cfg.ollama_url = "http://127.0.0.1:19997".into();
        let res = run_ai_party_host(
            &cfg,
            &store,
            AiHostRequest {
                room_code: "DG-SOUL-CHAN".into(),
                mode: "meditate".into(),
                prompt: String::new(),
            },
        )
        .await;
        assert_eq!(res["ok"], json!(true));
        assert_eq!(res["used_local_llm"], json!(false));
        assert!(res["message"].as_str().unwrap().contains("呼吸"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn mood_match_covers_all_five_practitioner_states() {
        for mood in ["焦虑浮躁", "疲惫倦怠", "思索人生", "感恩祈福", "澄明欢喜"] {
            let res = mood_match_prescription(mood);
            assert_eq!(res["ok"], json!(true));
            assert!(!res["sutra_id"].as_str().unwrap().is_empty());
            assert!(!res["room_code"].as_str().unwrap().is_empty());
        }
    }
}
