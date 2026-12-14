use crate::knowledge_store::{KnowledgeStore, NewNoteInput, NewSessionInput};
use crate::memory_manager::build_memory_snapshot;
use crate::zen_spaces::zen_spaces_catalogue;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpToolSpec {
    pub name: String,
    pub description: String,
    pub input_schema: Value,
}

#[derive(Debug, Clone, Deserialize)]
pub struct McpCallRequest {
    pub name: String,
    #[serde(default)]
    pub arguments: Value,
}

pub fn list_local_mcp_tools() -> Vec<McpToolSpec> {
    vec![
        McpToolSpec {
            name: "search_dharma_evidence".into(),
            description: "使用本地 Rust BM25+向量 RRF 引擎检索大正藏、81处道场、200部影音与近现代20人总目证据。".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                    "kind": {"type": "string", "enum": ["", "site", "film", "video", "canon", "master", "research"]},
                    "limit": {"type": "integer", "default": 8}
                },
                "required": ["query"]
            }),
        },
        McpToolSpec {
            name: "control_zen_session".into(),
            description: "登记或安排一次本地禅修静坐/诵持功课并写入 SQLite 数据库。".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mode": {"type": "string", "enum": ["timer", "chant", "sound", "reading"]},
                    "title": {"type": "string"},
                    "minutes": {"type": "integer"},
                    "count": {"type": "integer"},
                    "note": {"type": "string"}
                },
                "required": ["mode"]
            }),
        },
        McpToolSpec {
            name: "switch_zen_space".into(),
            description: "按场景 ID 或禅修类型（meditation/walking/sangha/study）返回目标 3D 禅修空间配置。".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "space_id": {"type": "string"},
                    "scenario": {"type": "string"}
                }
            }),
        },
        McpToolSpec {
            name: "save_study_note".into(),
            description: "将禅修心得或典藏研读笔记保存到本机 SQLite。".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "ref_type": {"type": "string"},
                    "ref_id": {"type": "string"},
                    "ref_title": {"type": "string"},
                    "content": {"type": "string"}
                },
                "required": ["content"]
            }),
        },
        McpToolSpec {
            name: "get_practice_summary".into(),
            description: "获取本机修学记忆摘要与 SQLite 统计指标。".into(),
            input_schema: json!({"type": "object", "properties": {}}),
        },
    ]
}

pub fn invoke_local_mcp_tool(store: &KnowledgeStore, req: McpCallRequest) -> Result<Value, String> {
    match req.name.as_str() {
        "search_dharma_evidence" => {
            let query = req.arguments.get("query").and_then(Value::as_str).unwrap_or("");
            let kind = req.arguments.get("kind").and_then(Value::as_str);
            let limit = req.arguments.get("limit").and_then(Value::as_u64).unwrap_or(8) as usize;
            let hits = store.hybrid_search(query, kind, limit)?;
            Ok(json!({"tool": "search_dharma_evidence", "count": hits.len(), "hits": hits}))
        }
        "control_zen_session" => {
            let mode = req.arguments.get("mode").and_then(Value::as_str).unwrap_or("timer").to_string();
            let title = req.arguments.get("title").and_then(Value::as_str).unwrap_or("禅修功课").to_string();
            let minutes = req.arguments.get("minutes").and_then(Value::as_i64).unwrap_or(20);
            let count = req.arguments.get("count").and_then(Value::as_i64).unwrap_or(0);
            let note = req.arguments.get("note").and_then(Value::as_str).unwrap_or("").to_string();
            let session = store.add_session(NewSessionInput {
                mode,
                title,
                duration_sec: minutes.max(0) * 60,
                count,
                note,
            })?;
            Ok(json!({"tool": "control_zen_session", "session": session}))
        }
        "switch_zen_space" => {
            let spaces = zen_spaces_catalogue();
            let by_id = req.arguments.get("space_id").and_then(Value::as_str);
            let by_scenario = req.arguments.get("scenario").and_then(Value::as_str);
            let chosen = if let Some(id) = by_id {
                spaces.into_iter().find(|s| s.id == id)
            } else if let Some(sc) = by_scenario {
                spaces.into_iter().find(|s| s.scenario == sc)
            } else {
                spaces.into_iter().next()
            };
            match chosen {
                Some(space) => Ok(json!({"tool": "switch_zen_space", "space": space})),
                None => Err("matching zen space not found".into()),
            }
        }
        "save_study_note" => {
            let content = req.arguments.get("content").and_then(Value::as_str).unwrap_or("").to_string();
            let note = store.add_note(NewNoteInput {
                ref_type: req.arguments.get("ref_type").and_then(Value::as_str).unwrap_or("general").into(),
                ref_id: req.arguments.get("ref_id").and_then(Value::as_str).unwrap_or("").into(),
                ref_title: req.arguments.get("ref_title").and_then(Value::as_str).unwrap_or("").into(),
                content,
            })?;
            Ok(json!({"tool": "save_study_note", "note": note}))
        }
        "get_practice_summary" => {
            let memory = build_memory_snapshot(store)?;
            let summary = store.get_summary()?;
            Ok(json!({"tool": "get_practice_summary", "memory": memory, "summary": summary}))
        }
        other => Err(format!("unknown local MCP tool: {}", other)),
    }
}
