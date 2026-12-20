use crate::canon_texts::{
    get_offline_canon_text, lookup_full_canon_item, parse_cbeta_xml_to_paragraphs,
    search_full_canon, search_offline_canon_sentences, CanonTextEntry,
};
use crate::config::CoreConfig;
use crate::knowledge_store::{
    CreateSanctuaryInput, KnowledgeStore, NewBookmarkInput, NewNoteInput, NewSessionInput,
    PasswordlessRequest, PasswordlessVerify, UpsertAvatarInput,
};
use crate::lancedb_store::{
    compute_ollama_embedding, LanceDbActivityStore, NewActivityEventInput,
};
use crate::local_mcp::{invoke_local_mcp_tool, list_local_mcp_tools, McpCallRequest};
use crate::memory_manager::build_memory_snapshot;
use crate::model_hub::{list_models_with_status, start_model_install, ModelHubState};
use crate::social_engine::{build_soul_planet, mood_match_prescription, run_ai_party_host, AiHostRequest};
use crate::supervisor::{grounded_dharma_chat, probe_local_ai, GroundedChatRequest};
use crate::tts::{
    is_speaking, list_offline_voices, locate_qwen3_tts_runtime, stop_speaking, synthesize_qwen3_tts,
    TtsSpeakRequest, TtsState,
};
use crate::updater::{
    check_for_updates, current_platform_key, get_update_progress, start_one_click_install,
    UpdaterState, CURRENT_VERSION,
};
use crate::zen_spaces::zen_spaces_catalogue;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{Html, IntoResponse};
use axum::routing::{delete, get, post, put};
use axum::{Json, Router};
use dharmagate_compute::model_routing::{
    resolve_model_route, RoutingPolicy, RoutingSlot, OFFLINE_MODEL_CATALOG,
};
use dharmagate_compute::offline_envelope::OfflineInferenceEnvelope;
use dharmagate_compute::spatial_audio::{compute_zen_spatial_audio, ListenerPose, SoundSourcePos};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;
use tower_http::services::ServeDir;

pub struct AppState {
    pub config: CoreConfig,
    pub store: KnowledgeStore,
    pub zen_bus: broadcast::Sender<String>,
    pub room_peers: Mutex<HashMap<String, HashSet<String>>>,
    pub updater: Arc<UpdaterState>,
    pub tts: Arc<TtsState>,
    pub lancedb: Arc<LanceDbActivityStore>,
    pub model_hub: Arc<ModelHubState>,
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
        .route("/api/capabilities", get(desktop_capabilities))
        .route("/api/model-routing/resolve", post(desktop_model_routing_resolve))
        .route("/zen3d.bundle.js", get(zen3d_bundle))
        .route("/assets/models/{file}", get(museum_model_glb))
        .route("/_dharmagate/brand/xuanzang-gate.webp", get(brand_xuanzang_gate_webp))
        .route("/_dharmagate/brand/zen-gate.webp", get(brand_zen_gate_webp))
        .route("/_dharmagate/brand/monastery.webp", get(brand_monastery_webp))
        .route("/_dharmagate/brand/world.webp", get(brand_world_webp))
        .route("/_dharmagate/art/{file}", get(zen_art_asset))
        .route("/_dharmagate/art/sites/{file}", get(zen_site_art_asset))
        .route("/_dharmagate/vendor/{file}", get(zen_vendor_asset))
        .route("/practice", get(practice_timer_page))
        .route("/practice/timer", get(practice_timer_page))
        .route("/practice/chant", get(practice_chant_page))
        .route("/practice/history", get(practice_history_page))
        .route("/practice/sounds", get(practice_sounds_page))
        .route("/practice/client.js", get(practice_client_js))
        .route("/practice/chant/client.js", get(practice_chant_client_js))
        .route("/practice/audio/{file}", get(practice_audio_file))
        .route("/practice/audio/background/{file}", get(practice_background_audio_file))
        .route("/api/local/summary", get(local_summary))
        .route("/api/local/databases", get(local_databases))
        .route("/api/explore/entities", get(list_explore_entities))
        .route("/api/explore/entities/{id}", get(get_explore_entity))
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
        .route("/api/canon/catalogue", get(canon_catalogue))
        .route("/api/canon/cache-all", post(canon_cache_all))
        .route("/api/canon/cache-status", get(canon_cache_status))
        .route("/api/canon/text/{id}", get(canon_text))
        .route("/api/auth/request-code", post(auth_request_code))
        .route("/api/auth/verify-code", post(auth_verify_code))
        .route("/api/auth/me", get(auth_me))
        .route("/api/auth/logout", post(auth_logout))
        .route("/api/evidence-search/search", post(evidence_search))
        .route("/api/system/open-url", post(system_open_url))
        .route("/api/updater/check", get(updater_check))
        .route("/api/updater/status", get(updater_status))
        .route("/api/updater/install", post(updater_install))
        .route("/api/tts/voices", get(tts_voices))
        .route("/api/tts/status", get(tts_status))
        .route("/api/tts/speak", post(tts_speak))
        .route("/api/tts/stop", post(tts_stop))
        .route("/api/tts/audio/{file}", get(tts_audio_file))
        .route("/api/models", get(list_local_models))
        .route("/api/models/install", post(install_local_model))
        .route("/api/lancedb/events", get(list_lancedb_events).post(record_lancedb_event))
        .route("/api/lancedb/brain-roadmap", get(lancedb_brain_roadmap))
        .route("/api/zen/spaces", get(zen_spaces))
        .route("/api/zen/audio", get(zen_spatial_audio))
        .route("/api/zen/avatar", get(get_avatar).put(upsert_avatar))
        .route("/api/zen/sanctuaries", get(list_sanctuaries).post(create_sanctuary))
        .route("/api/zen/sanctuaries/{id}", delete(delete_sanctuary))
        .route("/api/zen/sanctuaries/{id}/layout", put(update_sanctuary_layout))
        .route("/api/zen/sanctuaries/invite/{code}", get(find_sanctuary_by_invite))
        .route("/api/zen/rooms/{code}/messages", get(list_room_messages))
        .route("/api/zen/rooms/{code}/state", get(get_room_state))
        .route("/api/zen/sites/{site_id}/dashboard", get(get_site_dashboard))
        .route("/api/mcp/tools", get(mcp_tools))
        .route("/api/mcp/call", post(mcp_call))
        .route("/api/ai/status", get(ai_status))
        .route("/api/ai/chat", post(ai_chat))
        .route("/api/social/planet", get(social_planet))
        .route("/api/globe/tile/{layer}/{z}/{x}/{y}", get(globe_tile_proxy))
        .route("/api/social/mood-match", get(social_mood_match))
        .route("/api/social/co-practice-summary", post(social_co_practice_summary))
        .route("/api/social/ai-host", post(social_ai_host))
        .route("/api/social/moments", get(list_social_moments).post(create_social_moment))
        .route("/api/social/moments/{id}/rejoice", post(rejoice_social_moment))
        .route("/api/social/moments/{id}/comments", post(comment_social_moment))
        .route("/api/social/moments/ai-polish", post(ai_polish_moment))
        .route("/api/social/friends", get(list_social_friends).post(add_social_friend))
        .route("/api/social/dm/{peer_id}", get(list_social_dm).post(send_social_dm))
        .route("/api/feedback/analyze", post(analyze_feedback))
        .route("/api/feedback", get(list_feedback).post(submit_feedback))
        .route("/api/asr/transcribe", post(transcribe_local_asr))
        .route("/ws/zen-room", get(ws_zen_room))
        .layer(axum::extract::DefaultBodyLimit::max(32 * 1024 * 1024))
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
    Json(json!({
        "ok": true,
        "service": "dharmagate-core",
        "engine": "rust-axum-0.8",
        "version": CURRENT_VERSION,
        "platform": current_platform_key()
    }))
}

#[derive(Deserialize)]
struct DesktopModelRoutingInput {
    slot: String,
    #[serde(default)]
    installed_models: Vec<String>,
    #[serde(default)]
    policy: RoutingPolicy,
}

fn parse_routing_slot(raw: &str) -> Option<RoutingSlot> {
    match raw.trim().to_lowercase().as_str() {
        "chat" => Some(RoutingSlot::Chat),
        "embedding" => Some(RoutingSlot::Embedding),
        "tts" => Some(RoutingSlot::Tts),
        "asr" => Some(RoutingSlot::Asr),
        "ocr" => Some(RoutingSlot::Ocr),
        "vision_seg" | "visionseg" => Some(RoutingSlot::VisionSeg),
        "image_gen" | "imagegen" => Some(RoutingSlot::ImageGen),
        "depth" => Some(RoutingSlot::Depth),
        _ => None,
    }
}

async fn desktop_capabilities() -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "contractVersion": "1.0.0",
            "surface": "desktop",
            "version": CURRENT_VERSION,
            "platform": current_platform_key(),
            "catalogCount": OFFLINE_MODEL_CATALOG.len(),
            "offlinePolicy": RoutingPolicy::default(),
        })),
    )
}

async fn desktop_model_routing_resolve(
    Json(input): Json<DesktopModelRoutingInput>,
) -> impl IntoResponse {
    let Some(slot) = parse_routing_slot(&input.slot) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "ok": false,
                "error": format!("invalid routing slot: {}", input.slot)
            })),
        );
    };
    let decision = resolve_model_route(slot, &input.installed_models, &input.policy);
    let envelope = OfflineInferenceEnvelope::from_decision(&decision, None);
    let status = StatusCode::from_u16(envelope.http_status).unwrap_or(StatusCode::SERVICE_UNAVAILABLE);
    (status, Json(json!(envelope)))
}

async fn updater_check(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let result = check_for_updates(&st.updater).await;
    (StatusCode::OK, Json(json!({"ok": true, "result": result})))
}

async fn updater_status(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let progress = get_update_progress(&st.updater);
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "version": CURRENT_VERSION,
            "platform": current_platform_key(),
            "progress": progress
        })),
    )
}

async fn updater_install(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let updates_dir = st
        .config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("updates");
    match start_one_click_install(st.updater.clone(), updates_dir).await {
        Ok(progress) => (StatusCode::ACCEPTED, Json(json!({"ok": true, "progress": progress}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn tts_voices() -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "model": "Qwen3-TTS 0.6B CustomVoice",
            "ready": locate_qwen3_tts_runtime().is_some(),
            "voices": list_offline_voices()
        })),
    )
}

async fn tts_status(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "speaking": is_speaking(&st.tts),
            "ready": locate_qwen3_tts_runtime().is_some()
        })),
    )
}

async fn tts_speak(
    State(st): State<Arc<AppState>>,
    Json(req): Json<TtsSpeakRequest>,
) -> impl IntoResponse {
    if locate_qwen3_tts_runtime().is_none() {
        let decision = resolve_model_route(
            RoutingSlot::Tts,
            &Vec::<String>::new(),
            &RoutingPolicy::default(),
        );
        let env = OfflineInferenceEnvelope::from_decision(&decision, None);
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "ok": false,
                "error": env.user_message,
                "model_required": env.required_model_id,
                "routing": env
            })),
        );
    }
    let cache_dir = st
        .config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("tts-cache");
    match synthesize_qwen3_tts(&cache_dir, &req).await {
        Ok(res) => {
            let decision = resolve_model_route(
                RoutingSlot::Tts,
                &["qwen3-tts-0.6b-customvoice"],
                &RoutingPolicy::default(),
            );
            let env = OfflineInferenceEnvelope::from_decision(&decision, None);
            (StatusCode::OK, Json(json!({"ok": true, "result": res, "routing": env})))
        }
        Err(e) => {
            let model_required = if e.starts_with("MODEL_REQUIRED:") {
                e.split(':').nth(1).map(|s| s.to_string())
            } else {
                None
            };
            let clean_msg = e
                .splitn(3, ':')
                .nth(2)
                .unwrap_or(&e)
                .to_string();
            let status = if model_required.is_some() {
                StatusCode::SERVICE_UNAVAILABLE
            } else {
                StatusCode::BAD_REQUEST
            };
            (
                status,
                Json(json!({"ok": false, "error": clean_msg, "model_required": model_required})),
            )
        }
    }
}

