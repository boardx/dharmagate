use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::io::AsyncWriteExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalModelSpec {
    pub id: String,
    pub capability: String,
    pub name: String,
    pub size_label: String,
    pub usage: String,
    pub tier: String, // "base" | "zh_plus" | "optional"
    pub runtime: String, // "ollama" | "speech_cpp" | "onnx" | "diffusers"
    pub ollama_names: Vec<String>,
    pub local_dir_names: Vec<String>,
    pub download_url: String,
    pub download_filename: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInstallProgress {
    pub state: String, // "idle" | "downloading" | "installed" | "error"
    pub progress_pct: u8,
    pub message: String,
    pub error: Option<String>,
}

#[derive(Default)]
pub struct ModelHubState {
    pub installs: Mutex<HashMap<String, ModelInstallProgress>>,
}

pub fn user_home_dir() -> PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

pub fn dharmagate_models_root() -> PathBuf {
    user_home_dir().join(".dharmagate").join("models")
}

pub fn workspacex_models_root() -> PathBuf {
    user_home_dir().join(".workspacex").join("models")
}

/// Canonical 8-model offline catalog aligned with WorkspaceX local AI architecture.
/// Models are NEVER bundled in the .app / .exe installer; users install required models after launch.
pub fn canonical_model_catalog() -> Vec<LocalModelSpec> {
    vec![
        LocalModelSpec {
            id: "qwen3.5-4b-q4".into(),
            capability: "中文对话、纪要与设计问题".into(),
            name: "Qwen3.5 4B Q4".into(),
            size_label: "3.39 GB".into(),
            usage: "基础包，沿用 Ollama 实测构建。兼容的视觉构建也可用于读图".into(),
            tier: "base".into(),
            runtime: "ollama".into(),
            ollama_names: vec!["qwen3.5:4b".into(), "qwen3.5:4b-mlx".into()],
            local_dir_names: vec!["qwen3.5-4b-q4".into()],
            download_url: "ollama://qwen3.5:4b".into(),
            download_filename: String::new(),
        },
        LocalModelSpec {
            id: "qwen3-embedding-0.6b-q8".into(),
            capability: "中英语义检索及引文定位".into(),
            name: "Qwen3-Embedding 0.6B Q8".into(),
            size_label: "639.15 MB".into(),
            usage: "基础包，语义与关键词联合召回".into(),
            tier: "base".into(),
            runtime: "ollama".into(),
            ollama_names: vec!["qwen3-embedding:0.6b".into(), "qwen3-embedding:0.6b-q8_0".into()],
            local_dir_names: vec!["qwen3-embedding-0.6b-q8".into()],
            download_url: "ollama://qwen3-embedding:0.6b".into(),
            download_filename: String::new(),
        },
        LocalModelSpec {
            id: "qwen3-asr-0.6b-int8".into(),
            capability: "录后复转".into(),
            name: "Qwen3-ASR 0.6B INT8".into(),
            size_label: "878.70 MB".into(),
            usage: "中文增强，sherpa-onnx 压缩包。复转结果与原音可对照".into(),
            tier: "zh_plus".into(),
            runtime: "onnx".into(),
            ollama_names: vec![],
            local_dir_names: vec!["qwen3-asr-0.6b-int8".into(), "qwen3-asr".into()],
            download_url: "https://huggingface.co/Qwen/Qwen3-ASR-0.6B/resolve/main/config.json".into(),
            download_filename: "config.json".into(),
        },
        LocalModelSpec {
            id: "pp-ocrv5-mobile".into(),
            capability: "扫描件与便利贴入库".into(),
            name: "PP-OCRv5 mobile".into(),
            size_label: "21.75 MB".into(),
            usage: "中文增强，包含检测、识别及配置。保留页码和文字位置".into(),
            tier: "zh_plus".into(),
            runtime: "onnx".into(),
            ollama_names: vec![],
            local_dir_names: vec!["pp-ocrv5-mobile".into(), "pp-ocrv5".into()],
            download_url: "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec/resolve/main/config.json".into(),
            download_filename: "config.json".into(),
        },
        LocalModelSpec {
            id: "u2netp".into(),
            capability: "一键去背景".into(),
            name: "U²-NetP".into(),
            size_label: "4.57 MB".into(),
            usage: "ONNX Runtime，保留原图和可撤销掩膜".into(),
            tier: "optional".into(),
            runtime: "onnx".into(),
            ollama_names: vec![],
            local_dir_names: vec!["u2netp".into()],
            download_url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx".into(),
            download_filename: "u2netp.onnx".into(),
        },
        LocalModelSpec {
            id: "flux2-klein-4b-q4".into(),
            capability: "手绘分镜及参考图修改".into(),
            name: "FLUX.2 Klein 4B Q4".into(),
            size_label: "5.21 GB".into(),
            usage: "按设备选装，包含扩散模型、文本编码器和解码器".into(),
            tier: "optional".into(),
            runtime: "diffusers".into(),
            ollama_names: vec![],
            local_dir_names: vec!["flux2-klein-4b".into(), "flux2-klein-4b-q4".into()],
            download_url: "https://huggingface.co/black-forest-labs/FLUX.2-klein-4B/resolve/main/model_index.json".into(),
            download_filename: "model_index.json".into(),
        },
        LocalModelSpec {
            id: "qwen3-tts-0.6b-customvoice".into(),
            capability: "中文朗读与原型配音".into(),
            name: "Qwen3-TTS 0.6B CustomVoice".into(),
            size_label: "2.49 GB".into(),
            usage: "按需下载，包含主模型和语音 tokenizer（佛经离线朗读专属模型）".into(),
            tier: "base".into(),
            runtime: "speech_cpp".into(),
            ollama_names: vec![],
            local_dir_names: vec!["qwen3-tts-0.6b-customvoice".into(), "qwen3-tts-q5-k".into()],
            download_url: "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice/resolve/main/config.json".into(),
            download_filename: "config.json".into(),
        },
        LocalModelSpec {
            id: "depth-anything-v2-small".into(),
            capability: "单图空间分层草图".into(),
            name: "Depth Anything V2 Small".into(),
            size_label: "99.17 MB".into(),
            usage: "按需下载，推断相对深度，分层结果由用户调整".into(),
            tier: "optional".into(),
            runtime: "onnx".into(),
            ollama_names: vec![],
            local_dir_names: vec!["depth-anything-v2-small".into()],
            download_url: "https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/resolve/main/model.safetensors".into(),
            download_filename: "model.safetensors".into(),
        },
    ]
}

fn dir_has_files(p: &Path) -> bool {
    p.is_dir()
        && std::fs::read_dir(p)
            .ok()
            .and_then(|mut it| it.next())
            .is_some()
}

/// Finds installed local directory for a model (checks ~/.dharmagate/models then shared ~/.workspacex/models).
pub fn find_local_model_dir(spec: &LocalModelSpec) -> Option<(PathBuf, &'static str)> {
    let dg_root = dharmagate_models_root();
    for name in &spec.local_dir_names {
        let p = dg_root.join(name);
        if dir_has_files(&p) {
            return Some((p, "dharmagate"));
        }
    }
    let wx_root = workspacex_models_root();
    for name in &spec.local_dir_names {
        let p = wx_root.join(name);
        if dir_has_files(&p) {
            return Some((p, "workspacex_shared"));
        }
    }
    None
}

async fn fetch_ollama_installed_names(ollama_base: &str) -> Vec<String> {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(2))
        .build()
    {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };
    let url = format!("{}/api/tags", ollama_base.trim_end_matches('/'));
    let resp = match client.get(url).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => return Vec::new(),
    };
    let val: serde_json::Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    val.get("models")
        .and_then(|m| m.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.get("name").and_then(|n| n.as_str()).map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default()
}

