use crate::config::CoreConfig;
use crate::knowledge_store::{KnowledgeStore, NewBookmarkInput, NewNoteInput, NewSessionInput};
use crate::local_mcp::{invoke_local_mcp_tool, list_local_mcp_tools, McpCallRequest};
use crate::memory_manager::build_memory_snapshot;
use crate::supervisor::{grounded_dharma_chat, probe_local_ai, GroundedChatRequest};
use crate::zen_spaces::zen_spaces_catalogue;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{Html, IntoResponse};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use dharmagate_compute::spatial_audio::{compute_zen_spatial_audio, ListenerPose, SoundSourcePos};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;
use tower_http::services::ServeDir;

pub struct AppState {
    pub config: CoreConfig,
    pub store: KnowledgeStore,
    pub zen_bus: broadcast::Sender<String>,
}

#[derive(Deserialize)]
struct SearchQuery {
    #[serde(default)]
    q: String,
    #[serde(default)]
    kind: String,
    #[serde(default = "default_limit")]
    limit: usize,
}

fn default_limit() -> usize {
    24
}

#[derive(Deserialize)]
struct AudioQuery {
    space_id: String,
    #[serde(default)]
    x: f64,
    #[serde(default)]
    z: f64,
    #[serde(default)]
    yaw: f64,
}

pub fn build_router(state: Arc<AppState>) -> Router {
    let mut app = Router::new()
        .route("/health", get(health))
        .route("/zen3d.bundle.js", get(zen3d_bundle))
        .route("/api/local/summary", get(local_summary))
        .route("/api/local/search", get(local_search))
        .route("/api/local/sessions", get(list_sessions).post(create_session))
        .route("/api/local/sessions/{id}", delete(remove_session))
        .route("/api/local/notes", get(list_notes).post(create_note))
        .route("/api/local/notes/{id}", delete(remove_note))
        .route("/api/local/bookmarks", get(list_bookmarks).post(create_bookmark))
        .route("/api/local/bookmarks/{id}", delete(remove_bookmark))
        .route("/api/local/visits", get(list_visits).post(create_visit))
        .route("/api/local/export", get(export_backup))
        .route("/api/local/memory", get(local_memory))
        .route("/api/zen/spaces", get(zen_spaces))
        .route("/api/zen/audio", get(zen_spatial_audio))
        .route("/api/mcp/tools", get(mcp_tools))
        .route("/api/mcp/call", post(mcp_call))
        .route("/api/ai/status", get(ai_status))
        .route("/api/ai/chat", post(ai_chat))
        .route("/ws/zen-room", get(ws_zen_room))
        .layer(CorsLayer::permissive())
        .with_state(state.clone());

    if let Some(dir) = &state.config.static_dir {
        if dir.is_dir() {
            app = app.fallback_service(ServeDir::new(dir));
        } else {
            app = app.route("/", get(default_index));
        }
    } else {
        app = app.route("/", get(default_index));
    }
    app
}

async fn health() -> Json<Value> {
    Json(json!({"ok": true, "service": "dharmagate-core", "engine": "rust-axum-0.8"}))
}

async fn default_index() -> Html<&'static str> {
    Html(include_str!("zen_shell.html"))
}

async fn zen3d_bundle() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(axum::http::header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        include_str!("zen3d.bundle.js"),
    )
}