async fn tts_audio_file(
    State(st): State<Arc<AppState>>,
    Path(file): Path<String>,
) -> impl IntoResponse {
    if file.contains("..") || file.contains('/') || file.contains('\\') || !file.ends_with(".wav") {
        return (StatusCode::BAD_REQUEST, "invalid wav filename").into_response();
    }
    let path = st
        .config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("tts-cache")
        .join(&file);
    match tokio::fs::read(&path).await {
        Ok(bytes) => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "audio/wav"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => (StatusCode::NOT_FOUND, "audio not found").into_response(),
    }
}

async fn list_local_models(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let catalog = list_models_with_status(&st.config.ollama_url, &st.model_hub).await;
    (StatusCode::OK, Json(json!({"ok": true, "catalog": catalog})))
}

#[derive(Deserialize)]
struct InstallModelInput {
    id: String,
}

async fn install_local_model(
    State(st): State<Arc<AppState>>,
    Json(input): Json<InstallModelInput>,
) -> impl IntoResponse {
    match start_model_install(input.id, st.config.ollama_url.clone(), st.model_hub.clone()).await {
        Ok(progress) => (StatusCode::ACCEPTED, Json(json!({"ok": true, "progress": progress}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn tts_stop(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    stop_speaking(&st.tts);
    (StatusCode::OK, Json(json!({"ok": true})))
}

async fn record_lancedb_event(
    State(st): State<Arc<AppState>>,
    Json(input): Json<NewActivityEventInput>,
) -> impl IntoResponse {
    let text_for_embed = format!("{} {} {}", input.event_type, input.title, input.detail);
    let dense_vec = compute_ollama_embedding(&st.config.ollama_url, &text_for_embed).await;
    match st.lancedb.record_with_vector(input, dense_vec) {
        Ok(event) => (StatusCode::CREATED, Json(json!({"ok": true, "event": event}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_lancedb_events(
    State(st): State<Arc<AppState>>,
    Query(q): Query<SearchQuery>,
) -> impl IntoResponse {
    let q_vec = if q.q.trim().is_empty() {
        None
    } else {
        compute_ollama_embedding(&st.config.ollama_url, &q.q).await
    };
    match st.lancedb.query_with_vector(&q.kind, &q.q, q_vec, q.limit) {
        Ok(items) => (
            StatusCode::OK,
            Json(json!({"ok": true, "stats": st.lancedb.stats(), "items": items})),
        ),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn lancedb_brain_roadmap(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let sessions_count = st.store.list_sessions(200).map(|v| v.len()).unwrap_or(0);
    let notes_count = st.store.list_notes(200).map(|v| v.len()).unwrap_or(0);
    let ai_status = probe_local_ai(&st.config).await;
    let embedding_ready = ai_status
        .installed_models
        .iter()
        .any(|m| m.to_lowercase().contains("embed"));
    let brain = st
        .lancedb
        .build_personal_dharma_brain(sessions_count, notes_count, embedding_ready);
    (StatusCode::OK, Json(brain))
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

async fn museum_model_glb(Path(file): Path<String>) -> impl IntoResponse {
    let safe = file
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect::<String>();
    if !safe.ends_with(".glb") || safe.contains("..") {
        return (
            StatusCode::BAD_REQUEST,
            [(axum::http::header::CONTENT_TYPE, "text/plain")],
            Vec::new(),
        );
    }
    let home_dir = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_else(|_| ".".to_string());
    let home_cache = std::path::PathBuf::from(home_dir)
        .join(".dharmagate")
        .join("models")
        .join("statues")
        .join(&safe);
    let mut candidates = vec![home_cache.clone()];
    if let Ok(exe) = std::env::current_exe() {
        if let Some(macos_dir) = exe.parent() {
            if let Some(contents_dir) = macos_dir.parent() {
                candidates.push(contents_dir.join("Resources").join("models").join(&safe));
            }
        }
    }
    for path in &candidates {
        if let Ok(bytes) = tokio::fs::read(path).await {
            if bytes.len() > 12 && &bytes[0..4] == b"glTF" {
                return (
                    StatusCode::OK,
                    [(axum::http::header::CONTENT_TYPE, "model/gltf-binary")],
                    bytes,
                );
            }
        }
    }
    // First-time fallback: download once from Cloudflare R2 edge proxy and cache locally forever
    let url = format!("https://dharmagate-zen-relay.boardx.workers.dev/assets/models/{}", safe);
    if let Ok(resp) = reqwest::get(&url).await {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes().await {
                let vec = bytes.to_vec();
                if vec.len() > 12 && &vec[0..4] == b"glTF" {
                    if let Some(parent) = home_cache.parent() {
                        let _ = tokio::fs::create_dir_all(parent).await;
                    }
                    let _ = tokio::fs::write(&home_cache, &vec).await;
                    return (
                        StatusCode::OK,
                        [(axum::http::header::CONTENT_TYPE, "model/gltf-binary")],
                        vec,
                    );
                }
            }
        }
    }
    (
        StatusCode::NOT_FOUND,
        [(axum::http::header::CONTENT_TYPE, "text/plain")],
        Vec::new(),
    )
}

async fn brand_xuanzang_gate_webp() -> impl IntoResponse {
    (
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "image/webp"),
            (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        include_bytes!("../../../apps/web/public/_dharmagate/brand/xuanzang-gate.webp").as_slice(),
    )
}

async fn brand_zen_gate_webp() -> impl IntoResponse {
    (
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "image/webp"),
            (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        include_bytes!("../../../apps/web/public/_dharmagate/brand/zen-gate.webp").as_slice(),
    )
}

async fn brand_monastery_webp() -> impl IntoResponse {
    (
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "image/webp"),
            (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        include_bytes!("../../../apps/web/public/_dharmagate/brand/monastery.webp").as_slice(),
    )
}

async fn brand_world_webp() -> impl IntoResponse {
    (
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "image/webp"),
            (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        include_bytes!("../../../apps/web/public/_dharmagate/brand/world.webp").as_slice(),
    )
}

async fn zen_art_asset(Path(file): Path<String>) -> impl IntoResponse {
    let bytes: Option<&'static [u8]> = match file.as_str() {
        "hero-dharma-gate.jpg" => Some(include_bytes!("../assets/art/hero-dharma-gate.jpg")),
        "brain-lotus-path.jpg" => Some(include_bytes!("../assets/art/brain-lotus-path.jpg")),
        "wen-sutra-scroll.jpg" => Some(include_bytes!("../assets/art/wen-sutra-scroll.jpg")),
        "si-zen-meditation.jpg" => Some(include_bytes!("../assets/art/si-zen-meditation.jpg")),
        "xiu-3d-sanctuary.jpg" => Some(include_bytes!("../assets/art/xiu-3d-sanctuary.jpg")),
        "moments-tea-incense.jpg" => Some(include_bytes!("../assets/art/moments-tea-incense.jpg")),
        "planet-soul-cosmos.jpg" => Some(include_bytes!("../assets/art/planet-soul-cosmos.jpg")),
        "ai-xuanzang-guide.jpg" => Some(include_bytes!("../assets/art/ai-xuanzang-guide.jpg")),
        "card-sites-mountain.jpg" => Some(include_bytes!("../assets/art/card-sites-mountain.jpg")),
        "card-avatar-robe.jpg" => Some(include_bytes!("../assets/art/card-avatar-robe.jpg")),
        "card-media-cinema.jpg" => Some(include_bytes!("../assets/art/card-media-cinema.jpg")),
        "card-notes-brush.jpg" => Some(include_bytes!("../assets/art/card-notes-brush.jpg")),
        "sound-scene-morning.jpg" => Some(include_bytes!("../assets/art/sound/scene-morning.jpg")),
        "sound-scene-bowl.jpg" => Some(include_bytes!("../assets/art/sound/scene-bowl.jpg")),
        "sound-scene-vajra.jpg" => Some(include_bytes!("../assets/art/sound/scene-vajra.jpg")),
        "sound-scene-rain.jpg" => Some(include_bytes!("../assets/art/sound/scene-rain.jpg")),
        "sound-inst-yinqing.jpg" => Some(include_bytes!("../assets/art/sound/inst-yinqing.jpg")),
        "sound-inst-bowl.jpg" => Some(include_bytes!("../assets/art/sound/inst-bowl.jpg")),
        "sound-inst-vajra.jpg" => Some(include_bytes!("../assets/art/sound/inst-vajra.jpg")),
        "sound-inst-bell.jpg" => Some(include_bytes!("../assets/art/sound/inst-bell.jpg")),
        "sound-inst-muyu.jpg" => Some(include_bytes!("../assets/art/sound/inst-muyu.jpg")),
        "arch-han-grandhall.jpg" => Some(include_bytes!("../assets/art/arch/arch-han-grandhall.jpg")),
        "arch-tibetan-gompa.jpg" => Some(include_bytes!("../assets/art/arch/arch-tibetan-gompa.jpg")),
        "arch-japanese-zen.jpg" => Some(include_bytes!("../assets/art/arch/arch-japanese-zen.jpg")),
        "arch-theravada-gold.jpg" => Some(include_bytes!("../assets/art/arch/arch-theravada-gold.jpg")),
        "arch-nalanda-brick.jpg" => Some(include_bytes!("../assets/art/arch/arch-nalanda-brick.jpg")),
        "arch-cloister-1000.jpg" => Some(include_bytes!("../assets/art/arch/arch-cloister-1000.jpg")),
        "arch-bell-drum-tower.jpg" => Some(include_bytes!("../assets/art/arch/arch-bell-drum-tower.jpg")),
        "arch-lotus-moat.jpg" => Some(include_bytes!("../assets/art/arch/arch-lotus-moat.jpg")),
        _ => None,
    };
    match bytes {
        Some(data) => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "image/jpeg"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            data,
        )
            .into_response(),
        None => (StatusCode::NOT_FOUND, "art not found").into_response(),
    }
}

async fn zen_site_art_asset(Path(file): Path<String>) -> impl IntoResponse {
    match crate::site_thumbs::get_site_thumb(file.as_str()) {
        Some(data) => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "image/jpeg"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            data,
        )
            .into_response(),
        None => (StatusCode::NOT_FOUND, "site art not found").into_response(),
    }
}

async fn zen_vendor_asset(Path(file): Path<String>) -> impl IntoResponse {
    match file.as_str() {
        "maplibre-gl.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/maplibre-gl.js").as_slice(),
        )
            .into_response(),
        "maplibre-gl.css" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "text/css; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/maplibre-gl.css").as_slice(),
        )
            .into_response(),
        "sites_geo_81.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/sites_geo_81.js").as_slice(),
        )
            .into_response(),
        "t2s_map.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/t2s_map.js").as_slice(),
        )
            .into_response(),
        "masters_deep.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/masters_deep.js").as_slice(),
        )
            .into_response(),
        "masters_research_30.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/masters_research_30.js").as_slice(),
        )
            .into_response(),
        "schools_research_18.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/schools_research_18.js").as_slice(),
        )
            .into_response(),
        "sites_research_81.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/sites_research_81.js").as_slice(),
        )
            .into_response(),
        "schools_flow.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/schools_flow.js").as_slice(),
        )
            .into_response(),
        "sites_arch_81.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/sites_arch_81.js").as_slice(),
        )
            .into_response(),
        "sites_3d_dna_81.js" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            include_bytes!("../assets/vendor/sites_3d_dna_81.js").as_slice(),
        )
            .into_response(),
        "ZhiMangXing-Regular.ttf" => (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "font/ttf"),
                (axum::http::header::CACHE_CONTROL, "public, max-age=604800"),
            ],
            include_bytes!("../assets/vendor/ZhiMangXing-Regular.ttf").as_slice(),
        )
            .into_response(),
        _ => (StatusCode::NOT_FOUND, "vendor asset not found").into_response(),
    }
}