pub async fn list_models_with_status(
    ollama_base: &str,
    hub: &Arc<ModelHubState>,
) -> serde_json::Value {
    let ollama_names = fetch_ollama_installed_names(ollama_base).await;
    let installs = hub.installs.lock().ok().map(|g| g.clone()).unwrap_or_default();
    let catalog = canonical_model_catalog();
    let mut ready_count = 0usize;
    let mut items = Vec::with_capacity(catalog.len());

    for spec in &catalog {
        let mut installed = false;
        let mut source = "not_installed";
        let mut local_path = String::new();

        if spec.runtime == "ollama" {
            for want in &spec.ollama_names {
                if let Some(found) = ollama_names.iter().find(|m| m.starts_with(want)) {
                    installed = true;
                    source = "ollama";
                    local_path = format!("ollama://{}", found);
                    break;
                }
            }
        }
        if !installed {
            if let Some((path, src)) = find_local_model_dir(spec) {
                installed = true;
                source = src;
                local_path = path.display().to_string();
            }
        }
        if installed {
            ready_count += 1;
        }

        let prog = installs.get(&spec.id).cloned().unwrap_or(ModelInstallProgress {
            state: if installed { "installed".into() } else { "idle".into() },
            progress_pct: if installed { 100 } else { 0 },
            message: if installed {
                if source == "workspacex_shared" {
                    "已就绪（复用本机 WorkspaceX 共享模型，零重复下载）".into()
                } else if source == "ollama" {
                    format!("已就绪（Ollama {}）", local_path.trim_start_matches("ollama://"))
                } else {
                    "已安装于本机模型目录".into()
                }
            } else {
                "未安装（按需点击一键下载）".into()
            },
            error: None,
        });

        items.push(serde_json::json!({
            "id": spec.id,
            "capability": spec.capability,
            "name": spec.name,
            "size_label": spec.size_label,
            "usage": spec.usage,
            "tier": spec.tier,
            "runtime": spec.runtime,
            "installed": installed,
            "source": source,
            "local_path": local_path,
            "progress": prog,
        }));
    }

    serde_json::json!({
        "models_dir": dharmagate_models_root().display().to_string(),
        "ready_count": ready_count,
        "total_count": catalog.len(),
        "items": items,
    })
}

