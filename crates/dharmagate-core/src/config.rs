use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct CoreConfig {
    pub host: String,
    pub port: u16,
    pub db_path: PathBuf,
    pub ollama_url: String,
    pub default_model: String,
    pub static_dir: Option<PathBuf>,
    pub seed_json_path: Option<PathBuf>,
}

impl Default for CoreConfig {
    fn default() -> Self {
        let data_dir = std::env::var("DHARMAGATE_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| {
                let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
                PathBuf::from(home)
                    .join("Library")
                    .join("Application Support")
                    .join("dharmagate-desktop")
            });
        let port = std::env::var("DHARMAGATE_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(17420);
        Self {
            host: "127.0.0.1".into(),
            port,
            db_path: data_dir.join("dharmagate-local.db"),
            ollama_url: std::env::var("OLLAMA_HOST")
                .unwrap_or_else(|_| "http://127.0.0.1:11434".into()),
            default_model: std::env::var("DHARMAGATE_AI_MODEL")
                .unwrap_or_else(|_| "qwen3.5:4b".into()),
            static_dir: std::env::var("DHARMAGATE_STATIC_DIR").ok().map(PathBuf::from),
            seed_json_path: std::env::var("DHARMAGATE_SEED_JSON").ok().map(PathBuf::from),
        }
    }
}
