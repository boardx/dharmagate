use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

fn text_to_vector(text: &str) -> Vec<f32> {
    let mut vec = vec![0.0_f32; 64];
    for ch in text.chars() {
        if ch.is_whitespace() {
            continue;
        }
        let h = (ch as u32).wrapping_mul(2654435761) as usize;
        vec[h % 64] += 1.0;
    }
    let norm: f32 = vec.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm > 0.0 {
        for v in &mut vec {
            *v /= norm;
        }
    }
    vec
}

pub async fn compute_ollama_embedding(ollama_url: &str, text: &str) -> Option<Vec<f32>> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(4))
        .build()
        .ok()?;
    let url = format!("{}/api/embed", ollama_url.trim_end_matches('/'));
    let resp = client
        .post(&url)
        .json(&serde_json::json!({
            "model": "qwen3-embedding:0.6b",
            "input": trimmed.chars().take(1200).collect::<String>()
        }))
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let v: serde_json::Value = resp.json().await.ok()?;
    let arr = v
        .pointer("/embeddings/0")
        .and_then(|x| x.as_array())
        .or_else(|| v.get("embedding").and_then(|x| x.as_array()))?;
    let mut vec: Vec<f32> = arr
        .iter()
        .filter_map(|n| n.as_f64().map(|f| f as f32))
        .collect();
    if vec.is_empty() {
        return None;
    }
    let norm: f32 = vec.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm > 0.0 {
        for x in &mut vec {
            *x /= norm;
        }
    }
    Some(vec)
}

fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() {
        return 0.0;
    }
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DharmaActivityEvent {
    pub id: String,
    pub event_type: String, // "sutra_open" | "sutra_view" | "sutra_read" | "ai_question"
    pub item_id: String,
    pub title: String,
    pub detail: String,
    pub progress_pct: u8,
    pub created_at: String,
    pub vector: Vec<f32>,
}

#[derive(Debug, Deserialize)]
pub struct NewActivityEventInput {
    pub event_type: String,
    #[serde(default)]
    pub item_id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub detail: String,
    #[serde(default)]
    pub progress_pct: u8,
}

/// Local LanceDB-compatible vector event store stored under `<app_data>/lancedb/`.
/// Persists every opened, viewed, read (TTS/chanted) sutra and every AI question with
/// dense semantic vectors for instant local semantic recall.
pub struct LanceDbActivityStore {
    pub dir: PathBuf,
    table_file: PathBuf,
    events: Mutex<Vec<DharmaActivityEvent>>,
}

impl LanceDbActivityStore {
    pub fn open(base_dir: &Path) -> Result<Self, String> {
        let dir = base_dir.join("lancedb");
        fs::create_dir_all(&dir).map_err(|e| format!("create lancedb dir failed: {}", e))?;
        let table_file = dir.join("user_dharma_events.lance.jsonl");
        let manifest_file = dir.join("manifest.json");
        if !manifest_file.exists() {
            let _ = fs::write(
                &manifest_file,
                serde_json::json!({
                    "format": "lancedb-local-vector-table-v1",
                    "table": "user_dharma_events",
                    "vector_dim": 64,
                    "event_types": ["sutra_open", "sutra_view", "sutra_read", "ai_question"],
                    "file": "user_dharma_events.lance.jsonl"
                })
                .to_string(),
            );
        }

        let mut loaded = Vec::new();
        if table_file.exists() {
            if let Ok(file) = fs::File::open(&table_file) {
                for line in BufReader::new(file).lines().map_while(Result::ok) {
                    if let Ok(ev) = serde_json::from_str::<DharmaActivityEvent>(&line) {
                        loaded.push(ev);
                    }
                }
            }
        }

        Ok(Self {
            dir,
            table_file,
            events: Mutex::new(loaded),
        })
    }

    pub fn record(&self, input: NewActivityEventInput) -> Result<DharmaActivityEvent, String> {
        self.record_with_vector(input, None)
    }

