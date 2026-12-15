use serde::{Deserialize, Serialize};
use std::process::Child;
use std::sync::Mutex;

#[derive(Default)]
pub struct TtsState {
    pub active_child: Mutex<Option<Child>>,
}

#[derive(Debug, Deserialize)]
pub struct TtsSpeakRequest {
    pub text: String,
    #[serde(default)]
    pub voice: String,
    #[serde(default = "default_rate")]
    pub rate: f32, // 0.6 .. 1.6 (1.0 = normal ~175 wpm)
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

pub fn list_offline_voices() -> Vec<TtsVoiceInfo> {
    #[cfg(target_os = "macos")]
    {
        let mut voices = Vec::new();
        if let Ok(out) = std::process::Command::new("say").args(["-v", "?"]).output() {
            if out.status.success() {
                let stdout = String::from_utf8_lossy(&out.stdout);
                for line in stdout.lines() {
                    if line.contains("zh_CN") || line.contains("zh_TW") || line.contains("zh_HK") {
                        let parts: Vec<&str> = line.split_whitespace().collect();
                        if parts.len() >= 2 {
                            let id = parts[0].to_string();
                            let locale = parts
                                .iter()
                                .find(|p| p.starts_with("zh_"))
                                .copied()
                                .unwrap_or("zh_CN")
                                .to_string();
                            voices.push(TtsVoiceInfo {
                                name: format!("{} ({})", id, locale),
                                id,
                                locale,
                                engine: "macOS Offline Neural/System TTS".into(),
                            });
                        }
                    }
                }
            }
        }
        // Prioritize Tingting / Meijia / Sinji at top
        voices.sort_by_key(|v| match v.id.as_str() {
            "Tingting" => 0,
            "Meijia" => 1,
            "Sinji" => 2,
            _ => 10,
        });
        if voices.is_empty() {
            voices.push(TtsVoiceInfo {
                id: "Tingting".into(),
                name: "Tingting (zh_CN)".into(),
                locale: "zh_CN".into(),
                engine: "macOS Offline TTS".into(),
            });
        }
        voices
    }
    #[cfg(target_os = "windows")]
    {
        vec![TtsVoiceInfo {
            id: "default".into(),
            name: "Windows 离线中文语音 (SAPI5)".into(),
            locale: "zh-CN".into(),
            engine: "Windows Offline SAPI5".into(),
        }]
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        vec![TtsVoiceInfo {
            id: "browser".into(),
            name: "浏览器内置离线语音".into(),
            locale: "zh-CN".into(),
            engine: "Web Speech".into(),
        }]
    }
}

pub fn stop_speaking(state: &TtsState) {
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

pub fn speak_offline(state: &TtsState, req: &TtsSpeakRequest) -> Result<String, String> {
    let text = req.text.trim();
    if text.is_empty() {
        return Err("朗读文本为空".into());
    }
    if text.chars().count() > 20000 {
        return Err("单次朗读文本过长".into());
    }

    stop_speaking(state);

    let clamped_rate = req.rate.clamp(0.55, 1.6);

    #[cfg(target_os = "macos")]
    {
        let wpm = (170.0 * clamped_rate).round() as u32;
        let voice = if req.voice.trim().is_empty() {
            list_offline_voices()
                .first()
                .map(|v| v.id.clone())
                .unwrap_or_else(|| "Tingting".into())
        } else {
            req.voice
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '-' | '_' | '(' | ')'))
                .collect()
        };
        let mut cmd = std::process::Command::new("say");
        if !voice.is_empty() {
            cmd.args(["-v", &voice]);
        }
        cmd.args(["-r", &wpm.to_string(), text]);
        let child = cmd
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|e| format!("启动本机离线语音失败：{}", e))?;
        if let Ok(mut guard) = state.active_child.lock() {
            *guard = Some(child);
        }
        Ok(format!("macOS 离线语音 ({}, {} 字/分)", voice, wpm))
    }

    #[cfg(target_os = "windows")]
    {
        let sapi_rate = ((clamped_rate - 1.0) * 6.0).round().clamp(-5.0, 5.0) as i32;
        let escaped = text.replace('\'', "''");
        let ps = format!(
            "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate={}; $s.Speak('{}');",
            sapi_rate, escaped
        );
        let child = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|e| format!("启动 Windows 离线语音失败：{}", e))?;
        if let Ok(mut guard) = state.active_child.lock() {
            *guard = Some(child);
        }
        Ok("Windows 离线语音 (SAPI5)".into())
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = clamped_rate;
        Err("当前系统请使用浏览器内置语音朗读".into())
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
