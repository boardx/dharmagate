use crate::knowledge_store::KnowledgeStore;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PracticeMemorySnapshot {
    pub total_sessions: i64,
    pub total_minutes: i64,
    pub recent_titles: Vec<String>,
    pub recent_notes: Vec<String>,
    pub prompt_context: String,
}

/// Builds a concise, strictly local practice & study memory context for the Grounded Dharma AI.
pub fn build_memory_snapshot(store: &KnowledgeStore) -> Result<PracticeMemorySnapshot, String> {
    let summary = store.get_summary()?;
    let sessions = store.list_sessions(5)?;
    let notes = store.list_notes(5)?;

    let recent_titles: Vec<String> = sessions
        .iter()
        .filter(|s| !s.title.is_empty())
        .map(|s| format!("{}({}分钟)", s.title, s.duration_sec / 60))
        .collect();
    let recent_notes: Vec<String> = notes
        .iter()
        .map(|n| {
            let preview: String = n.content.chars().take(60).collect();
            if n.ref_title.is_empty() {
                preview
            } else {
                format!("[{}] {}", n.ref_title, preview)
            }
        })
        .collect();

    let prompt_context = format!(
        "本机修学记忆：累计静坐/修学 {} 次（共 {} 分钟），已记录笔记 {} 条。最近功课：{}。",
        summary.sessions,
        summary.total_minutes,
        summary.notes,
        if recent_titles.is_empty() {
            "暂无".to_string()
        } else {
            recent_titles.join("、")
        }
    );

    Ok(PracticeMemorySnapshot {
        total_sessions: summary.sessions,
        total_minutes: summary.total_minutes,
        recent_titles,
        recent_notes,
        prompt_context,
    })
}