async fn globe_tile_proxy(
    State(st): State<Arc<AppState>>,
    Path((layer, z, x, y)): Path<(String, u8, u32, u32)>,
) -> impl IntoResponse {
    if z > 17 {
        return (StatusCode::BAD_REQUEST, "zoom out of range").into_response();
    }
    let (upstream_url, ext, content_type) = match layer.as_str() {
        "imagery" => (
            format!(
                "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{}/{}/{}",
                z, y, x
            ),
            "jpg",
            "image/jpeg",
        ),
        "hillshade" => (
            format!(
                "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade_Dark/MapServer/tile/{}/{}/{}",
                z, y, x
            ),
            "jpg",
            "image/jpeg",
        ),
        "dem" => (
            format!(
                "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png",
                z, x, y
            ),
            "png",
            "image/png",
        ),
        _ => return (StatusCode::BAD_REQUEST, "unknown globe tile layer").into_response(),
    };

    let tile_dir = st
        .config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("globe_tiles")
        .join(&layer)
        .join(z.to_string());
    let tile_path = tile_dir.join(format!("{}_{}.{}", x, y, ext));

    // 1. Permanent local disk cache HIT (< 1ms, zero network)
    if let Ok(bytes) = tokio::fs::read(&tile_path).await {
        if !bytes.is_empty() {
            return (
                StatusCode::OK,
                [
                    (axum::http::header::CONTENT_TYPE, content_type),
                    (axum::http::header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
                    (axum::http::HeaderName::from_static("x-dg-tile-cache"), "HIT"),
                ],
                bytes,
            )
                .into_response();
        }
    }

    // 2. Cache MISS: fetch once from free upstream, persist to disk for all future loads
    static GLOBE_HTTP: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    let client = GLOBE_HTTP.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .user_agent("DharmaGate-Desktop/1.0")
            .build()
            .unwrap_or_default()
    });
    match client.get(&upstream_url).send().await {
        Ok(resp) if resp.status().is_success() => {
            if let Ok(bytes) = resp.bytes().await {
                if !bytes.is_empty() {
                    let _ = tokio::fs::create_dir_all(&tile_dir).await;
                    let tmp_path = tile_dir.join(format!("{}_{}.{}.tmp", x, y, ext));
                    if tokio::fs::write(&tmp_path, &bytes).await.is_ok() {
                        let _ = tokio::fs::rename(&tmp_path, &tile_path).await;
                    }
                    return (
                        StatusCode::OK,
                        [
                            (axum::http::header::CONTENT_TYPE, content_type),
                            (axum::http::header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
                            (axum::http::HeaderName::from_static("x-dg-tile-cache"), "MISS"),
                        ],
                        bytes.to_vec(),
                    )
                        .into_response();
                }
            }
            (StatusCode::BAD_GATEWAY, "empty tile response").into_response()
        }
        _ => (StatusCode::BAD_GATEWAY, "upstream tile fetch failed").into_response(),
    }
}

async fn practice_timer_page() -> Html<&'static str> {
    Html(include_str!("web_assets/practice_timer.html"))
}

async fn practice_chant_page() -> Html<&'static str> {
    Html(include_str!("web_assets/practice_chant.html"))
}

async fn practice_history_page() -> Html<&'static str> {
    Html(include_str!("web_assets/practice_history.html"))
}

async fn practice_sounds_page() -> Html<&'static str> {
    Html(include_str!("web_assets/practice_sounds.html"))
}

async fn practice_client_js() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(axum::http::header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        include_str!("web_assets/practice_client.js"),
    )
}

async fn practice_chant_client_js() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(axum::http::header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        include_str!("web_assets/practice_chant_client.js"),
    )
}

async fn fetch_and_cache_audio(
    st: &AppState,
    cache_name: &str,
    remote_path: &str,
) -> axum::response::Response {
    // Reject path traversal
    if cache_name.contains("..") || cache_name.contains('/') || cache_name.contains('\\') {
        return (StatusCode::BAD_REQUEST, "invalid audio filename").into_response();
    }
    let cache_dir = st
        .config
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("audio-cache");
    let cache_file = cache_dir.join(cache_name);
    if let Ok(bytes) = tokio::fs::read(&cache_file).await {
        if !bytes.is_empty() {
            return (
                StatusCode::OK,
                [
                    (axum::http::header::CONTENT_TYPE, "audio/mpeg"),
                    (axum::http::header::ACCEPT_RANGES, "bytes"),
                ],
                bytes,
            )
                .into_response();
        }
    }
    let url = format!("https://dharmagate.us{}", remote_path);
    if let Ok(client) = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
    {
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes().await {
                    let data = bytes.to_vec();
                    let _ = tokio::fs::create_dir_all(&cache_dir).await;
                    let _ = tokio::fs::write(&cache_file, &data).await;
                    return (
                        StatusCode::OK,
                        [
                            (axum::http::header::CONTENT_TYPE, "audio/mpeg"),
                            (axum::http::header::ACCEPT_RANGES, "bytes"),
                        ],
                        data,
                    )
                        .into_response();
                }
            }
        }
    }
    (StatusCode::NOT_FOUND, "audio unavailable offline").into_response()
}

async fn practice_audio_file(
    State(st): State<Arc<AppState>>,
    Path(file): Path<String>,
) -> impl IntoResponse {
    let embedded: Option<&'static [u8]> = match file.as_str() {
        "55f8b4c1884a-bowl-struck.mp3" => Some(include_bytes!("web_assets/practice/audio/55f8b4c1884a-bowl-struck.mp3")),
        "3447f2a1ef8a-bowl-rubbed.mp3" => Some(include_bytes!("web_assets/practice/audio/3447f2a1ef8a-bowl-rubbed.mp3")),
        "1d9ff7584363-mokugyo.mp3" => Some(include_bytes!("web_assets/practice/audio/1d9ff7584363-mokugyo.mp3")),
        _ => None,
    };
    if let Some(data) = embedded {
        return (
            StatusCode::OK,
            [
                (axum::http::header::CONTENT_TYPE, "audio/mpeg"),
                (axum::http::header::ACCEPT_RANGES, "bytes"),
            ],
            data,
        )
            .into_response();
    }
    fetch_and_cache_audio(&st, &file, &format!("/practice/audio/{}", file)).await
}

