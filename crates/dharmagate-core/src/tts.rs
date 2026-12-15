use crate::model_hub::{dharmagate_models_root, workspacex_models_root};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::Mutex;

#[derive(Default)]
pub struct TtsState {
    pub active_child: Mutex<Option<Child>>,
}

#[derive(Debug, Deserialize)]
pub struct TtsSpeakRequest {
    pub text: String,
    #[serde(default = "default_voice")]
    pub voice: String,
    #[serde(default = "default_rate")]
    pub rate: f32,
}

fn default_voice() -> String {
    "uncle_fu".into()
}

fn default_rate() -> f32 {
    0.9
}

#[derive(Debug, Clone, Serialize)]
pub struct TtsVoiceInfo {
    pub id: String,
    pub name: String,
    pub locale: String,
    pub engine: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TtsSynthResult {
    pub audio_url: String,
    pub voice: String,
    pub engine: String,
    pub cached: bool,
}

/// Official Chinese & multilingual voices built into Qwen3-TTS-12Hz-0.6B-CustomVoice.
pub fn list_offline_voices() -> Vec<TtsVoiceInfo> {
    vec![
        TtsVoiceInfo {
            id: "uncle_fu".into(),
            name: "沉稳男声 · Uncle Fu（推荐诵经）".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "serena".into(),
            name: "温润女声 · Serena（推荐诵经）".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "vivian".into(),
            name: "清亮女声 · Vivian".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "dylan".into(),
            name: "清朗男声 · Dylan".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
        TtsVoiceInfo {
            id: "eric".into(),
            name: "温厚男声 · Eric".into(),
            locale: "zh_CN".into(),
            engine: "Qwen3-TTS 0.6B CustomVoice".into(),
        },
    ]
}

/// Locates the locally installed Qwen3-TTS 0.6B CustomVoice runtime (`speech` binary + `model.gguf`).
/// Checks ~/.dharmagate/models/ first, then reuses shared ~/.workspacex/models/ so users never download twice.
pub fn locate_qwen3_tts_runtime() -> Option<(PathBuf, PathBuf)> {
    let exe_name = if cfg!(target_os = "windows") {
        "speech.exe"
    } else {
        "speech"
    };
    let candidates = [
        dharmagate_models_root().join("qwen3-tts-0.6b-customvoice"),
        dharmagate_models_root().join("qwen3-tts-q5-k"),
        workspacex_models_root().join("qwen3-tts-0.6b-customvoice"),
        workspacex_models_root().join("qwen3-tts-q5-k"),
    ];
    for dir in candidates {
        let bin = dir.join(exe_name);
        let model = dir.join("model.gguf");
        if bin.is_file() && model.is_file() {
            return Some((bin, model));
        }
    }
    None
}

pub fn stop_speaking(state: &TtsState) {
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

pub fn is_speaking(state: &TtsState) -> bool {
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(child) = guard.as_mut() {
            match child.try_wait() {
                Ok(Some(_)) => {
                    *guard = None;
                    return false;
                }
                Ok(None) => return true,
                Err(_) => return false,
            }
        }
    }
    false
}

/// Synthesizes sutra text strictly using local Qwen3-TTS 0.6B CustomVoice into a cached 24kHz WAV file.
pub async fn synthesize_qwen3_tts(
    cache_dir: &Path,
    req: &TtsSpeakRequest,
) -> Result<TtsSynthResult, String> {
    let text = req.text.trim();
    if text.is_empty() {
        return Err("朗读文本为空".into());
    }
    if text.chars().count() > 2000 {
        return Err("单段朗读文本过长，请分段或划选后朗读".into());
    }

    let (speech_bin, model_gguf) = locate_qwen3_tts_runtime().ok_or_else(|| {
        "MODEL_REQUIRED:qwen3-tts-0.6b-customvoice:朗读佛经需要本机模型 Qwen3-TTS 0.6B CustomVoice（2.49 GB），请先在「本地模型」中按需下载安装。".to_string()
    })?;

    let valid_voices = ["uncle_fu", "serena", "vivian", "dylan", "eric", "aiden", "ryan", "ono_anna", "sohee"];
    let voice = if valid_voices.contains(&req.voice.as_str()) {
        req.voice.clone()
    } else {
        "uncle_fu".into()
    };

    let mut hasher = DefaultHasher::new();
    "qwen3-tts-0.6b-customvoice".hash(&mut hasher);
    voice.hash(&mut hasher);
    text.hash(&mut hasher);
    let key = format!("qwen3_{:016x}.wav", hasher.finish());

    tokio::fs::create_dir_all(cache_dir)
        .await
        .map_err(|e| format!("创建语音缓存目录失败：{}", e))?;
    let wav_path = cache_dir.join(&key);

    if tokio::fs::metadata(&wav_path)
        .await
        .map(|m| m.len() > 100)
        .unwrap_or(false)
    {
        return Ok(TtsSynthResult {
            audio_url: format!("/api/tts/audio/{}", key),
            voice,
            engine: "Qwen3-TTS 0.6B CustomVoice (本机缓存秒播)".into(),
            cached: true,
        });
    }

    let tmp_path = cache_dir.join(format!("{}.tmp.wav", key));
    let bin_dir = speech_bin.parent().unwrap_or_else(|| Path::new("."));
    let mut cmd = tokio::process::Command::new(&speech_bin);
    cmd.current_dir(bin_dir)
        .arg("tts")
        .arg(&model_gguf)
        .args(["--voice", &voice, "--language", "zh", "-o"])
        .arg(&tmp_path)
        .arg(text);

    #[cfg(target_os = "macos")]
    {
        cmd.env("DYLD_LIBRARY_PATH", bin_dir);
    }

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("调用 Qwen3-TTS 推理失败：{}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let _ = tokio::fs::remove_file(&tmp_path).await;
        return Err(format!(
            "Qwen3-TTS 合成失败（exit {:?}）：{}",
            output.status.code(),
            stderr.chars().take(240).collect::<String>()
        ));
    }

    tokio::fs::rename(&tmp_path, &wav_path)
        .await
        .map_err(|e| format!("保存语音文件失败：{}", e))?;

    Ok(TtsSynthResult {
        audio_url: format!("/api/tts/audio/{}", key),
        voice,
        engine: "Qwen3-TTS 0.6B CustomVoice (本机离线推理)".into(),
        cached: false,
    })
}