pub async fn start_model_install(
    model_id: String,
    ollama_base: String,
    hub: Arc<ModelHubState>,
) -> Result<ModelInstallProgress, String> {
    let spec = canonical_model_catalog()
        .into_iter()
        .find(|m| m.id == model_id)
        .ok_or_else(|| format!("未知模型 ID：{}", model_id))?;

    let initial = ModelInstallProgress {
        state: "downloading".into(),
        progress_pct: 1,
        message: format!("开始下载安装 {}（{}）…", spec.name, spec.size_label),
        error: None,
    };
    if let Ok(mut guard) = hub.installs.lock() {
        guard.insert(spec.id.clone(), initial.clone());
    }

    let hub_bg = hub.clone();
    tokio::spawn(async move {
        let res = if spec.runtime == "ollama" {
            pull_ollama_model(&spec, &ollama_base, &hub_bg).await
        } else {
            download_file_model(&spec, &hub_bg).await
        };
        if let Ok(mut guard) = hub_bg.installs.lock() {
            match res {
                Ok(msg) => {
                    guard.insert(
                        spec.id.clone(),
                        ModelInstallProgress {
                            state: "installed".into(),
                            progress_pct: 100,
                            message: msg,
                            error: None,
                        },
                    );
                }
                Err(err) => {
                    guard.insert(
                        spec.id.clone(),
                        ModelInstallProgress {
                            state: "error".into(),
                            progress_pct: 0,
                            message: format!("安装失败：{}", err),
                            error: Some(err),
                        },
                    );
                }
            }
        }
    });

    Ok(initial)
}