async fn practice_background_audio_file(
    State(st): State<Arc<AppState>>,
    Path(file): Path<String>,
) -> impl IntoResponse {
    let cache_name = format!("bg-{}", file);
    fetch_and_cache_audio(&st, &cache_name, &format!("/practice/audio/background/{}", file)).await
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

async fn local_databases(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let db_path = st.config.db_path.display().to_string();
    match st.store.database_inventory(&db_path) {
        Ok(inv) => (StatusCode::OK, Json(json!({"ok": true, "inventory": inv}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_explore_entities(
    State(st): State<Arc<AppState>>,
    Query(q): Query<SearchQuery>,
) -> impl IntoResponse {
    match st.store.list_explore_entities(&q.kind, &q.q) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn get_explore_entity(
    State(st): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    match st.store.get_explore_entity(&id) {
        Ok(Some(entity)) => (StatusCode::OK, Json(json!({"ok": true, "entity": entity}))),
        Ok(None) => (StatusCode::NOT_FOUND, Json(json!({"ok": false, "error": "entity not found"}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

#[derive(Deserialize)]
struct CanonCatalogueQuery {
    #[serde(default)]
    collection: String,
    #[serde(default)]
    q: String,
    #[serde(default = "default_page_one")]
    page: usize,
    #[serde(default = "default_canon_page_size")]
    page_size: usize,
}
fn default_page_one() -> usize { 1 }
fn default_canon_page_size() -> usize { 40 }

static CANON_CACHE_RUNNING: AtomicBool = AtomicBool::new(false);
static CANON_CACHE_DONE: AtomicUsize = AtomicUsize::new(0);
static CANON_CACHE_TOTAL: AtomicUsize = AtomicUsize::new(4885);

async fn canon_cache_status(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let cached = st.store.list_cached_canon_ids().map(|s| s.len()).unwrap_or(0);
    let total = crate::canon_texts::full_canon_catalogue().source_units;
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "running": CANON_CACHE_RUNNING.load(Ordering::Relaxed),
            "cached": cached,
            "total": total,
            "session_done": CANON_CACHE_DONE.load(Ordering::Relaxed),
        })),
    )
}

async fn canon_cache_all(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let total = crate::canon_texts::full_canon_catalogue().source_units;
    CANON_CACHE_TOTAL.store(total, Ordering::Relaxed);
    if CANON_CACHE_RUNNING.swap(true, Ordering::SeqCst) {
        let cached = st.store.list_cached_canon_ids().map(|s| s.len()).unwrap_or(0);
        return (StatusCode::OK, Json(json!({"ok": true, "running": true, "cached": cached, "total": total})));
    }
    CANON_CACHE_DONE.store(0, Ordering::Relaxed);
    let st_bg = Arc::clone(&st);
    tokio::spawn(async move {
        let existing = st_bg.store.list_cached_canon_ids().unwrap_or_default();
        let missing: Vec<_> = crate::canon_texts::full_canon_catalogue()
            .items
            .iter()
            .filter(|it| !existing.contains(&it.id))
            .cloned()
            .collect();
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .user_agent("DharmaGate-Desktop/0.2")
            .build();
        if let Ok(client) = client {
            for item in missing {
                if !CANON_CACHE_RUNNING.load(Ordering::Relaxed) {
                    break;
                }
                let url = format!("https://dharmagate.us/canon/zh/api/source/{}", item.id);
                if let Ok(resp) = client.get(&url).send().await {
                    if resp.status().is_success() {
                        if let Ok(xml) = resp.text().await {
                            let paragraphs = parse_cbeta_xml_to_paragraphs(&xml);
                            if !paragraphs.is_empty() {
                                let entry = CanonTextEntry {
                                    id: item.id.clone(),
                                    title: item.t.clone(),
                                    author: item.a.clone(),
                                    extent: if item.e.is_empty() {
                                        "已离线缓存".into()
                                    } else {
                                        format!("{}（已离线缓存）", item.e)
                                    },
                                    complete_offline: true,
                                    paragraphs,
                                    online_url: format!("https://dharmagate.us/canon/zh?unit={}", item.id),
                                };
                                let _ = st_bg.store.upsert_canon_text(&entry);
                                CANON_CACHE_DONE.fetch_add(1, Ordering::Relaxed);
                            }
                        }
                    }
                }
                tokio::time::sleep(std::time::Duration::from_millis(80)).await;
            }
        }
        CANON_CACHE_RUNNING.store(false, Ordering::SeqCst);
    });
    let cached = st.store.list_cached_canon_ids().map(|s| s.len()).unwrap_or(0);
    (StatusCode::OK, Json(json!({"ok": true, "running": true, "cached": cached, "total": total})))
}

async fn canon_catalogue(
    State(st): State<Arc<AppState>>,
    Query(q): Query<CanonCatalogueQuery>,
) -> impl IntoResponse {
    let cached_ids = st.store.list_cached_canon_ids().unwrap_or_default();
    let payload = search_full_canon(&q.collection, &q.q, q.page, q.page_size, &cached_ids);
    (StatusCode::OK, Json(payload))
}

async fn canon_text(State(st): State<Arc<AppState>>, Path(id): Path<String>) -> impl IntoResponse {
    let clean = id.strip_prefix("canon:").unwrap_or(&id).trim().to_string();
    let from_db = st.store.get_canon_text_from_db(&clean).ok().flatten();
    let is_short_seed = |e: &CanonTextEntry| -> bool {
        if clean == "T08n0251" {
            return false; // Heart Sutra is genuinely short (~260 chars)
        }
        let total_chars: usize = e.paragraphs.iter().map(|p| p.chars().count()).sum();
        (e.extent.contains("本机离线可读版") || e.paragraphs.len() <= 6) && total_chars < 1200
    };
    if let Some(entry) = from_db.as_ref() {
        if !is_short_seed(entry) {
            return (StatusCode::OK, Json(json!({"ok": true, "source": "local_sqlite", "entry": entry})));
        }
    }

    // Look up metadata from embedded full 4,885-sutra catalogue
    let meta = lookup_full_canon_item(&clean);
    let title = meta.map(|m| m.t.clone()).unwrap_or_else(|| clean.clone());
    let author = meta.map(|m| m.a.clone()).unwrap_or_default();
    let extent = meta.map(|m| m.e.clone()).unwrap_or_default();
    let online_url = format!("https://dharmagate.us/canon/zh?unit={}", clean);

    // On-demand fetch verified UNABRIDGED CBETA XML from dharmagate.us and permanently cache into local SQLite!
    if clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') && !clean.is_empty() {
        let source_url = format!("https://dharmagate.us/canon/zh/api/source/{}", clean);
        if let Ok(client) = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .user_agent("DharmaGate-Desktop/0.4")
            .build()
        {
            if let Ok(resp) = client.get(&source_url).send().await {
                if resp.status().is_success() {
                    if let Ok(xml) = resp.text().await {
                        let paragraphs = parse_cbeta_xml_to_paragraphs(&xml);
                        if !paragraphs.is_empty() {
                            let entry = CanonTextEntry {
                                id: clean.clone(),
                                title: title.clone(),
                                author: author.clone(),
                                extent: if extent.is_empty() {
                                    "已从全藏校勘版离线缓存全文".into()
                                } else {
                                    format!("{}（全文已离线缓存）", extent)
                                },
                                complete_offline: true,
                                paragraphs,
                                online_url: online_url.clone(),
                            };
                            let _ = st.store.upsert_canon_text(&entry);
                            return (
                                StatusCode::OK,
                                Json(json!({"ok": true, "source": "synced_and_cached", "entry": entry})),
                            );
                        }
                    }
                }
            }
        }
    }

    // Offline fallback: return local DB or built-in offline seed if network is unavailable
    if let Some(entry) = from_db.or_else(|| get_offline_canon_text(&clean)) {
        return (StatusCode::OK, Json(json!({"ok": true, "source": "local_sqlite_fallback", "entry": entry})));
    }

    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "source": "catalogue_metadata_only",
            "entry": {
                "id": clean,
                "title": title,
                "author": author,
                "extent": if extent.is_empty() { "目录已离线收录 · 联网打开一次即可永久缓存全文".into() } else { format!("{} · 联网打开一次即可永久缓存全文", extent) },
                "complete_offline": false,
                "paragraphs": ["此经目录已收录于本机 4,885 部全藏索引中。当前处于离线状态或暂无法连接线上全藏库，联网点击阅读一次后将自动永久缓存至本机离线数据库，供随时阅读与 Qwen3-TTS 语音朗读。"],
                "online_url": online_url
            }
        })),
    )
}

async fn auth_request_code(
    State(st): State<Arc<AppState>>,
    Json(req): Json<PasswordlessRequest>,
) -> impl IntoResponse {
    match st.store.request_login_code(req) {
        Ok((email, code)) => (
            StatusCode::OK,
            Json(json!({
                "ok": true,
                "email": email,
                "local_code": code,
                "expires_in_sec": 600,
                "message": "已生成 6 位无密码登录验证码（10 分钟内有效）"
            })),
        ),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn auth_verify_code(
    State(st): State<Arc<AppState>>,
    Json(req): Json<PasswordlessVerify>,
) -> impl IntoResponse {
    match st.store.verify_login_code(req) {
        Ok((user, token)) => (StatusCode::OK, Json(json!({"ok": true, "user": user, "token": token}))),
        Err(e) => (StatusCode::UNAUTHORIZED, Json(json!({"ok": false, "error": e}))),
    }
}

async fn auth_me(
    State(st): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> impl IntoResponse {
    let token = headers
        .get("x-dg-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if token.is_empty() {
        return (StatusCode::OK, Json(json!({"ok": true, "authenticated": false, "user": null})));
    }
    match st.store.get_session_user(token) {
        Ok(Some(user)) => (StatusCode::OK, Json(json!({"ok": true, "authenticated": true, "user": user}))),
        Ok(None) => (StatusCode::OK, Json(json!({"ok": true, "authenticated": false, "user": null}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn auth_logout(
    State(st): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> impl IntoResponse {
    let token = headers
        .get("x-dg-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let _ = st.store.logout_session(token);
    (StatusCode::OK, Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct EvidenceSearchInput {
    query: String,
    #[serde(default)]
    mode: String,
}

fn cross_module_links_for_edition(edition_id: &str) -> Value {
    let (explore_id, site_id) = match edition_id {
        "T08n0251" => ("patriarch:xuanzang", "DG-28"),
        "T08n0235" => ("school:chan-zen", "DG-01"),
        "T12n0366" => ("school:pureland-tradition", "DG-01"),
        "T15n0602" => ("school:theravada", "DG-28"),
        "T16n0677" => ("school:yogacara", "DG-28"),
        "T22n1429" | "T24n1484" => ("school:vinaya", "DG-01"),
        "T30n1564" | "T30n1568" => ("school:madhyamaka", "DG-28"),
        "T32n1666" => ("school:huayan", "DG-01"),
        _ => ("patriarch:shakyamuni", "DG-28"),
    };
    json!({
        "canon": format!("canon:{}", edition_id),
        "practiceChant": format!("/practice/chant?unit={}", edition_id),
        "explore": explore_id,
        "monastery": site_id,
        "media": "film"
    })
}

async fn evidence_search(
    State(st): State<Arc<AppState>>,
    Json(input): Json<EvidenceSearchInput>,
) -> impl IntoResponse {
    let q = input.query.trim();
    if q.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "query is required"})));
    }
    // Search SQLite cached full sutras FIRST so paragraph indices match the full reader 1:1
    let mut raw_sentences = st.store.search_cached_canon_sentences(q, 20);
    let mut seen_keys: std::collections::HashSet<(String, String)> = raw_sentences
        .iter()
        .map(|h| {
            (
                h.get("id").and_then(Value::as_str).unwrap_or("").to_string(),
                h.get("locator").and_then(Value::as_str).unwrap_or("").to_string(),
            )
        })
        .collect();
    if raw_sentences.len() < 20 {
        let offline_hits = search_offline_canon_sentences(q, 20);
        for hit in offline_hits {
            let key = (
                hit.get("id").and_then(Value::as_str).unwrap_or("").to_string(),
                hit.get("locator").and_then(Value::as_str).unwrap_or("").to_string(),
            );
            // Skip abridged offline hits if this sutra already matched in full SQLite cache
            let id_already_in_full = raw_sentences
                .iter()
                .any(|h| h.get("id").and_then(Value::as_str) == Some(key.0.as_str()));
            if !id_already_in_full && seen_keys.insert(key) {
                raw_sentences.push(hit);
                if raw_sentences.len() >= 20 {
                    break;
                }
            }
        }
    }
    let cached_total = st.store.list_cached_canon_ids().map(|s| s.len()).unwrap_or(12);
    let enriched_sentences: Vec<Value> = raw_sentences
        .into_iter()
        .map(|mut hit| {
            let edition_id = hit.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let title = hit.get("title").and_then(Value::as_str).unwrap_or("").to_string();
            let translator = hit.get("author").and_then(Value::as_str).unwrap_or("").to_string();
            let locator = hit.get("locator").and_then(Value::as_str).unwrap_or("").to_string();
            let quote = hit.get("snippet").and_then(Value::as_str).unwrap_or("").to_string();
            let unified = json!({
                "editionId": edition_id,
                "title": title,
                "translator": translator,
                "locator": locator,
                "quote": quote,
                "sourceOrigin": "local_sqlite_full_canon",
                "verified": !edition_id.is_empty() && !quote.is_empty(),
                "provenanceLabel": format!("《{}》 · {} · {} · 全藏 {} 部离线核验", title, edition_id, locator, cached_total),
                "deepLinks": cross_module_links_for_edition(&edition_id),
            });
            if let Some(obj) = hit.as_object_mut() {
                obj.insert("unifiedCitation".into(), unified);
            }
            hit
        })
        .collect();
    let catalogue_hits = st.store.hybrid_search(q, None, 15).unwrap_or_default();
    let semantic_vec = crate::lancedb_store::compute_ollama_embedding(&st.config.ollama_url, q).await;
    let semantic_hits = st
        .lancedb
        .query_with_vector("all", q, semantic_vec, 6)
        .unwrap_or_default();
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "citationContractVersion": "1.0",
            "query": q,
            "cachedCanonCount": cached_total,
            "mode": if input.mode.is_empty() { "phrase" } else { input.mode.as_str() },
            "sentences": enriched_sentences,
            "catalogue": catalogue_hits,
            "semanticMemory": semantic_hits
        })),
    )
}

#[derive(Deserialize)]
struct OpenUrlInput {
    url: String,
}

async fn system_open_url(Json(input): Json<OpenUrlInput>) -> impl IntoResponse {
    let u = input.url.trim();
    if !u.starts_with("https://") || u.contains(char::is_whitespace) {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "only https:// URLs are allowed"})));
    }
    #[cfg(target_os = "macos")]
    let spawn_res = std::process::Command::new("open").arg(u).spawn();
    #[cfg(target_os = "windows")]
    let spawn_res = std::process::Command::new("cmd").args(["/C", "start", "", u]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_res = std::process::Command::new("xdg-open").arg(u).spawn();
    match spawn_res {
        Ok(_) => (StatusCode::OK, Json(json!({"ok": true, "opened": u}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e.to_string()}))),
    }
}

async fn zen_spaces() -> Json<Value> {
    let spaces = zen_spaces_catalogue();
    Json(json!({"ok": true, "count": spaces.len(), "spaces": spaces}))
}

async fn get_avatar(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.get_avatar() {
        Ok(avatar) => (StatusCode::OK, Json(json!({"ok": true, "avatar": avatar}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn upsert_avatar(
    State(st): State<Arc<AppState>>,
    Json(input): Json<UpsertAvatarInput>,
) -> impl IntoResponse {
    match st.store.upsert_avatar(input) {
        Ok(avatar) => (StatusCode::OK, Json(json!({"ok": true, "avatar": avatar}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_sanctuaries(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_sanctuaries() {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_sanctuary(
    State(st): State<Arc<AppState>>,
    Json(input): Json<CreateSanctuaryInput>,
) -> impl IntoResponse {
    match st.store.create_sanctuary(input) {
        Ok(item) => (StatusCode::CREATED, Json(json!({"ok": true, "item": item}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

#[derive(Deserialize)]
struct LayoutUpdate {
    layout_json: String,
}

async fn update_sanctuary_layout(
    State(st): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(input): Json<LayoutUpdate>,
) -> impl IntoResponse {
    match st.store.update_sanctuary_layout(&id, &input.layout_json) {
        Ok(updated) => (StatusCode::OK, Json(json!({"ok": true, "updated": updated}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn find_sanctuary_by_invite(
    State(st): State<Arc<AppState>>,
    Path(code): Path<String>,
) -> impl IntoResponse {
    match st.store.find_sanctuary_by_invite(&code) {
        Ok(Some(item)) => (StatusCode::OK, Json(json!({"ok": true, "item": item}))),
        Ok(None) => (StatusCode::NOT_FOUND, Json(json!({"ok": false, "error": "invite code not found"}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn delete_sanctuary(
    State(st): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    match st.store.delete_sanctuary(&id) {
        Ok(deleted) => (StatusCode::OK, Json(json!({"ok": true, "deleted": deleted}))),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_room_messages(
    State(st): State<Arc<AppState>>,
    Path(code): Path<String>,
) -> impl IntoResponse {
    match st.store.list_room_messages(&code, 100) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "room": code, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn get_room_state(
    State(st): State<Arc<AppState>>,
    Path(code): Path<String>,
) -> impl IntoResponse {
    let peers: Vec<String> = st
        .room_peers
        .lock()
        .ok()
        .and_then(|m| m.get(&code).map(|s| s.iter().cloned().collect()))
        .unwrap_or_default();
    match st.store.get_room_state(&code) {
        Ok(state) => (
            StatusCode::OK,
            Json(json!({"ok": true, "state": state, "peers": peers, "peer_count": peers.len()})),
        ),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

fn site_paradigm(code: &str) -> (&'static str, &'static str) {
    match code {
        // 印度中心放射式佛塔与精舍（Stupa / Chaitya / Vihara）
        "DG-25" | "DG-26" | "DG-27" | "DG-28" | "DG-29" | "DG-32" | "DG-35" | "DG-36" | "DG-49" => (
            "indian_stupa",
            "印度中心放射式佛塔与精舍（Stupa · Chaitya · Vihara）",
        ),
        // 丝路与巴蜀石窟大乘传统
        "DG-18" => (
            "silk_road_grotto",
            "石窟与摩崖大乘造像范式（岩体热惰性与立体经变境教）",
        ),
        // 汉地净土大殿与莲池念佛场域
        "DG-02" | "DG-05" | "DG-07" | "DG-22" => (
            "han_pureland",
            "汉地净土大殿与莲池念佛场域（须弥坛声场耦合）",
        ),
        // 藏传萨迦/喜马拉雅立体坛城与依山叠建内倾厚墙
        "DG-19" | "DG-20" | "DG-30" | "DG-31" | "DG-33" | "DG-34" | "DG-60" | "DG-64" | "DG-66"
        | "DG-67" | "DG-68" | "DG-72" | "DG-74" | "DG-76" => (
            "tibetan_mandala",
            "藏传垂直立体坛城（依山叠建 · 内倾厚墙 · 高侧天窗与转经道）",
        ),
        // 南传上座部佛界/僧界二分（戒堂 Ubosot 八界石 Bai Sema vs 礼拜堂 Wihan）
        "DG-21" | "DG-37" | "DG-38" | "DG-39" | "DG-40" | "DG-41" | "DG-42" | "DG-43" | "DG-44"
        | "DG-45" | "DG-46" | "DG-63" | "DG-77" | "DG-79" | "DG-81" => (
            "theravada_sima",
            "南传上座部佛界/僧界二分（戒堂 Ubosot 八界石 · 礼拜堂 Wihan · 僧舍 Kuti）",
        ),
        // 日本禅宗僧堂一叠単 · 枯山水与缘侧灰空间
        "DG-53" | "DG-54" | "DG-55" | "DG-56" | "DG-70" => (
            "japanese_zen",
            "日本禅宗僧堂与缘侧灰空间（一叠単 · 枯山水效用逻辑 · 三默道场）",
        ),
        // 日本真言宗东密两部曼荼罗
        "DG-52" => (
            "japanese_shingon",
            "日本东密高野山两部曼荼罗与阿字观圣域",
        ),
        // 当代极简光影道场与全球人间佛教/正念生态道场
        "DG-23" | "DG-24" | "DG-61" | "DG-62" | "DG-65" | "DG-71" | "DG-73" | "DG-75" | "DG-78"
        | "DG-80" => (
            "contemporary_minimal",
            "当代极简光影与生态正念道场（清水混凝土 · 水镜光影 · 去装饰化境教）",
        ),
        // 汉地中轴纵深丛林（遵循《禅苑清规》与《营造法式》）
        _ => (
            "han_axial_chan",
            "汉地中轴纵深丛林（《禅苑清规》与《营造法式》减柱造）",
        ),
    }
}

fn canonical_defs_for_paradigm(
    paradigm: &str,
) -> Vec<(&'static str, &'static str, &'static str, &'static str, usize)> {
    match paradigm {
        "indian_stupa" => vec![
            ("MAIN", "覆钵佛塔右绕道（Pradakshina）", "roam", "围绕中心覆钵佛塔顺时针右绕 · 千人绕塔共修", 1000),
            ("CHAITYA", "支提礼拜坛（Chaitya）", "chant", "面向尽头佛塔与法轮 · 低频诵经共鸣场（100–500Hz）", 320),
            ("VIHARA", "毗诃罗精舍（Vihara）", "sit", "简朴石砌与砖构僧房 · 止语静坐与雨季安居", 240),
            ("BODHI", "菩提树下金刚禅座", "sutra", "树荫石座直契佛陀初转法轮与原始经藏研习", 160),
        ],
        "silk_road_grotto" => vec![
            ("MAIN", "摩崖大佛湾千人全景", "roam", "依山雕凿立体经变造像 · 岩体热惰性恒温圣域", 1000),
            ("CAVE", "中心塔柱礼拜窟（Chaitya）", "chant", "绕中心塔柱右绕礼拜 · 石窟天然低频混响诵持", 280),
            ("MEDITATE", "洞窟止语观像龛", "sit", "幽暗漫射光下观像入定 · 隔绝外界喧嚣", 200),
            ("ARCHIVE", "数字石窟与藻井档案阁", "sutra", "对照数字敦煌与北魏前塔后殿考古形制研读", 160),
        ],
        "han_pureland" => vec![
            ("MAIN", "大雄宝殿（减柱造千人礼佛）", "roam", "大跨度无柱视线通透 · 须弥坛声场耦合总坛", 1000),
            ("NIANFO", "万人念佛堂（齐诵声场）", "chant", "低频适度混响承托齐声持名 · 同步木鱼念佛", 400),
            ("LOTUS", "白莲池绕佛回廊", "sit", "经行绕佛与静坐观想极乐庄严 · 47–52 dBA 静谧庭院", 240),
            ("SUTRA", "阅藏写经阁", "sutra", "净土三经一论共读 · 宋刻善本抄经", 160),
        ],
        "tibetan_mandala" => vec![
            ("MAIN", "中层大经堂（高侧天窗与酥油灯）", "roam", "立体坛城核心 · 强紫外线外墙与幽暗酥油灯聚焦光束", 1000),
            ("KORA", "外围转经长廊（Kora）", "chant", "顺时针转经筒与六字大明咒共修 · 牦牛毛帘御寒声景", 360),
            ("DEBATE", "露台辩经场（五部大论）", "sutra", "因明逻辑与中观应成辩经 · 那烂陀理性学风", 200),
            ("STUPA", "顶层金顶灵塔与静观室", "sit", "依山顶层止观闭关 · 藏钵 136.1Hz 深定共鸣", 200),
        ],
        "theravada_sima" => vec![
            ("MAIN", "礼拜堂 Wihan（居士礼拜与听法）", "roam", "佛界开放大殿（无界石）· 深远叠檐阻隔热带烈日暴雨", 1000),
            ("UBOSOT", "戒堂 Ubosot（八界石 Bai Sema 结界）", "chant", "四周立 8 块叶形界石与地埋圣石 · 依法诵持巴利三藏", 280),
            ("CHEDI", "舍利塔右绕道（Chedi）", "sit", "热带林荫绕塔行禅与出入息念（Anapanasati）", 240),
            ("KUTI", "林间传统僧舍 Kuti（12×7 kheup）", "sutra", "恪守《僧残法》第6条律制尺度 · 简朴独处内观研习", 120),
        ],
        "japanese_zen" => vec![
            ("MAIN", "法堂与方丈全景", "roam", "宋元禅院中轴传承 · 白墙原木清寂千人共修", 1000),
            ("SODO", "僧堂（一叠「単」规制）", "sit", "起きて半畳、寝て一畳 · 只管打坐与三默道场", 280),
            ("ENGAWA", "枯山水庭与缘侧灰空间（Engawa）", "tea", "深檐漫射光下观白砂苔藓 · 效用逻辑心理缓冲带", 200),
            ("SANMO", "三默清净区（东司与浴室规制）", "sutra", "日常皆修行 · 禅林清规与《正法眼藏》共学", 120),
        ],
        "japanese_shingon" => vec![
            ("MAIN", "根本大塔（两部曼荼罗总坛）", "roam", "胎藏界与金刚界立体曼荼罗 · 盛唐密教仪轨千人共修", 1000),
            ("AJIKAN", "阿字观禅修道场", "sit", "观满月阿字本不生 · 金刚铃与真言共振", 260),
            ("OKUNOIN", "奥之院千年古杉参道", "chant", "古杉林间梵呗声明与三密相应持咒", 280),
            ("SHUKUBO", "宿坊写经与密教典籍阁", "sutra", "《大日经》《金刚顶经》研习与精进抄经", 160),
        ],
        "contemporary_minimal" => vec![
            ("MAIN", "水月极简主殿（清水混凝土与水镜）", "roam", "去装饰化当代境教 · 透明无柱体量悬浮于水池之上", 1000),
            ("LIGHTWALL", "镂空经文光影长廊（金刚经/心经）", "sit", "阳光将镂空经文投影至地面与禅修者身上 · 默照止观", 280),
            ("WALKPATH", "迂回净心水庭与正念行禅道", "chant", "以低窄入口与迂回路径剥离都市噪音 · 呼吸钟声行禅", 240),
            ("STUDY", "当代人间佛教与 AI 共学堂", "sutra", "佛法与现代心理学、生态伦理、AI 正见深度对谈", 200),
        ],
        _ => vec![
            ("MAIN", "大雄宝殿（减柱造千人礼佛）", "roam", "《营造法式》斗拱举折与减柱造无阻空间 · 千人总坛", 1000),
            ("CHANTANG", "禅堂（东西广单 · 跑香道 · 三默道场）", "sit", "供圣僧文殊龛 · 坐禅跑香与钟板香板清规", 280),
            ("FATANG", "法堂与照堂（住持升座说法）", "sutra", "大殿之后、方丈之前 · 祖师公案与经论共读", 220),
            ("SHANMEN", "山门与回廊（三解脱门过渡）", "chant", "空/无相/无作三门阻隔尘嚣 · 47–52 dBA 静谧声景", 240),
            ("WUGUAN", "五观斋堂与客堂", "tea", "依《禅苑清规》过堂食存五观 · 吃茶去轻声交流", 120),
        ],
    }
}

async fn get_site_dashboard(
    State(st): State<Arc<AppState>>,
    Path(site_id): Path<String>,
) -> impl IntoResponse {
    let norm_code = site_id
        .trim()
        .trim_start_matches("site:")
        .to_uppercase();
    let alt_id = format!("site:{norm_code}");
    let all_sanctuaries = st.store.list_sanctuaries().unwrap_or_default();
    let peer_map = st.room_peers.lock().ok();
    let count_for = |code: &str| -> usize {
        peer_map
            .as_ref()
            .and_then(|m| m.get(code).map(|s| s.len()))
            .unwrap_or(0)
    };

    let (paradigm, paradigm_label) = site_paradigm(&norm_code);
    let canonical_defs = canonical_defs_for_paradigm(paradigm);

    let mut total_online = 0usize;
    let mut canonical_rooms = Vec::with_capacity(canonical_defs.len());
    for (suffix, title, kind, desc, cap) in canonical_defs {
        let code = format!("{norm_code}-{suffix}");
        let pc = count_for(&code);
        total_online += pc;
        canonical_rooms.push(json!({
            "code": code,
            "name": title,
            "kind": kind,
            "desc": desc,
            "capacity": cap,
            "peer_count": pc,
            "is_owner_room": false
        }));
    }

    let mut owner_rooms = Vec::new();
    for s in all_sanctuaries {
        let sid = s.site_id.trim().to_uppercase();
        if sid == norm_code || sid == alt_id.to_uppercase() {
            let pc = count_for(&s.invite_code);
            total_online += pc;
            owner_rooms.push(json!({
                "id": s.id,
                "code": s.invite_code,
                "name": s.name,
                "owner_name": s.owner_name,
                "theme": s.theme,
                "site_id": s.site_id,
                "created_at": s.updated_at,
                "peer_count": pc,
                "capacity": 1000,
                "is_owner_room": true
            }));
        }
    }

    let total_rooms = canonical_rooms.len() + owner_rooms.len();
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "site_code": norm_code,
            "paradigm": paradigm,
            "paradigm_label": paradigm_label,
            "total_online": total_online,
            "total_rooms": total_rooms,
            "owner_rooms_count": owner_rooms.len(),
            "canonical_rooms": canonical_rooms,
            "owner_rooms": owner_rooms
        })),
    )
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
    let q_text = req.query.clone();
    let q_embed = compute_ollama_embedding(&st.config.ollama_url, &q_text).await;
    let brain_memories = st
        .lancedb
        .query_with_vector("all", &q_text, q_embed.clone(), 3)
        .unwrap_or_default();
    match grounded_dharma_chat(&st.config, &st.store, req).await {
        Ok(resp) => {
            let _ = st.lancedb.record_with_vector(
                NewActivityEventInput {
                    event_type: "ai_question".into(),
                    item_id: "ai".into(),
                    title: q_text.chars().take(80).collect(),
                    detail: resp.answer.chars().take(280).collect(),
                    progress_pct: 100,
                },
                q_embed,
            );
            let local_llm_used = resp.provider.to_lowercase().contains("ollama");
            let installed: Vec<&str> = if local_llm_used { vec!["qwen3.5-4b-q4"] } else { vec![] };
            let decision = resolve_model_route(RoutingSlot::Chat, &installed, &RoutingPolicy::default());
            let routing = OfflineInferenceEnvelope::from_decision(&decision, None);
            let mut val = json!(resp);
            if let Some(obj) = val.as_object_mut() {
                obj.insert("routing".into(), json!(routing));
                obj.insert("brain_memory_hits".into(), json!(brain_memories.len()));
            }
            (StatusCode::OK, Json(val))
        }
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": e}))),
    }
}

#[derive(Deserialize)]
struct PlanetQuery {
    #[serde(default)]
    topic: String,
}

#[derive(Deserialize)]
struct MoodQuery {
    #[serde(default)]
    mood: String,
}

#[derive(Deserialize)]
struct CoPracticeSummaryInput {
    #[serde(default)]
    room_name: String,
    #[serde(default)]
    incense_count: usize,
    #[serde(default)]
    meditation_minutes: usize,
}

async fn social_co_practice_summary(
    State(st): State<Arc<AppState>>,
    Json(req): Json<CoPracticeSummaryInput>,
) -> impl IntoResponse {
    let hall = if req.room_name.trim().is_empty() { "松风共修禅室" } else { req.room_name.trim() };
    let fallback = format!(
        "今日于「{}」与同修共上 {} 炷心香、共修静坐 {} 分钟。一念清净，众力和合；愿以此共修功德，普及于一切，我等与众生，皆共成佛道。",
        hall, req.incense_count.max(1), req.meditation_minutes.max(10)
    );
    let llm = grounded_dharma_chat(
        &st.config,
        &st.store,
        GroundedChatRequest {
            query: format!(
                "请用 80 字以内温润禅意的中文，为刚在「{}」完成上香 {} 炷、静坐 {} 分钟的同修生成一段共修回向纪要：",
                hall, req.incense_count.max(1), req.meditation_minutes.max(10)
            ),
            model: None,
            include_memory: false,
        },
    )
    .await;
    let summary = match llm {
        Ok(r) if r.provider.contains("ollama") && !r.answer.trim().is_empty() => r.answer,
        _ => fallback,
    };
    let _ = st.store.add_note(NewNoteInput {
        ref_type: "sanctuary".into(),
        ref_id: hall.into(),
        ref_title: format!("共修纪要 · {}", hall),
        content: summary.clone(),
    });
    (StatusCode::OK, Json(json!({"ok": true, "summary": summary})))
}

async fn social_mood_match(Query(q): Query<MoodQuery>) -> impl IntoResponse {
    (StatusCode::OK, Json(mood_match_prescription(&q.mood)))
}

async fn social_planet(
    State(st): State<Arc<AppState>>,
    Query(q): Query<PlanetQuery>,
) -> impl IntoResponse {
    (StatusCode::OK, Json(build_soul_planet(&st.store, &st.lancedb, &q.topic)))
}

async fn social_ai_host(
    State(st): State<Arc<AppState>>,
    Json(req): Json<AiHostRequest>,
) -> impl IntoResponse {
    let res = run_ai_party_host(&st.config, &st.store, req).await;
    if let (Some(room), Some(host), Some(msg)) = (
        res.get("room_code").and_then(Value::as_str),
        res.get("host_name").and_then(Value::as_str),
        res.get("message").and_then(Value::as_str),
    ) {
        if !room.is_empty() {
            let _ = st.store.add_room_message(room, "ai-host", host, msg);
            let _ = st.zen_bus.send(
                json!({"type": "chat", "room": room, "from": "ai-host", "name": host, "text": msg}).to_string(),
            );
        }
    }
    (StatusCode::OK, Json(res))
}

#[derive(Deserialize)]
struct MomentQuery {
    #[serde(default)]
    tag: String,
}
#[derive(Deserialize)]
struct NewMomentInput {
    #[serde(default = "default_author_name")]
    author_name: String,
    #[serde(default)]
    tradition: String,
    #[serde(default)]
    tag: String,
    content: String,
    #[serde(default)]
    sutra_quote: String,
}
fn default_author_name() -> String { "行者".into() }
#[derive(Deserialize)]
struct NewCommentInput {
    #[serde(default = "default_author_name")]
    author_name: String,
    text: String,
}
#[derive(Deserialize)]
struct PolishMomentInput {
    content: String,
}
#[derive(Deserialize)]
struct NewFriendInput {
    peer_id: String,
    name: String,
    #[serde(default)]
    tradition: String,
    #[serde(default)]
    bio: String,
    #[serde(default)]
    room_code: String,
}
#[derive(Deserialize)]
struct SendDmInput {
    #[serde(default = "default_author_name")]
    sender_name: String,
    text: String,
}

async fn list_social_moments(
    State(st): State<Arc<AppState>>,
    Query(q): Query<MomentQuery>,
) -> impl IntoResponse {
    match st.store.list_moments(&q.tag, 50) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn create_social_moment(
    State(st): State<Arc<AppState>>,
    Json(req): Json<NewMomentInput>,
) -> impl IntoResponse {
    let text = req.content.trim();
    if text.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "content required"})));
    }
    let tag = if req.tag.trim().is_empty() { "#早课打卡" } else { req.tag.trim() };
    let trad = if req.tradition.trim().is_empty() { "禅宗 · 止观" } else { req.tradition.trim() };
    match st.store.add_moment(&req.author_name, trad, tag, text, req.sutra_quote.trim()) {
        Ok(id) => {
            let embed = compute_ollama_embedding(&st.config.ollama_url, text).await;
            let _ = st.lancedb.record_with_vector(
                NewActivityEventInput {
                    event_type: "sutra_read".into(),
                    item_id: format!("moment:{}", id),
                    title: format!("佛友瞬间 {}", tag),
                    detail: text.chars().take(240).collect(),
                    progress_pct: 100,
                },
                embed,
            );
            (StatusCode::CREATED, Json(json!({"ok": true, "id": id})))
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn rejoice_social_moment(
    State(st): State<Arc<AppState>>,
    Path(id): Path<i64>,
) -> impl IntoResponse {
    match st.store.rejoice_moment(id) {
        Ok(count) => (StatusCode::OK, Json(json!({"ok": true, "rejoice_count": count}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn comment_social_moment(
    State(st): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(req): Json<NewCommentInput>,
) -> impl IntoResponse {
    if req.text.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "text required"})));
    }
    match st.store.add_moment_comment(id, &req.author_name, req.text.trim()) {
        Ok(cid) => (StatusCode::CREATED, Json(json!({"ok": true, "id": cid}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn ai_polish_moment(
    State(st): State<Arc<AppState>>,
    Json(req): Json<PolishMomentInput>,
) -> impl IntoResponse {
    let raw = req.content.trim();
    let fallback_quote = if raw.contains("静坐") || raw.contains("打坐") || raw.contains("焦虑") {
        "《心经》：心无罣碍，无罣碍故，无有恐怖。"
    } else if raw.contains("上香") || raw.contains("家人") || raw.contains("祈福") {
        "《阿弥陀经》：其国众生，无有众苦，但受诸乐。"
    } else {
        "《金刚经》：应无所住而生其心。"
    };
    let llm = grounded_dharma_chat(
        &st.config,
        &st.store,
        GroundedChatRequest {
            query: format!("请为下面这条佛友修学瞬间配一句最契合的真实佛经短句（带经名，不超过35字，不要多余解释）：{}", raw),
            model: None,
            include_memory: false,
        },
    )
    .await;
    let quote = match llm {
        Ok(r) if r.provider.contains("ollama") && !r.answer.trim().is_empty() => {
            r.answer.lines().next().unwrap_or(fallback_quote).chars().take(60).collect()
        }
        _ => fallback_quote.to_string(),
    };
    (StatusCode::OK, Json(json!({"ok": true, "sutra_quote": quote})))
}

async fn list_social_friends(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    match st.store.list_friends() {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn add_social_friend(
    State(st): State<Arc<AppState>>,
    Json(req): Json<NewFriendInput>,
) -> impl IntoResponse {
    match st.store.upsert_friend(&req.peer_id, &req.name, &req.tradition, &req.bio, &req.room_code) {
        Ok(()) => (StatusCode::CREATED, Json(json!({"ok": true}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_social_dm(
    State(st): State<Arc<AppState>>,
    Path(peer_id): Path<String>,
) -> impl IntoResponse {
    match st.store.list_direct_messages(&peer_id) {
        Ok(items) => (StatusCode::OK, Json(json!({"ok": true, "items": items}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn send_social_dm(
    State(st): State<Arc<AppState>>,
    Path(peer_id): Path<String>,
    Json(req): Json<SendDmInput>,
) -> impl IntoResponse {
    let text = req.text.trim();
    if text.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "text required"})));
    }
    let _ = st.store.add_direct_message(&peer_id, &req.sender_name, true, text);
    // If messaging an AI guide friend, immediately generate a warm reply!
    if peer_id.starts_with("ai-") {
        let reply = grounded_dharma_chat(
            &st.config,
            &st.store,
            GroundedChatRequest {
                query: format!("你正在佛学社区私信中回复一位同修，请用温暖简洁的 80 字以内回应：{}", text),
                model: None,
                include_memory: false,
            },
        )
        .await;
        let ai_msg = match reply {
            Ok(r) if r.provider.contains("ollama") && !r.answer.trim().is_empty() => r.answer,
            _ => "阿弥陀佛，收到你的心声了。随时欢迎进入 3D 禅室一起上香、吃茶静坐。".into(),
        };
        let _ = st.store.add_direct_message(&peer_id, "AI 善知识", false, &ai_msg);
    }
    let items = st.store.list_direct_messages(&peer_id).unwrap_or_default();
    (StatusCode::OK, Json(json!({"ok": true, "items": items})))
}

#[derive(Deserialize)]
struct RoomQuery {
    #[serde(default = "default_room")]
    room: String,
    #[serde(default)]
    peer: String,
}
fn default_room() -> String { "public-zen".into() }

async fn ws_zen_room(
    ws: WebSocketUpgrade,
    Query(q): Query<RoomQuery>,
    State(st): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_zen_socket(socket, st, q.room, q.peer))
}

async fn handle_zen_socket(mut socket: WebSocket, st: Arc<AppState>, room: String, peer: String) {
    let mut rx = st.zen_bus.subscribe();
    let peer_count = {
        let mut map = st.room_peers.lock().unwrap();
        let entry = map.entry(room.clone()).or_default();
        if !peer.is_empty() {
            entry.insert(peer.clone());
        }
        entry.len()
    };
    let room_state = st.store.get_room_state(&room).ok();
    let _ = socket
        .send(Message::Text(
            json!({
                "type": "welcome",
                "room": room,
                "peer": peer,
                "peer_count": peer_count,
                "room_state": room_state,
                "mode": "zen-sangha-webrtc",
                "silenceDefault": true
            })
            .to_string()
            .into(),
        ))
        .await;
    if !peer.is_empty() {
        let _ = st.zen_bus.send(
            json!({"type": "peer-joined", "room": room, "peer": peer, "from": peer, "peer_count": peer_count}).to_string(),
        );
    }
    loop {
        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Text(txt))) => {
                        if let Ok(mut v) = serde_json::from_str::<Value>(&txt) {
                            let msg_type = v.get("type").and_then(Value::as_str).unwrap_or("").to_string();
                            if msg_type == "chat" {
                                let name = v.get("name").and_then(Value::as_str).unwrap_or("同修");
                                let text = v.get("text").and_then(Value::as_str).unwrap_or("");
                                let _ = st.store.add_room_message(&room, &peer, name, text);
                            } else if msg_type == "chant" {
                                let mantra = v.get("mantra").and_then(Value::as_str).unwrap_or("南无阿弥陀佛");
                                let delta = v.get("delta").and_then(Value::as_i64).unwrap_or(1);
                                if let Ok(rs) = st.store.add_room_chant(&room, mantra, delta) {
                                    if let Some(obj) = v.as_object_mut() {
                                        obj.insert("room_total".into(), json!(rs.total_chants));
                                    }
                                }
                            } else if msg_type == "meditation" {
                                let action = v.get("action").and_then(Value::as_str).unwrap_or("start");
                                let minutes = v.get("minutes").and_then(Value::as_i64).unwrap_or(20);
                                let title = v.get("title").and_then(Value::as_str).unwrap_or("共修静坐");
                                let active = action == "start";
                                let _ = st.store.set_room_meditation(&room, active, minutes, title);
                            } else if msg_type == "incense" {
                                let name = v.get("name").and_then(Value::as_str).unwrap_or("同修");
                                let wish = v.get("wish").and_then(Value::as_str).unwrap_or("愿身心安乐，法喜充满");
                                let text = format!("🕯️ 敬上心香一炷 · {}", wish);
                                let _ = st.store.add_room_message(&room, &peer, name, &text);
                            }
                            if let Some(obj) = v.as_object_mut() {
                                obj.insert("room".into(), Value::String(room.clone()));
                                if !peer.is_empty() && !obj.contains_key("from") {
                                    obj.insert("from".into(), Value::String(peer.clone()));
                                }
                            }
                            let _ = st.zen_bus.send(v.to_string());
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    _ => {}
                }
            }
            broadcast_msg = rx.recv() => {
                if let Ok(msg) = broadcast_msg {
                    if let Ok(v) = serde_json::from_str::<Value>(&msg) {
                        if v.get("room").and_then(Value::as_str) == Some(room.as_str()) {
                            if socket.send(Message::Text(msg.into())).await.is_err() {
                                break;
                            }
                        }
                    }
                }
            }
        }
    }
    if !peer.is_empty() {
        let remaining = {
            let mut map = st.room_peers.lock().unwrap();
            if let Some(set) = map.get_mut(&room) {
                set.remove(&peer);
                set.len()
            } else {
                0
            }
        };
        let _ = st.zen_bus.send(
            json!({"type": "peer-left", "room": room, "peer": peer, "from": peer, "peer_count": remaining}).to_string(),
        );
    }
}

#[derive(Deserialize)]
struct FeedbackAnalyzeInput {
    text: String,
    #[serde(default)]
    source_mode: String,
    #[serde(default)]
    current_tab: String,
}

#[derive(Deserialize)]
struct FeedbackSubmitInput {
    raw_text: String,
    #[serde(default)]
    source_mode: String,
    #[serde(default)]
    current_tab: String,
    category: String,
    priority: String,
    title: String,
    suggested_module: String,
    structured_requirement: String,
    #[serde(default)]
    acceptance_criteria: Vec<String>,
}

fn classify_feedback_deterministic(raw: &str, current_tab: &str) -> Value {
    let t = raw.trim();
    let lower = t.to_lowercase();
    let (category, module, priority) = if lower.contains("崩溃") || lower.contains("打不开") || lower.contains("无法") || lower.contains("报错") || lower.contains("bug") || lower.contains("错误") || lower.contains("卡死") || lower.contains("没反应") {
        ("缺陷反馈 (Bug)", if current_tab.is_empty() { "核心稳定性" } else { current_tab }, "P0 紧急")
    } else if lower.contains("声音") || lower.contains("引磬") || lower.contains("木鱼") || lower.contains("唱钵") || lower.contains("咒") || lower.contains("双耳") || lower.contains("音频") || lower.contains("朗读") || lower.contains("tts") {
        ("声学与法器", "禅密科学声场与 TTS 诵经", "P1 高")
    } else if lower.contains("3d") || lower.contains("道场") || lower.contains("共修") || lower.contains("聊天") || lower.contains("邀请") || lower.contains("灵犀") || lower.contains("社交") || lower.contains("朋友") || lower.contains("形象") {
        ("3D 社交与道场", "3D 莲华灵犀社交与派对道场", "P1 高")
    } else if lower.contains("经") || lower.contains("检索") || lower.contains("ai") || lower.contains("markdown") || lower.contains("回答") || lower.contains("模型") || lower.contains("大脑") {
        ("经藏与 AI 质量", "4,885 离线全藏与正觉 AI 引导师", "P1 高")
    } else if lower.contains("界面") || lower.contains("排版") || lower.contains("颜色") || lower.contains("美观") || lower.contains("拥挤") || lower.contains("动画") || lower.contains("图片") || lower.contains("首页") || lower.contains("ux") || lower.contains("ui") {
        ("界面体验 (UX)", "宋风视觉与交互层次", "P1 高")
    } else {
        ("功能需求", "达摩之门产品体验", "P2 中")
    };
    let short_title: String = t.chars().take(24).collect();
    let title = if t.chars().count() > 24 {
        format!("【{}】{}…", category.split(' ').next().unwrap_or(category), short_title)
    } else {
        format!("【{}】{}", category.split(' ').next().unwrap_or(category), short_title)
    };
    let structured = format!(
        "背景与痛点：用户在「{}」场景反馈——「{}」。\n期望目标：优化「{}」链路，提供清晰直观、低心智负担且符合宋风禅意审美的交互体验。",
        if current_tab.is_empty() { "主界面" } else { current_tab },
        t,
        module
    );
    let ac = vec![
        format!("复现并定位「{}」对应的核心交互或渲染问题", module),
        "在 Mac 本地客户端与线上浏览器端同步完成改造并保持离线可用".to_string(),
        "通过 Playwright 实机回归验证，0 控制台错误且体验流畅".to_string(),
    ];
    json!({
        "ok": true,
        "ai_engine": "local-song-classifier",
        "category": category,
        "priority": priority,
        "title": title,
        "suggested_module": module,
        "structured_requirement": structured,
        "acceptance_criteria": ac
    })
}

async fn analyze_feedback(
    State(_st): State<Arc<AppState>>,
    Json(input): Json<FeedbackAnalyzeInput>,
) -> impl IntoResponse {
    let text = input.text.trim();
    if text.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "请先录音或输入反馈内容"})));
    }
    let fallback = classify_feedback_deterministic(text, &input.current_tab);

    // Attempt local Ollama structured JSON classification with tight timeout (6s)
    let prompt = format!(
        "你是达摩之门（AI 原生 3D 佛学修学与社交平台）的资深产品经理。请将用户的原始反馈归类并提炼为明确的结构化需求，只输出合法 JSON，不要输出任何额外解释。\n\
        JSON 字段要求：\n\
        - category: 从 [\"功能需求\",\"界面体验 (UX)\",\"缺陷反馈 (Bug)\",\"声学与法器\",\"经藏与 AI 质量\",\"3D 社交与道场\"] 中选 1 个\n\
        - priority: 从 [\"P0 紧急\",\"P1 高\",\"P2 中\"] 中选 1 个\n\
        - title: 18字以内的精准需求标题\n\
        - suggested_module: 归属模块名称\n\
        - structured_requirement: 100字以内，包含「背景痛点 + 期望方案」\n\
        - acceptance_criteria: 字符串数组，2-3条可验收标准\n\
        当前页面：{}\n输入方式：{}\n用户原始反馈：{}",
        if input.current_tab.is_empty() { "首页" } else { &input.current_tab },
        if input.source_mode.is_empty() { "text" } else { &input.source_mode },
        text
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build();
    if let Ok(cli) = client {
        let body = json!({
            "model": "qwen3.5:4b",
            "stream": false,
            "format": "json",
            "messages": [
                {"role": "system", "content": "只返回合法 JSON 对象。"},
                {"role": "user", "content": prompt}
            ]
        });
        if let Ok(resp) = cli.post("http://127.0.0.1:11434/api/chat").json(&body).send().await {
            if resp.status().is_success() {
                if let Ok(v) = resp.json::<Value>().await {
                    if let Some(content) = v.pointer("/message/content").and_then(|c| c.as_str()) {
                        if let Ok(parsed) = serde_json::from_str::<Value>(content.trim()) {
                            let cat = parsed.get("category").and_then(|x| x.as_str()).unwrap_or_else(|| fallback["category"].as_str().unwrap_or("功能需求"));
                            let pri = parsed.get("priority").and_then(|x| x.as_str()).unwrap_or_else(|| fallback["priority"].as_str().unwrap_or("P1 高"));
                            let title = parsed.get("title").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).unwrap_or_else(|| fallback["title"].as_str().unwrap_or("用户反馈需求"));
                            let module = parsed.get("suggested_module").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).unwrap_or_else(|| fallback["suggested_module"].as_str().unwrap_or("核心体验"));
                            let req_txt = parsed.get("structured_requirement").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).unwrap_or_else(|| fallback["structured_requirement"].as_str().unwrap_or(text));
                            let ac = parsed.get("acceptance_criteria").and_then(|x| x.as_array()).cloned().filter(|a| !a.is_empty()).unwrap_or_else(|| fallback["acceptance_criteria"].as_array().cloned().unwrap_or_default());
                            return (StatusCode::OK, Json(json!({
                                "ok": true,
                                "ai_engine": "ollama:qwen3.5:4b",
                                "category": cat,
                                "priority": pri,
                                "title": title,
                                "suggested_module": module,
                                "structured_requirement": req_txt,
                                "acceptance_criteria": ac
                            })));
                        }
                    }
                }
            }
        }
    }

    (StatusCode::OK, Json(fallback))
}

async fn submit_feedback(
    State(st): State<Arc<AppState>>,
    Json(input): Json<FeedbackSubmitInput>,
) -> impl IntoResponse {
    if input.raw_text.trim().is_empty() && input.title.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({"ok": false, "error": "反馈内容不能为空"})));
    }
    let payload = json!({
        "raw_text": input.raw_text.trim(),
        "source_mode": if input.source_mode.is_empty() { "text" } else { &input.source_mode },
        "current_tab": input.current_tab,
        "category": input.category,
        "priority": input.priority,
        "title": input.title,
        "suggested_module": input.suggested_module,
        "structured_requirement": input.structured_requirement,
        "acceptance_criteria": input.acceptance_criteria,
        "version": CURRENT_VERSION,
        "status": "已入 Backlog"
    });
    match st.store.add_note(NewNoteInput {
        ref_type: "feedback".to_string(),
        ref_id: input.category.clone(),
        ref_title: input.title.clone(),
        content: payload.to_string(),
    }) {
        Ok(saved) => (StatusCode::CREATED, Json(json!({"ok": true, "id": saved.id, "created_at": saved.updated_at, "item": payload}))),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"ok": false, "error": e}))),
    }
}

async fn list_feedback(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    let notes = st.store.list_notes(150).unwrap_or_default();
    let mut items = Vec::new();
    for n in notes {
        if n.ref_type == "feedback" {
            let parsed = serde_json::from_str::<Value>(&n.content).unwrap_or_else(|_| json!({
                "title": n.ref_title,
                "structured_requirement": n.content,
                "category": n.ref_id,
                "priority": "P2 中",
                "status": "已入 Backlog"
            }));
            items.push(json!({
                "id": n.id,
                "created_at": n.updated_at,
                "data": parsed
            }));
        }
    }
    (StatusCode::OK, Json(json!({"ok": true, "total": items.len(), "items": items})))
}

async fn transcribe_local_asr(body: axum::body::Bytes) -> impl IntoResponse {
    if body.len() < 44 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "录音音频为空或过短，请再试一次"})),
        );
    }
    let tmp_wav = std::env::temp_dir().join(format!(
        "dg_asr_{}_{}.wav",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    ));
    if let Err(e) = tokio::fs::write(&tmp_wav, &body).await {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": format!("写入临时音频失败: {}", e)})),
        );
    }

    // Priority 1: Local offline sherpa-onnx INT8 Paraformer Chinese ASR (~/.dharmagate/models/sherpa-zh-asr)
    let home = std::env::var("HOME").unwrap_or_default();
    let venv_py = std::path::PathBuf::from(&home).join(".dharmagate/asr-venv/bin/python");
    let sherpa_dir = std::path::PathBuf::from(&home).join(".dharmagate/models/sherpa-zh-asr");
    if venv_py.is_file() && sherpa_dir.join("model.int8.onnx").is_file() && sherpa_dir.join("tokens.txt").is_file() {
        let py_script = r#"
import sys, wave, numpy as np, sherpa_onnx
wav_path, model_path, tokens_path = sys.argv[1], sys.argv[2], sys.argv[3]
rec = sherpa_onnx.OfflineRecognizer.from_paraformer(
    paraformer=model_path,
    tokens=tokens_path,
    num_threads=4,
    provider="cpu",
)
with wave.open(wav_path, "rb") as wf:
    sr = wf.getframerate()
    ch = wf.getnchannels()
    raw = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        raw = raw.reshape(-1, ch).mean(axis=1)
stream = rec.create_stream()
stream.accept_waveform(sr, raw)
rec.decode_stream(stream)
print((stream.result.text or "").strip())
"#;
        let out = tokio::process::Command::new(&venv_py)
            .arg("-c")
            .arg(py_script)
            .arg(&tmp_wav)
            .arg(sherpa_dir.join("model.int8.onnx"))
            .arg(sherpa_dir.join("tokens.txt"))
            .output()
            .await;
        let _ = tokio::fs::remove_file(&tmp_wav).await;
        match out {
            Ok(o) if o.status.success() => {
                let txt = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if !txt.is_empty() {
                    return (
                        StatusCode::OK,
                        Json(json!({
                            "ok": true,
                            "text": txt,
                            "engine": "本机离线 sherpa-onnx INT8 中文语音模型"
                        })),
                    );
                }
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(json!({"ok": false, "error": "未识别到清晰人声，请靠近麦克风口述后再试"})),
                );
            }
            Ok(o) => {
                let err = String::from_utf8_lossy(&o.stderr).trim().to_string();
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({"ok": false, "error": format!("本机离线 ASR 运行异常: {}", err.lines().last().unwrap_or("未知错误"))})),
                );
            }
            Err(e) => {
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({"ok": false, "error": format!("启动本机离线 ASR 失败: {}", e)})),
                );
            }
        }
    }

    // Priority 2: Local Qwen3-ASR 0.6B INT8 binary if installed
    let qwen_asr_dir = std::path::PathBuf::from(&home).join(".dharmagate/models/qwen3-asr-0.6b-int8");
    if qwen_asr_dir.join("tokens.txt").is_file() {
        let bin = qwen_asr_dir.join("sherpa-onnx-offline");
        if bin.is_file() {
            if let Ok(out) = tokio::process::Command::new(&bin)
                .arg(format!("--tokens={}", qwen_asr_dir.join("tokens.txt").display()))
                .arg(format!("--paraformer={}", qwen_asr_dir.join("model.int8.onnx").display()))
                .arg(&tmp_wav)
                .output()
                .await
            {
                let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if out.status.success() && !txt.is_empty() {
                    let _ = tokio::fs::remove_file(&tmp_wav).await;
                    return (
                        StatusCode::OK,
                        Json(json!({"ok": true, "text": txt, "engine": "Qwen3-ASR 0.6B INT8 (本机离线)"})),
                    );
                }
            }
        }
    }

    // Priority 2: Local offline faster-whisper INT8 AI ASR (~/.dharmagate/asr-venv)
    let venv_py = std::path::PathBuf::from(&home).join(".dharmagate/asr-venv/bin/python");
    if venv_py.is_file() {
        let py_script = r#"
import sys
from faster_whisper import WhisperModel
wav_path = sys.argv[1]
model = WhisperModel("base", device="cpu", compute_type="int8")
segs, _ = model.transcribe(wav_path, language="zh", beam_size=3, vad_filter=True)
text = "".join(s.text for s in segs).strip()
print(text)
"#;
        let out = tokio::process::Command::new(&venv_py)
            .arg("-c")
            .arg(py_script)
            .arg(&tmp_wav)
            .output()
            .await;
        let _ = tokio::fs::remove_file(&tmp_wav).await;
        match out {
            Ok(o) if o.status.success() => {
                let txt = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if !txt.is_empty() {
                    return (
                        StatusCode::OK,
                        Json(json!({
                            "ok": true,
                            "text": txt,
                            "engine": "本机离线 AI 语音模型 (Whisper INT8 · zh)"
                        })),
                    );
                }
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(json!({
                        "ok": false,
                        "error": "未识别到清晰人声，请靠近麦克风清晰口述后再试"
                    })),
                );
            }
            Ok(o) => {
                let err = String::from_utf8_lossy(&o.stderr).trim().to_string();
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({
                        "ok": false,
                        "error": format!("本机 AI 语音模型运行异常: {}", err.lines().last().unwrap_or("未知错误"))
                    })),
                );
            }
            Err(e) => {
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({"ok": false, "error": format!("启动本机 AI 语音模型失败: {}", e)})),
                );
            }
        }
    }

    let _ = tokio::fs::remove_file(&tmp_wav).await;
    (
        StatusCode::SERVICE_UNAVAILABLE,
        Json(json!({
            "ok": false,
            "error": "未检测到本机离线 ASR 模型，请在「本地模型」中安装 Qwen3-ASR 0.6B INT8"
        })),
    )
}

#[cfg(test)]
mod m2_isolated_negative_tests {
    use super::*;

    #[tokio::test]
    async fn negative_offline_privacy_lock_chat_degrades_with_zero_exfil() {
        let resp = desktop_model_routing_resolve(Json(DesktopModelRoutingInput {
            slot: "chat".into(),
            installed_models: vec![],
            policy: RoutingPolicy {
                privacy_lock: true,
                allow_cloud_fallback: false,
                is_offline: true,
            },
        }))
        .await
        .into_response();
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(resp.into_body(), 16 * 1024).await.unwrap();
        let v: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(v["exfiltrates_to_cloud"], json!(false));
        assert_eq!(v["target"], json!("degraded_local"));
        assert_eq!(v["reason_code"], json!("DEGRADED_LEXICAL_ONLY"));
        assert_eq!(v["degraded"], json!(true));
    }

    #[tokio::test]
    async fn negative_missing_qwen3_tts_returns_503_model_required_and_zero_exfil() {
        let resp = desktop_model_routing_resolve(Json(DesktopModelRoutingInput {
            slot: "tts".into(),
            installed_models: vec![],
            policy: RoutingPolicy {
                privacy_lock: true,
                allow_cloud_fallback: false,
                is_offline: true,
            },
        }))
        .await
        .into_response();
        assert_eq!(resp.status(), StatusCode::SERVICE_UNAVAILABLE);
        let bytes = axum::body::to_bytes(resp.into_body(), 16 * 1024).await.unwrap();
        let v: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(v["ok"], json!(false));
        assert_eq!(v["exfiltrates_to_cloud"], json!(false));
        assert_eq!(v["target"], json!("blocked_install_required"));
        assert_eq!(v["required_model_id"], json!("qwen3-tts-0.6b-customvoice"));
    }

    #[tokio::test]
    async fn negative_invalid_slot_rejected_with_400() {
        let resp = desktop_model_routing_resolve(Json(DesktopModelRoutingInput {
            slot: "unknown_slot".into(),
            installed_models: vec![],
            policy: RoutingPolicy::default(),
        }))
        .await
        .into_response();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn negative_non_https_open_url_rejected() {
        for bad in ["file:///etc/passwd", "javascript:alert(1)", "http://127.0.0.1:17420/health"] {
            let resp = system_open_url(Json(OpenUrlInput { url: bad.into() }))
                .await
                .into_response();
            assert_eq!(resp.status(), StatusCode::BAD_REQUEST, "must reject {}", bad);
        }
    }
}
