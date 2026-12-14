use dharmagate_core::config::CoreConfig;
use dharmagate_core::start_local_core;
use serde::Serialize;
use tauri::State;

struct ZenCoreState {
    gateway_url: String,
}

#[derive(Serialize)]
struct DesktopBridgeInfo {
    version: String,
    engine: String,
    gateway_url: String,
    supports_zen_3d: bool,
    supports_local_ai: bool,
    supports_local_mcp: bool,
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
    }
}

pub fn run() {
    let rt = tokio::runtime::Runtime::new().expect("failed to create tokio runtime");
    let mut cfg = CoreConfig::default();
    cfg.port = 0; // Ephemeral conflict-free localhost port
    let addr = rt
        .block_on(start_local_core(cfg))
        .expect("failed to start dharmagate-core local gateway");
    let gateway_url = format!("http://{}/", addr);

    tauri::Builder::default()
        .manage(ZenCoreState { gateway_url })
        .invoke_handler(tauri::generate_handler![get_desktop_info])
        .run(tauri::generate_context!())
        .expect("error while running DharmaGate Zen Tauri application");

    drop(rt);
}