async fn local_summary(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.get_summary() {
        Ok(summary) => (StatusCode::OK, Json(json!({"ok": true, "summary": summary}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn local_search(
    State(st): State<Arc<AppState>>,
    Query(q): Query<SearchQuery>,
) -> impl IntoResponse {
    let kind = if q.kind.is_empty() { None } else { Some(q.kind.as_str()) };
    match st.store.hybrid_search(&q.q, kind, q.limit.min(100)) {
        Ok(items) => (
            StatusCode::OK,
            Json(json!({"ok": true, "query": q.q, "engine": "bm25+rrf", "items": items})),
        ),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_sessions(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_sessions(50) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_session(
    State(st): State<Arc<AppState>>,
    Json(input): Json<NewSessionInput>,
) -> impl IntoResponse {
    match st.store.add_session(input) {
        Ok(item) => (StatusCode::CREATED, Json(json!({"ok": true, "item": item}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_notes(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_notes(100) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_note(
    State(st): State<Arc<AppState>>,
    Json(input): Json<NewNoteInput>,
) -> impl IntoResponse {
    match st.store.add_note(input) {
        Ok(item) => (StatusCode::CREATED, Json(json!({"ok": true, "item": item}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn remove_session(State(st): State<Arc<AppState>>, Path(id): Path<i64>) -> impl IntoResponse {
    match st.store.delete_session(id) {
        Ok(deleted) => (StatusCode::OK, Json(json!({"ok": true, "deleted": deleted}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn remove_note(State(st): State<Arc<AppState>>, Path(id): Path<i64>) -> impl IntoResponse {
    match st.store.delete_note(id) {
        Ok(deleted) => (StatusCode::OK, Json(json!({"ok": true, "deleted": deleted}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_bookmarks(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_bookmarks(200) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_bookmark(
    State(st): State<Arc<AppState>>,
    Json(input): Json<NewBookmarkInput>,
) -> impl IntoResponse {
    match st.store.upsert_bookmark(input) {
        Ok(item) => (StatusCode::CREATED, Json(json!({"ok": true, "item": item}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn remove_bookmark(State(st): State<Arc<AppState>>, Path(id): Path<i64>) -> impl IntoResponse {
    match st.store.delete_bookmark(id) {
        Ok(deleted) => (StatusCode::OK, Json(json!({"ok": true, "deleted": deleted}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

#[derive(Deserialize)]
struct VisitInput {
    #[serde(alias = "siteId")]
    site_id: String,
    #[serde(default, alias = "siteName")]
    site_name: String,
    #[serde(default, alias = "lastRoute")]
    last_route: String,
}

async fn list_visits(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_visits(100) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_visit(
    State(st): State<Arc<AppState>>,
    Json(input): Json<VisitInput>,
) -> impl IntoResponse {
    match st.store.record_visit(&input.site_id, &input.site_name, &input.last_route) {
        Ok(item) => (StatusCode::CREATED, Json(json!({"ok": true, "item": item}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn export_backup(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.export_backup() {
        Ok(data) => (StatusCode::OK, Json(data)),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn local_memory(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match build_memory_snapshot(&st.store) {
        Ok(memory) => (StatusCode::OK, Json(json!({"ok": true, "memory": memory}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn zen_spaces() -> Json<Value> {
    let spaces = zen_spaces_catalogue();
    Json(json!({"ok": true, "count": spaces.len(), "spaces": spaces}))
}

async fn zen_spatial_audio(Query(q): Query<AudioQuery>) -> impl IntoResponse {
    let spaces = zen_spaces_catalogue();
    let Some(space) = spaces.into_iter().find(|s| s.id == q.space_id) else {
        return (StatusCode::NOT_FOUND, Json(json!({"ok": false, "error": "space not found"})));
    };
    let listener = ListenerPose { x: q.x, z: q.z, yaw: q.yaw };
    let silence = Some((0.0, 0.0, space.silence_zone_radius));
    let sources: Vec<Value> = space
        .ambient_sources
        .iter()
        .map(|src| {
            let calc = compute_zen_spatial_audio(
                listener,
                SoundSourcePos { x: src.x, z: src.z },
                space.social_zone_radius,
                silence,
            );
            json!({
                "id": src.id,
                "label": src.label,
                "kind": src.kind,
                "pan": calc.pan,
                "gain": (calc.gain * src.base_gain).clamp(0.0, 1.0),
                "distance": calc.distance,
                "in_silence_zone": calc.in_silence_zone,
                "in_social_zone": calc.in_social_zone
            })
        })
        .collect();
    (
        StatusCode::OK,
        Json(json!({"ok": true, "space_id": space.id, "sources": sources})),
    )
}

async fn mcp_tools() -> Json<Value> {
    Json(json!({"ok": true, "tools": list_local_mcp_tools()}))
}

async fn mcp_call(
    State(st): State<Arc<AppState>>,
    Json(req): Json<McpCallRequest>,
) -> impl IntoResponse {
    match invoke_local_mcp_tool(&st.store, req) {
        Ok(result) => (StatusCode::OK, Json(json!({"ok": true, "result": result}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn ai_status(State(st): State<Arc<AppState>>) -> Json<Value> {
    let status = probe_local_ai(&st.config).await;
    Json(json!({"ok": true, "status": status}))
}

async fn ai_chat(
    State(st): State<Arc<AppState>>,
    Json(req): Json<GroundedChatRequest>,
) -> impl IntoResponse {
    match grounded_dharma_chat(&st.config, &st.store, req).await {
        Ok(resp) => (StatusCode::OK, Json(json!(resp))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn ws_zen_room(ws: WebSocketUpgrade, State(st): State<Arc<AppState>>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_zen_socket(socket, st))
}

async fn handle_zen_socket(mut socket: WebSocket, st: Arc<AppState>) {
    let mut rx = st.zen_bus.subscribe();
    let _ = socket
        .send(Message::Text(
            json!({"type": "welcome", "mode": "zen-sangha-room", "silenceDefault": true}).to_string().into(),
        ))
        .await;
    loop {
        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Text(txt))) => {
                        let _ = st.zen_bus.send(txt.to_string());
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    _ => {}
                }
            }
            broadcast_msg = rx.recv() => {
                if let Ok(msg) = broadcast_msg {
                    if socket.send(Message::Text(msg.into())).await.is_err() {
                        break;
                    }
                }
            }
        }
    }
}