    pub fn record_with_vector(
        &self,
        input: NewActivityEventInput,
        dense_vector: Option<Vec<f32>>,
    ) -> Result<DharmaActivityEvent, String> {
        let event_type = match input.event_type.trim() {
            "sutra_open" | "sutra_view" | "sutra_read" | "ai_question" => {
                input.event_type.trim().to_string()
            }
            _ => "sutra_view".to_string(),
        };
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let created_at = format!("{}", now_ms);
        let semantic_text = format!(
            "{} {} {} {}",
            event_type,
            input.item_id.trim(),
            input.title.trim(),
            input.detail.trim()
        );
        let vector = dense_vector.unwrap_or_else(|| text_to_vector(&semantic_text));
        let ev = DharmaActivityEvent {
            id: format!("ev-{}", now_ms),
            event_type,
            item_id: input.item_id.trim().to_string(),
            title: input.title.trim().to_string(),
            detail: input.detail.trim().chars().take(600).collect(),
            progress_pct: input.progress_pct.min(100),
            created_at,
            vector,
        };

        let line = serde_json::to_string(&ev).map_err(|e| e.to_string())?;
        let mut f = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.table_file)
            .map_err(|e| format!("append lancedb table failed: {}", e))?;
        writeln!(f, "{}", line).map_err(|e| e.to_string())?;

