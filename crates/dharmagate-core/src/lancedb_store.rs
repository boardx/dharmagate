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
        let vector = text_to_vector(&semantic_text);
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
        let guard = self.events.lock().map_err(|e| e.to_string())?;
        let filter_type = event_type.trim();
        let query_trimmed = q.trim();
        let query_vec = if query_trimmed.is_empty() {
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
                let score = if let Some(ref qv) = query_vec {
                    let sim = cosine_similarity(qv, &ev.vector);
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

        if query_vec.is_some() {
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
}