async fn pull_ollama_model(
    spec: &LocalModelSpec,
    ollama_base: &str,
    hub: &Arc<ModelHubState>,
) -> Result<String, String> {
    let model_name = spec
        .ollama_names
        .first()
        .cloned()
        .ok_or_else(|| "缺少 Ollama 模型名".to_string())?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3600))
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("{}/api/pull", ollama_base.trim_end_matches('/'));
    let resp = client
        .post(&url)
        .json(&serde_json::json!({"name": model_name, "stream": true}))
        .send()
        .await
        .map_err(|e| format!("无法连接本机 Ollama（{}）：{}", ollama_base, e))?;
    if !resp.status().is_success() {
        return Err(format!("Ollama 返回状态码 {}", resp.status()));
    }
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| e.to_string())?;
        for line in String::from_utf8_lossy(&bytes).lines() {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                let status = v.get("status").and_then(|s| s.as_str()).unwrap_or("拉取中");
                let total = v.get("total").and_then(|n| n.as_u64()).unwrap_or(0);
                let completed = v.get("completed").and_then(|n| n.as_u64()).unwrap_or(0);
                let pct = if total > 0 {
                    ((completed.saturating_mul(100)) / total).min(99) as u8
                } else {
                    15
                };
                if let Ok(mut guard) = hub.installs.lock() {
                    guard.insert(
                        spec.id.clone(),
                        ModelInstallProgress {
                            state: "downloading".into(),
                            progress_pct: pct,
                            message: format!("Ollama {}: {} ({}%)", model_name, status, pct),
                            error: None,
                        },
                    );
                }
            }
        }
    }
    Ok(format!("已通过 Ollama 安装完成：{}", model_name))
}

async fn download_file_model(
    spec: &LocalModelSpec,
    hub: &Arc<ModelHubState>,
) -> Result<String, String> {
    let dest_dir = dharmagate_models_root().join(&spec.id);
    tokio::fs::create_dir_all(&dest_dir)
        .await
        .map_err(|e| format!("创建模型目录失败：{}", e))?;
    let dest_file = dest_dir.join(if spec.download_filename.is_empty() {
        "model.bin"
    } else {
        &spec.download_filename
    });
    let client = reqwest::Client::builder()
        .user_agent("DharmaGate-ModelHub/0.2.0")
        .timeout(Duration::from_secs(1800))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&spec.download_url)
        .send()
        .await
        .map_err(|e| format!("下载失败：{}", e))?;
    if !resp.status().is_success() {
        return Err(format!("下载源返回状态码 {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(0);
    let mut file = tokio::fs::File::create(&dest_file)
        .await
        .map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();
    let mut done: u64 = 0;
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| e.to_string())?;
        file.write_all(&bytes).await.map_err(|e| e.to_string())?;
        done += bytes.len() as u64;
        let pct = if total > 0 {
            ((done.saturating_mul(100)) / total).min(99) as u8
        } else {
            50
        };
        if let Ok(mut guard) = hub.installs.lock() {
            guard.insert(
                spec.id.clone(),
                ModelInstallProgress {
                    state: "downloading".into(),
                    progress_pct: pct,
                    message: format!("正在下载 {} ({}%)…", spec.name, pct),
                    error: None,
                },
            );
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    Ok(format!("已安装 {} 至 {}", spec.name, dest_dir.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_contains_all_eight_required_models() {
        let list = canonical_model_catalog();
        assert_eq!(list.len(), 8);
        assert!(list.iter().any(|m| m.id == "qwen3.5-4b-q4"));
        assert!(list.iter().any(|m| m.id == "qwen3-embedding-0.6b-q8"));
        assert!(list.iter().any(|m| m.id == "qwen3-tts-0.6b-customvoice"));
        assert!(list.iter().any(|m| m.id == "qwen3-asr-0.6b-int8"));
        assert!(list.iter().any(|m| m.id == "pp-ocrv5-mobile"));
        assert!(list.iter().any(|m| m.id == "u2netp"));
        assert!(list.iter().any(|m| m.id == "flux2-klein-4b-q4"));
        assert!(list.iter().any(|m| m.id == "depth-anything-v2-small"));
    }
}
