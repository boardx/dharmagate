pub mod canon_texts;
pub mod config;
pub mod gateway;
pub mod knowledge_store;
pub mod lancedb_store;
pub mod local_mcp;
pub mod memory_manager;
pub mod model_hub;
pub mod site_thumbs;
pub mod social_engine;
pub mod supervisor;
pub mod tts;
pub mod updater;
pub mod zen_spaces;

use config::CoreConfig;
use gateway::{build_router, AppState};
use knowledge_store::KnowledgeStore;
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::broadcast;

pub async fn start_local_core(config: CoreConfig) -> Result<SocketAddr, String> {
    let store = KnowledgeStore::open(&config.db_path)?;
    let (tx, _) = broadcast::channel(64);
    let bind_addr = format!("{}:{}", config.host, config.port);
    let listener = TcpListener::bind(&bind_addr)
        .await
        .map_err(|e| format!("failed to bind {}: {}", bind_addr, e))?;
    let actual_addr = listener.local_addr().map_err(|e| e.to_string())?;
    let base_dir = config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."));
    let lancedb = Arc::new(lancedb_store::LanceDbActivityStore::open(base_dir)?);
    let state = Arc::new(AppState {
        config,
        store,
        zen_bus: tx,
        room_peers: std::sync::Mutex::new(std::collections::HashMap::new()),
        updater: Arc::new(updater::UpdaterState::default()),
        tts: Arc::new(tts::TtsState::default()),
        lancedb,
        model_hub: Arc::new(model_hub::ModelHubState::default()),
    });
    let router = build_router(state);
    tokio::spawn(async move {
        let _ = axum::serve(listener, router).await;
    });
    Ok(actual_addr)
}

#[cfg(test)]
mod tests {
    use super::config::CoreConfig;
    use super::knowledge_store::KnowledgeStore;
    use super::local_mcp::{invoke_local_mcp_tool, list_local_mcp_tools, McpCallRequest};
    use super::supervisor::{grounded_dharma_chat, GroundedChatRequest};
    use super::zen_spaces::zen_spaces_catalogue;
    use dharmagate_compute::search::SearchDocument;
    use serde_json::json;

    #[tokio::test]
    async fn core_mcp_and_grounded_ai_work_offline() {
        let store = KnowledgeStore::open_in_memory().unwrap();
        store
            .seed_catalogue(&[SearchDocument {
                id: "DG-28".into(),
                kind: "site".into(),
                title: "那烂陀寺 M9 静室".into(),
                subtitle: "Nalanda Monastery 9".into(),
                url: "/monastery/earth/sites/DG-28".into(),
                tags: "印度 禅修".into(),
                summary: "古印度那烂陀寺九号僧院复原空间".into(),
                embedding: vec![],
            }])
            .unwrap();

        assert_eq!(list_local_mcp_tools().len(), 5);
        assert_eq!(zen_spaces_catalogue().len(), 8);

        let sess = invoke_local_mcp_tool(
            &store,
            McpCallRequest {
                name: "control_zen_session".into(),
                arguments: json!({"mode": "timer", "title": "晨间止观", "minutes": 25}),
            },
        )
        .unwrap();
        assert_eq!(sess["session"]["duration_sec"], 1500);

        let mut cfg = CoreConfig::default();
        cfg.ollama_url = "http://127.0.0.1:1".into(); // force offline fallback test
        let chat = grounded_dharma_chat(
            &cfg,
            &store,
            GroundedChatRequest {
                query: "那烂陀".into(),
                model: None,
                include_memory: true,
            },
        )
        .await
        .unwrap();
        assert!(chat.ok);
        assert_eq!(chat.citations.len(), 1);
        assert_eq!(chat.citations[0].id, "DG-28");
        assert!(chat.memory_used);

        // Verify Avatar & 81-monastery custom sanctuary invite workflow
        let av = store
            .upsert_avatar(super::knowledge_store::UpsertAvatarInput {
                display_name: "云水行者".into(),
                robe_color: "#2e6b50".into(),
                skin_tone: "#e8c4a2".into(),
                hat_style: "bamboo_hat".into(),
                accessory: "lantern".into(),
                aura_color: "#dfbd7e".into(),
                posture: "sit".into(),
            })
            .unwrap();
        assert_eq!(av.display_name, "云水行者");

        let sanc = store
            .create_sanctuary(super::knowledge_store::CreateSanctuaryInput {
                site_id: "DG-28".into(),
                name: "那烂陀静思院".into(),
                owner_name: "云水行者".into(),
                theme: "zen-nalanda-m9".into(),
                layout_json: "[{\"type\":\"cushion\",\"x\":0,\"z\":1}]".into(),
            })
            .unwrap();
        assert!(sanc.invite_code.starts_with("DG-28-"));
        let found = store.find_sanctuary_by_invite(&sanc.invite_code).unwrap().unwrap();
        assert_eq!(found.name, "那烂陀静思院");
    }
}
