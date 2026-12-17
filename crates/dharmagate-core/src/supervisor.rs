use crate::config::CoreConfig;
use crate::knowledge_store::KnowledgeStore;
use crate::memory_manager::build_memory_snapshot;
use dharmagate_compute::search::SearchHit;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiRuntimeStatus {
    pub local_first: bool,
    pub ollama_url: String,
    pub ollama_reachable: bool,
    pub installed_models: Vec<String>,
    pub recommended_model: String,
    pub mode: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GroundedChatRequest {
    pub query: String,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub include_memory: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct GroundedChatResponse {
    pub ok: bool,
    pub provider: String,
    pub model: String,
    pub answer: String,
    pub citations: Vec<SearchHit>,
    pub memory_used: bool,
}

/// Checks local Ollama loopback service without ever contacting remote cloud models.
pub async fn probe_local_ai(cfg: &CoreConfig) -> AiRuntimeStatus {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(1200))
        .build();
    let mut installed_models = Vec::new();
    let mut reachable = false;
    if let Ok(c) = client {
        let url = format!("{}/api/tags", cfg.ollama_url.trim_end_matches('/'));
        if let Ok(resp) = c.get(url).send().await {
            if resp.status().is_success() {
                reachable = true;
                if let Ok(v) = resp.json::<serde_json::Value>().await {
                    if let Some(arr) = v.get("models").and_then(|m| m.as_array()) {
                        for m in arr {
                            if let Some(name) = m.get("name").and_then(|n| n.as_str()) {
                                installed_models.push(name.to_string());
                            }
                        }
                    }
                }
            }
        }
    }
    let recommended = installed_models
        .iter()
        .filter(|m| !m.to_lowercase().contains("embed"))
        .find(|m| m.starts_with("qwen3.5:4b") && !m.contains("mlx"))
        .or_else(|| {
            installed_models
                .iter()
                .filter(|m| !m.to_lowercase().contains("embed"))
                .find(|m| m.starts_with("qwen3.5") || m.starts_with("qwen2.5") || m.starts_with("gemma"))
        })
        .cloned()
        .unwrap_or_else(|| cfg.default_model.clone());
    AiRuntimeStatus {
        local_first: true,
        ollama_url: cfg.ollama_url.clone(),
        ollama_reachable: reachable,
        installed_models,
        recommended_model: recommended,
        mode: if reachable {
            "ollama-local".into()
        } else {
            "offline-evidence-only".into()
        },
    }
}

fn clean_practitioner_subtitle(kind: &str, subtitle: &str) -> String {
    let mut parts: Vec<&str> = Vec::new();
    for seg in subtitle.split('·') {
        let s = seg.trim();
        if s.is_empty()
            || s.contains('_')
            || s == "未核定"
            || s.starts_with("catalogue_")
            || s.starts_with("record_")
        {
            continue;
        }
        parts.push(s);
    }
    if parts.is_empty() {
        match kind {
            "canon" => "大正藏经典".into(),
            "video" => "大德佛学讲记".into(),
            "master" => "近现代高僧档案".into(),
            "site" => "历史道场档案".into(),
            "research" => "佛学研究文献".into(),
            _ => "本机藏经资料".into(),
        }
    } else {
        parts.join(" · ")
    }
}

/// Grounded Dharma AI: ALWAYS retrieves local SQLite/RRF evidence first and enforces source citations.
/// Falls back cleanly to practitioner-friendly local evidence synthesis when Ollama is offline or busy.
pub async fn grounded_dharma_chat(
    cfg: &CoreConfig,
    store: &KnowledgeStore,
    req: GroundedChatRequest,
) -> Result<GroundedChatResponse, String> {
    let q = req.query.trim();
    if q.is_empty() {
        return Err("query is required".into());
    }
    let mut citations = store.hybrid_search(q, None, 6)?;
    // Clean internal developer metadata out of citation subtitles before sending to UI
    for c in &mut citations {
        c.subtitle = clean_practitioner_subtitle(&c.kind, &c.subtitle);
    }
    let memory_ctx = if req.include_memory {
        build_memory_snapshot(store).ok().map(|m| m.prompt_context)
    } else {
        None
    };

    let status = probe_local_ai(cfg).await;
    if status.ollama_reachable {
        let chosen_model = req
            .model
            .filter(|m| !m.trim().is_empty())
            .unwrap_or(status.recommended_model);
        let evidence_block = if citations.is_empty() {
            "（本机资料库中暂未检索到直接匹配条目；请如实说明未收录，不得编造经文或出处。）".to_string()
        } else {
            citations
                .iter()
                .enumerate()
                .map(|(i, h)| {
                    format!(
                        "[{}] 《{}》（{}）{}",
                        i + 1,
                        h.title,
                        h.subtitle,
                        if h.summary.is_empty() { String::new() } else { format!("：{}", h.summary) }
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        };
        let system_prompt = format!(
            "你是「达摩之门」本机佛学正见与禅修引导师，兼顾禅学大师的清净正知见与现代实修者的日常语境。\n\
             要求：\n\
             1. 以四圣谛、缘起中道、戒定慧三学为正见根基，破除迷信与空谈，用温润清明的白话分为「正见浅解」与「当下实修一步」作答。\n\
             2. 严格依据下方本机参考资料，不得编造经文、译者或历史年份。\n\
             3. 严禁输出内部编号或英文标记（如 [canon:...]、[g20:...]、catalogue_record 等）。\n\n\
             {}{}",
            memory_ctx.as_deref().map(|m| format!("{}\n", m)).unwrap_or_default(),
            evidence_block
        );
        if let Ok(client) = reqwest::Client::builder().timeout(Duration::from_secs(90)).build() {
            let url = format!("{}/api/chat", cfg.ollama_url.trim_end_matches('/'));
            let payload = json!({
                "model": chosen_model,
                "stream": false,
                "think": false,
                "keep_alive": "10m",
                "options": {
                    "temperature": 0.35,
                    "num_predict": 700
                },
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": q}
                ]
            });
            if let Ok(resp) = client.post(url).json(&payload).send().await {
                if resp.status().is_success() {
                    if let Ok(v) = resp.json::<serde_json::Value>().await {
                        let raw_content = v
                            .pointer("/message/content")
                            .and_then(|s| s.as_str())
                            .unwrap_or("")
                            .trim();
                        let raw_thinking = v
                            .pointer("/message/thinking")
                            .and_then(|s| s.as_str())
                            .unwrap_or("")
                            .trim();
                        let final_ans = if !raw_content.is_empty() {
                            raw_content
                        } else {
                            raw_thinking
                        };
                        if !final_ans.is_empty() {
                            return Ok(GroundedChatResponse {
                                ok: true,
                                provider: "ollama-local".into(),
                                model: chosen_model,
                                answer: final_ans.to_string(),
                                citations,
                                memory_used: memory_ctx.is_some(),
                            });
                        }
                    }
                }
            }
        }
    }

    // Practitioner-friendly offline evidence synthesis (zero raw IDs or English developer codes)
    let answer = if citations.is_empty() {
        format!(
            "本机经典库暂未直接检索到与「{}」对应的条目。建议尝试输入更简短的经名或关键词（如「心经」「金刚经」「五蕴」「净土」「禅坐」）。",
            q
        )
    } else {
        let mut lines: Vec<String> = Vec::new();
        if status.ollama_reachable {
            lines.push("本机大模型正在加载或响应较慢，已先为您从本机经藏中直查到以下最相关的参考：".into());
        } else {
            lines.push("当前处于纯离线经藏直查模式，已为您在本机藏经与大德讲记中找到以下直接参考：".into());
        }
        // If any matched citation is an offline sutra we have full text for, surface a direct excerpt!
        for h in citations.iter().take(2) {
            if h.kind == "canon" {
                let raw_id = h.id.strip_prefix("canon:").unwrap_or(&h.id);
                if let Some(entry) = store.get_canon_text_from_db(raw_id).ok().flatten().or_else(|| crate::canon_texts::get_offline_canon_text(raw_id)) {
                    if let Some(first_para) = entry.paragraphs.first() {
                        lines.push(format!("\n【{} · 原文节选】\n{}", entry.title, first_para));
                    }
                }
            }
        }
        lines.push("\n您可以点击下方任意经典或讲记卡片，直接全屏精读原文或开启语音朗读。".into());
        lines.join("\n")
    };

    Ok(GroundedChatResponse {
        ok: true,
        provider: "offline-evidence-engine".into(),
        model: "rust-bm25-rrf".into(),
        answer,
        citations,
        memory_used: memory_ctx.is_some(),
    })
}