        if let Ok(mut guard) = self.events.lock() {
            guard.push(ev.clone());
        }
        Ok(ev)
    }

    pub fn query(
        &self,
        event_type: &str,
        q: &str,
        limit: usize,
    ) -> Result<Vec<serde_json::Value>, String> {
        self.query_with_vector(event_type, q, None, limit)
    }

    pub fn query_with_vector(
        &self,
        event_type: &str,
        q: &str,
        dense_query_vec: Option<Vec<f32>>,
        limit: usize,
    ) -> Result<Vec<serde_json::Value>, String> {
        let guard = self.events.lock().map_err(|e| e.to_string())?;
        let filter_type = event_type.trim();
        let query_trimmed = q.trim();
        let fallback_vec = if query_trimmed.is_empty() {
            None
        } else {
            Some(text_to_vector(query_trimmed))
        };

        let mut scored: Vec<(f32, usize, &DharmaActivityEvent)> = guard
            .iter()
            .enumerate()
            .filter(|(_, ev)| {
                filter_type.is_empty() || filter_type == "all" || ev.event_type == filter_type
            })
            .map(|(idx, ev)| {
                let score = if !query_trimmed.is_empty() {
                    let sim = if let Some(ref dv) = dense_query_vec {
                        if dv.len() == ev.vector.len() {
                            cosine_similarity(dv, &ev.vector) * 1.6
                        } else if let Some(ref fv) = fallback_vec {
                            cosine_similarity(fv, &ev.vector)
                        } else {
                            0.0
                        }
                    } else if let Some(ref fv) = fallback_vec {
                        cosine_similarity(fv, &ev.vector)
                    } else {
                        0.0
                    };
                    let lex = if ev.title.contains(query_trimmed) || ev.detail.contains(query_trimmed) {
                        1.0
                    } else {
                        0.0
                    };
                    sim + lex
                } else {
                    0.0
                };
                (score, idx, ev)
            })
            .collect();

        if !query_trimmed.is_empty() {
            scored.sort_by(|a, b| {
                b.0.partial_cmp(&a.0)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| b.1.cmp(&a.1))
            });
        } else {
            scored.sort_by(|a, b| b.1.cmp(&a.1));
        }

        let max_n = limit.clamp(1, 200);
        Ok(scored
            .into_iter()
            .take(max_n)
            .map(|(score, _, ev)| {
                serde_json::json!({
                    "id": ev.id,
                    "event_type": ev.event_type,
                    "item_id": ev.item_id,
                    "title": ev.title,
                    "detail": ev.detail,
                    "progress_pct": ev.progress_pct,
                    "created_at": ev.created_at,
                    "score": score,
                })
            })
            .collect())
    }

    pub fn stats(&self) -> serde_json::Value {
        let guard = self.events.lock().ok();
        let (mut open_c, mut view_c, mut read_c, mut ask_c) = (0usize, 0usize, 0usize, 0usize);
        if let Some(list) = guard {
            for ev in list.iter() {
                match ev.event_type.as_str() {
                    "sutra_open" => open_c += 1,
                    "sutra_view" => view_c += 1,
                    "sutra_read" => read_c += 1,
                    "ai_question" => ask_c += 1,
                    _ => {}
                }
            }
        }
        serde_json::json!({
            "dir": self.dir.display().to_string(),
            "total": open_c + view_c + read_c + ask_c,
            "sutra_open": open_c,
            "sutra_view": view_c,
            "sutra_read": read_c,
            "ai_question": ask_c,
        })
    }

    /// Personal Dharma Organization Brain & Cultivation Roadmap powered by LanceDB + Qwen3-Embedding 0.6B.
    pub fn build_personal_dharma_brain(
        &self,
        sessions_count: usize,
        notes_count: usize,
        embedding_ready: bool,
    ) -> serde_json::Value {
        let guard = self.events.lock().ok();
        let (mut open_c, mut read_c, mut ask_c, mut dense_vecs) = (0usize, 0usize, 0usize, 0usize);
        let mut topics: std::collections::HashMap<&'static str, usize> = std::collections::HashMap::new();
        let mut recent_titles: Vec<String> = Vec::new();
        if let Some(list) = guard {
            for ev in list.iter().rev() {
                if ev.vector.len() > 64 {
                    dense_vecs += 1;
                }
                match ev.event_type.as_str() {
                    "sutra_open" | "sutra_view" => open_c += 1,
                    "sutra_read" => read_c += 1,
                    "ai_question" => ask_c += 1,
                    _ => {}
                }
                if recent_titles.len() < 5 && !ev.title.is_empty() && !recent_titles.contains(&ev.title) {
                    recent_titles.push(ev.title.clone());
                }
                let txt = format!("{} {}", ev.title, ev.detail);
                if txt.contains("心經") || txt.contains("心经") || txt.contains("金剛") || txt.contains("金刚") || txt.contains("般若") {
                    *topics.entry("般若空观").or_insert(0) += 1;
                }
                if txt.contains("禅") || txt.contains("禪") || txt.contains("止观") || txt.contains("临济") || txt.contains("打坐") || txt.contains("静坐") {
                    *topics.entry("禅宗止观").or_insert(0) += 1;
                }
                if txt.contains("弥陀") || txt.contains("彌陀") || txt.contains("净土") || txt.contains("念佛") {
                    *topics.entry("净土信愿").or_insert(0) += 1;
                }
                if txt.contains("唯识") || txt.contains("玄奘") || txt.contains("中论") || txt.contains("中論") || txt.contains("起信") {
                    *topics.entry("法相唯识").or_insert(0) += 1;
                }
            }
        }
        let mut clusters: Vec<(&'static str, usize)> = topics.into_iter().collect();
        clusters.sort_by(|a, b| b.1.cmp(&a.1));
        let primary_focus = clusters.first().map(|c| c.0).unwrap_or("般若与禅修入门");

        let s1_done = open_c >= 1 || sessions_count >= 1;
        let s2_done = (open_c + read_c) >= 3 && (ask_c >= 1 || notes_count >= 1);
        let s3_done = sessions_count >= 2 && (open_c + read_c) >= 5;
        let current_stage = if s3_done {
            4
        } else if s2_done {
            3
        } else if s1_done {
            2
        } else {
            1
        };

        let roadmap = vec![
            serde_json::json!({
                "stage": 1,
                "title": "闻 · 初发心与经藏结缘",
                "desc": "选定 1 部日课核心经典（如《心经》或《金刚经》），完成首次静坐或朗读。",
                "status": if s1_done { "done" } else { "active" },
                "progress_pct": if s1_done { 100 } else { 35 }
            }),
            serde_json::json!({
                "stage": 2,
                "title": "思 · 深研一经与 AI 印证",
                "desc": "精读/听读 3 部以上经典，向本机 AI 引导师提问并沉淀研读笔记入库 LanceDB。",
                "status": if s2_done { "done" } else if current_stage == 2 { "active" } else { "pending" },
                "progress_pct": if s2_done { 100 } else { ((open_c + read_c + ask_c + notes_count) * 20).min(85) }
            }),
            serde_json::json!({
                "stage": 3,
                "title": "修 · 3D 禅堂众力共修",
                "desc": "进入 3D 派对禅堂与同修一起上香、放莲灯、开启 20 分钟同步静坐。",
                "status": if s3_done { "done" } else if current_stage == 3 { "active" } else { "pending" },
                "progress_pct": if s3_done { 100 } else { (sessions_count * 40).min(80) }
            }),
            serde_json::json!({
                "stage": 4,
                "title": "证 · 日用即道与随喜分享",
                "desc": "形成稳定每日功课节奏，在佛友瞬间分享实修体悟、回向众生。",
                "status": if current_stage == 4 { "active" } else { "pending" },
                "progress_pct": if current_stage == 4 { 60 } else { 0 }
            }),
        ];

        let mut next_steps = Vec::new();
        if read_c == 0 {
            next_steps.push(serde_json::json!({
                "title": "听读一遍《般若波罗蜜多心经》",
                "reason": "建立每日 3 分钟「闻慧」锚点，并由 Qwen3-Embedding 写入个人学佛大脑。",
                "action_type": "open_sutra",
                "target": "T08n0251",
                "cta": "打开精读并朗读"
            }));
        } else {
            next_steps.push(serde_json::json!({
                "title": "深化当前重心：精读《金刚般若波罗蜜经》",
                "reason": format!("你的语义大脑当前重心为「{}」，适合顺势深入般若核心经典。", primary_focus),
                "action_type": "open_sutra",
                "target": "T08n0235",
                "cta": "精读《金刚经》"
            }));
        }
        if sessions_count < 2 {
            next_steps.push(serde_json::json!({
                "title": "进入 3D 松风夜坐堂 · 一起上香静坐 20 分钟",
                "reason": "将读经的理悟落到「修慧」实处，借 3D 共修室众力收摄散心。",
                "action_type": "join_room",
                "target": "DG-SOUL-CHAN",
                "cta": "一键入席共修"
            }));
        } else {
            next_steps.push(serde_json::json!({
                "title": "在「心经夜话」3D 茶室召唤 AI 破冰研讨",
                "reason": "结合你的静坐体验，与同修和玄奘小沙弥 (AI) 交流当下观照心得。",
                "action_type": "join_room",
                "target": "DG-SOUL-HEART",
                "cta": "进入心经夜话"
            }));
        }
        next_steps.push(serde_json::json!({
            "title": "向本机 AI 提问并沉淀一条修学笔记",
            "reason": "把今日一个具体困惑写进 LanceDB，大脑会自动为你关联历史经文与后续修习建议。",
            "action_type": "ask_ai",
            "target": format!("结合我近期关注的「{}」，给我一个今日 15 分钟可落地的实修功课安排", primary_focus),
            "cta": "立即生成今日功课"
        }));

        serde_json::json!({
            "ok": true,
            "embedding_model": if embedding_ready { "qwen3-embedding:0.6b (本机激活)" } else { "离线词向量降级模式" },
            "dense_vector_count": dense_vecs,
            "primary_focus": primary_focus,
            "current_stage": current_stage,
            "pillars": {
                "wen_sutras": open_c + read_c,
                "si_questions_notes": ask_c + notes_count,
                "xiu_sessions": sessions_count,
            },
            "clusters": clusters.into_iter().map(|(k, v)| serde_json::json!({"name": k, "count": v})).collect::<Vec<_>>(),
            "recent_titles": recent_titles,
            "roadmap": roadmap,
            "next_steps": next_steps,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn personal_dharma_brain_generates_roadmap_and_next_steps() {
        let dir = std::env::temp_dir().join(format!("dg-brain-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let store = LanceDbActivityStore::open(&dir).unwrap();
        store
            .record(NewActivityEventInput {
                event_type: "sutra_read".into(),
                item_id: "T08n0251".into(),
                title: "般若波羅蜜多心經".into(),
                detail: "照见五蕴皆空".into(),
                progress_pct: 100,
            })
            .unwrap();
        let brain = store.build_personal_dharma_brain(1, 1, true);
        assert_eq!(brain["ok"], serde_json::json!(true));
        assert_eq!(brain["primary_focus"], serde_json::json!("般若空观"));
        assert_eq!(brain["roadmap"].as_array().unwrap().len(), 4);
        assert_eq!(brain["next_steps"].as_array().unwrap().len(), 3);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
