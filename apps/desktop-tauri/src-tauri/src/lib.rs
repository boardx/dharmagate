use dharmagate_core::config::CoreConfig;
use dharmagate_core::start_local_core;
use serde::Serialize;
use std::sync::Mutex;
use tauri::{Manager, State};

struct ZenCoreState {
    gateway_url: String,
    pending_room: Mutex<Option<String>>,
}

#[derive(Serialize)]
struct DesktopBridgeInfo {
    version: String,
    engine: String,
    gateway_url: String,
    supports_zen_3d: bool,
    supports_local_ai: bool,
    supports_local_mcp: bool,
    supports_deep_link: bool,
}

#[tauri::command]
fn get_desktop_info(state: State<'_, ZenCoreState>) -> DesktopBridgeInfo {
    DesktopBridgeInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        engine: "tauri2+dharmagate-core-rust".to_string(),
        gateway_url: state.gateway_url.clone(),
        supports_zen_3d: true,
        supports_local_ai: true,
        supports_local_mcp: true,
        supports_deep_link: true,
    }
}

#[tauri::command]
fn take_pending_deep_link(state: State<'_, ZenCoreState>) -> Option<String> {
    state.pending_room.lock().ok().and_then(|mut g| g.take())
}

/// Extracts a room code from `dharmagate://join?room=DG-SOUL-LOTUS`,
/// `dharmagate://room/DG-SOUL-LOTUS`, or `https://dharmagate.us/social?room=DG-SOUL-LOTUS`.
fn extract_room_from_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if let Some(q_idx) = trimmed.find('?') {
        let query = &trimmed[q_idx + 1..];
        for pair in query.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k == "room" || k == "invite" {
                    let clean: String = v
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                        .take(48)
                        .collect();
                    if !clean.is_empty() {
                        return Some(clean);
                    }
                }
            }
        }
    }
    if let Some(rest) = trimmed.strip_prefix("dharmagate://room/") {
        let clean: String = rest
            .split(&['?', '#', '/'][..])
            .next()
            .unwrap_or("")
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .take(48)
            .collect();
        if !clean.is_empty() {
            return Some(clean);
        }
    }
    None
}

fn dispatch_room_to_webview(app: &tauri::AppHandle, room: &str) {
    if let Some(st) = app.try_state::<ZenCoreState>() {
        if let Ok(mut guard) = st.pending_room.lock() {
            *guard = Some(room.to_string());
        }
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        let safe_js = format!(
            "if (window.handleDharmaGateDeepLink) {{ window.handleDharmaGateDeepLink({:?}); }}",
            room
        );
        let _ = win.eval(&safe_js);
    }
}

pub fn run() {
    let rt = tokio::runtime::Runtime::new().expect("failed to create tokio runtime");
    let cfg = CoreConfig::default();
    let addr = match rt.block_on(start_local_core(cfg.clone())) {
        Ok(a) => a,
        Err(_) => {
            let mut fallback = cfg;
            fallback.port = 0;
            rt.block_on(start_local_core(fallback))
                .expect("failed to start dharmagate-core local gateway")
        }
    };
    let gateway_url = format!("http://{}/", addr);

    // Check CLI args for deep-link on cold start (Windows/Linux/macOS CLI launch)
    let initial_room = std::env::args().skip(1).find_map(|a| extract_room_from_url(&a));

    let app = tauri::Builder::default()
        .manage(ZenCoreState {
            gateway_url,
            pending_room: Mutex::new(initial_room),
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_info,
            take_pending_deep_link
        ])
        .build(tauri::generate_context!())
        .expect("error while building DharmaGate Zen Tauri application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = event {
            for url in urls {
                if let Some(room) = extract_room_from_url(url.as_str()) {
                    dispatch_room_to_webview(app_handle, &room);
                    break;
                }
            }
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });

    drop(rt);
}
