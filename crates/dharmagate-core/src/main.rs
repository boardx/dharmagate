use dharmagate_core::config::CoreConfig;
use dharmagate_core::start_local_core;

#[tokio::main]
async fn main() {
    let config = CoreConfig::default();
    match start_local_core(config).await {
        Ok(addr) => {
            println!("DharmaGate Rust Local Core listening on http://{}", addr);
            let _ = tokio::signal::ctrl_c().await;
        }
        Err(err) => {
            eprintln!("Failed to start DharmaGate Local Core: {}", err);
            std::process::exit(1);
        }
    }
}
