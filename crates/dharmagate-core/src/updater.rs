use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::io::AsyncWriteExt;

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
pub const RELEASES_API_URL: &str =
    "https://api.github.com/repos/boardx/dharmagate/releases/latest";
pub const RELEASES_PAGE_URL: &str = "https://github.com/boardx/dharmagate/releases";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateAsset {
    pub name: String,
    pub download_url: String,
    pub size: u64,
    pub kind: String, // "macos_tar", "macos_zip", "macos_dmg", "win_exe", "win_msi", "win_zip"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub platform: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: String,
    pub release_url: String,
    pub asset: Option<UpdateAsset>,
    pub checked_online: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProgress {
    pub state: String, // "idle" | "checking" | "available" | "up_to_date" | "downloading" | "installing" | "restarting" | "error"
    pub progress_pct: u8,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub current_version: String,
    pub target_version: String,
    pub message: String,
    pub error: Option<String>,
}

impl Default for UpdateProgress {
    fn default() -> Self {
        Self {
            state: "idle".into(),
            progress_pct: 0,
            downloaded_bytes: 0,
            total_bytes: 0,
            current_version: CURRENT_VERSION.into(),
            target_version: CURRENT_VERSION.into(),
            message: "当前版本运行正常".into(),
            error: None,
        }
    }
}

#[derive(Default)]
pub struct UpdaterState {
    pub progress: Mutex<UpdateProgress>,
    pub last_check: Mutex<Option<UpdateCheckResult>>,
}

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    body: String,
    #[serde(default)]
    published_at: String,
    #[serde(default)]
    html_url: String,
    #[serde(default)]
    assets: Vec<GithubAsset>,
}

#[derive(Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    size: u64,
}

pub fn current_platform_key() -> &'static str {
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        "darwin-aarch64"
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        "darwin-x86_64"
    }
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        "windows-x86_64"
    }
    #[cfg(all(target_os = "windows", target_arch = "aarch64"))]
    {
        "windows-aarch64"
    }
    #[cfg(not(any(
        all(target_os = "macos", target_arch = "aarch64"),
        all(target_os = "macos", target_arch = "x86_64"),
        all(target_os = "windows", target_arch = "x86_64"),
        all(target_os = "windows", target_arch = "aarch64")
    )))]
    {
        "other"
    }
}

pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let main = trimmed.split(['-', '+']).next()?;
    let mut parts = main.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

pub fn is_trusted_download_url(url: &str) -> bool {
    let allowed = [
        "https://github.com/boardx/dharmagate/",
        "https://objects.githubusercontent.com/",
        "https://release-assets.githubusercontent.com/",
        "https://dharmagate.us/",
    ];
    allowed.iter().any(|prefix| url.starts_with(prefix))
}

pub fn select_asset_for_platform(
    platform: &str,
    assets: &[(String, String, u64)],
) -> Option<UpdateAsset> {
    let is_mac = platform.starts_with("darwin");
    let is_win = platform.starts_with("windows");
    let is_arm = platform.contains("aarch64");

    let arch_matches = |lower: &str| -> bool {
        if is_arm {
            lower.contains("arm64") || lower.contains("aarch64") || lower.contains("universal")
        } else {
            lower.contains("x64")
                || lower.contains("x86_64")
                || lower.contains("amd64")
                || lower.contains("universal")
                || (!lower.contains("arm64") && !lower.contains("aarch64"))
        }
    };

    let mut ranked: Vec<(u8, UpdateAsset)> = Vec::new();
    for (name, url, size) in assets {
        if !is_trusted_download_url(url) {
            continue;
        }
        let lower = name.to_lowercase();
        if !arch_matches(&lower) {
            continue;
        }
        if is_mac {
            let mac_hint = lower.contains("darwin") || lower.contains("mac") || lower.contains("osx") || lower.ends_with(".dmg") || lower.ends_with(".app.tar.gz");
            if !mac_hint {
                continue;
            }
            if lower.ends_with(".app.tar.gz") || lower.ends_with(".tar.gz") {
                ranked.push((1, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "macos_tar".into() }));
            } else if lower.ends_with(".zip") {
                ranked.push((2, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "macos_zip".into() }));
            } else if lower.ends_with(".dmg") {
                ranked.push((3, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "macos_dmg".into() }));
            }
        } else if is_win {
            let win_hint = lower.contains("win") || lower.ends_with(".exe") || lower.ends_with(".msi");
            if !win_hint {
                continue;
            }
            if lower.ends_with(".exe") {
                ranked.push((1, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "win_exe".into() }));
            } else if lower.ends_with(".msi") {
                ranked.push((2, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "win_msi".into() }));
            } else if lower.ends_with(".zip") {
                ranked.push((3, UpdateAsset { name: name.clone(), download_url: url.clone(), size: *size, kind: "win_zip".into() }));
            }
        }
    }
    ranked.sort_by_key(|(prio, _)| *prio);
    ranked.into_iter().next().map(|(_, a)| a)
}

pub async fn check_for_updates(state: &Arc<UpdaterState>) -> UpdateCheckResult {
    if let Ok(mut p) = state.progress.lock() {
        p.state = "checking".into();
        p.message = "正在检查 GitHub 最新版本…".into();
        p.error = None;
    }

    let platform = current_platform_key().to_string();
    let client = match reqwest::Client::builder()
        .user_agent(format!("DharmaGate-Desktop/{}", CURRENT_VERSION))
        .timeout(Duration::from_secs(12))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return offline_check_result(
                &platform,
                format!("初始化更新客户端失败：{}", e),
                state,
            );
        }
    };

    let resp = match client.get(RELEASES_API_URL).send().await {
        Ok(r) => r,
        Err(_) => {
            return offline_check_result(
                &platform,
                "当前处于离线状态或暂无法连接 GitHub，本机离线客户端不受影响。".into(),
                state,
            );
        }
    };

    if resp.status() == reqwest::StatusCode::NOT_FOUND
        || resp.status() == reqwest::StatusCode::FORBIDDEN
    {
        let res = UpdateCheckResult {
            current_version: CURRENT_VERSION.into(),
            latest_version: CURRENT_VERSION.into(),
            platform,
            update_available: false,
            release_name: format!("DharmaGate v{}", CURRENT_VERSION),
            release_notes: "当前已是最新稳定版本（暂未发布更高版本的桌面安装包）。".into(),
            published_at: String::new(),
            release_url: RELEASES_PAGE_URL.into(),
            asset: None,
            checked_online: resp.status() == reqwest::StatusCode::NOT_FOUND,
            message: format!("当前已是最新版本 v{}", CURRENT_VERSION),
        };
        store_check_state(state, &res);
        return res;
    }

    if !resp.status().is_success() {
        return offline_check_result(
            &platform,
            format!("版本服务返回状态码 {}，稍后可重试。", resp.status().as_u16()),
            state,
        );
    }

    let release: GithubRelease = match resp.json().await {
        Ok(r) => r,
        Err(e) => {
            return offline_check_result(&platform, format!("解析版本清单失败：{}", e), state);
        }
    };

    let latest = release.tag_name.trim_start_matches(['v', 'V']).to_string();
    let available = is_newer_version(&latest, CURRENT_VERSION);
    let raw_assets: Vec<(String, String, u64)> = release
        .assets
        .iter()
        .map(|a| (a.name.clone(), a.browser_download_url.clone(), a.size))
        .collect();
    let asset = select_asset_for_platform(&platform, &raw_assets);

    let message = if available {
        if asset.is_some() {
            format!("发现新版本 v{}，支持当前平台一键下载并自动升级。", latest)
        } else {
            format!("发现新版本 v{}，当前平台安装包正在构建中，可前往发布页查看。", latest)
        }
    } else {
        format!("当前已是最新版本 v{}", CURRENT_VERSION)
    };

    let res = UpdateCheckResult {
        current_version: CURRENT_VERSION.into(),
        latest_version: latest,
        platform,
        update_available: available,
        release_name: if release.name.is_empty() {
            release.tag_name
        } else {
            release.name
        },
        release_notes: release.body,
        published_at: release.published_at,
        release_url: if release.html_url.is_empty() {
            RELEASES_PAGE_URL.into()
        } else {
            release.html_url
        },
        asset,
        checked_online: true,
        message,
    };
    store_check_state(state, &res);
    res
}

fn offline_check_result(
    platform: &str,
    message: String,
    state: &Arc<UpdaterState>,
) -> UpdateCheckResult {
    let res = UpdateCheckResult {
        current_version: CURRENT_VERSION.into(),
        latest_version: CURRENT_VERSION.into(),
        platform: platform.into(),
        update_available: false,
        release_name: format!("DharmaGate v{}", CURRENT_VERSION),
        release_notes: String::new(),
        published_at: String::new(),
        release_url: RELEASES_PAGE_URL.into(),
        asset: None,
        checked_online: false,
        message: message.clone(),
    };
    if let Ok(mut p) = state.progress.lock() {
        p.state = "idle".into();
        p.message = message;
        p.error = None;
    }
    if let Ok(mut c) = state.last_check.lock() {
        *c = Some(res.clone());
    }
    res
}

fn store_check_state(state: &Arc<UpdaterState>, res: &UpdateCheckResult) {
    if let Ok(mut p) = state.progress.lock() {
        p.state = if res.update_available {
            "available".into()
        } else {
            "up_to_date".into()
        };
        p.target_version = res.latest_version.clone();
        p.message = res.message.clone();
        p.error = None;
    }
    if let Ok(mut c) = state.last_check.lock() {
        *c = Some(res.clone());
    }
}

pub fn get_update_progress(state: &Arc<UpdaterState>) -> UpdateProgress {
    state
        .progress
        .lock()
        .map(|p| p.clone())
        .unwrap_or_default()
}

pub async fn start_one_click_install(
    state: Arc<UpdaterState>,
    updates_dir: PathBuf,
) -> Result<UpdateProgress, String> {
    let check = {
        let cached = state.last_check.lock().ok().and_then(|g| g.clone());
        match cached {
            Some(c) if c.update_available && c.asset.is_some() => c,
            _ => check_for_updates(&state).await,
        }
    };

    if !check.update_available {
        return Err(format!("当前已是最新版本 v{}，无需升级。", CURRENT_VERSION));
    }
    let asset = check
        .asset
        .ok_or_else(|| "未找到匹配当前系统的安装包，请点击「打开 GitHub Releases」手动下载。".to_string())?;

    if !is_trusted_download_url(&asset.download_url) {
        return Err("更新下载地址不在受信任白名单内，已阻止下载。".into());
    }

    {
        let mut p = state.progress.lock().map_err(|e| e.to_string())?;
        if p.state == "downloading" || p.state == "installing" {
            return Ok(p.clone());
        }
        p.state = "downloading".into();
        p.progress_pct = 0;
        p.downloaded_bytes = 0;
        p.total_bytes = asset.size;
        p.target_version = check.latest_version.clone();
        p.message = format!("正在下载 {}…", asset.name);
        p.error = None;
    }

    let state_bg = state.clone();
    tokio::spawn(async move {
        if let Err(err) = download_and_apply(&state_bg, &updates_dir, &asset, &check.latest_version).await {
            if let Ok(mut p) = state_bg.progress.lock() {
                p.state = "error".into();
                p.message = format!("升级失败：{}", err);
                p.error = Some(err);
            }
        }
    });

    Ok(get_update_progress(&state))
}

async fn download_and_apply(
    state: &Arc<UpdaterState>,
    updates_dir: &Path,
    asset: &UpdateAsset,
    target_version: &str,
) -> Result<(), String> {
    tokio::fs::create_dir_all(updates_dir)
        .await
        .map_err(|e| format!("创建更新目录失败：{}", e))?;

    let safe_name: String = asset
        .name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    let dest_path = updates_dir.join(if safe_name.is_empty() {
        "dharmagate-update.pkg".into()
    } else {
        safe_name
    });

    let client = reqwest::Client::builder()
        .user_agent(format!("DharmaGate-Desktop/{}", CURRENT_VERSION))
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&asset.download_url)
        .send()
        .await
        .map_err(|e| format!("下载请求失败：{}", e))?;
    if !resp.status().is_success() {
        return Err(format!("下载服务器返回 {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(asset.size);
    let mut file = tokio::fs::File::create(&dest_path)
        .await
        .map_err(|e| format!("写入安装包失败：{}", e))?;
    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("下载中断：{}", e))?;
        file.write_all(&bytes)
            .await
            .map_err(|e| format!("磁盘写入失败：{}", e))?;
        downloaded += bytes.len() as u64;
        if let Ok(mut p) = state.progress.lock() {
            p.downloaded_bytes = downloaded;
            p.total_bytes = total;
            p.progress_pct = if total > 0 {
                ((downloaded.saturating_mul(100)) / total).min(100) as u8
            } else {
                50
            };
            p.message = format!(
                "正在下载 v{}（{}%）…",
                target_version, p.progress_pct
            );
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    if let Ok(mut p) = state.progress.lock() {
        p.state = "installing".into();
        p.progress_pct = 100;
        p.message = format!("下载完成，正在安装 v{} 并准备重启…", target_version);
    }

    apply_platform_installer(&dest_path, &asset.kind, updates_dir)?;

    if let Ok(mut p) = state.progress.lock() {
        p.state = "restarting".into();
        p.message = format!("v{} 已安装就绪，正在自动重启客户端…", target_version);
    }

    // Give HTTP client 1.2s to read the "restarting" status before exiting for replacement.
    tokio::time::sleep(Duration::from_millis(1200)).await;
    std::process::exit(0);
}

#[cfg(target_os = "macos")]
fn apply_platform_installer(
    package_path: &Path,
    kind: &str,
    updates_dir: &Path,
) -> Result<(), String> {
    let pid = std::process::id();
    let script_path = updates_dir.join("apply-update.sh");
    let pkg_str = package_path.to_string_lossy();
    let stage_dir = updates_dir.join("stage");
    let stage_str = stage_dir.to_string_lossy();

    let extract_cmd = match kind {
        "macos_tar" => format!(
            "rm -rf '{stage}' && mkdir -p '{stage}' && tar -xzf '{pkg}' -C '{stage}'",
            stage = stage_str,
            pkg = pkg_str
        ),
        "macos_zip" => format!(
            "rm -rf '{stage}' && mkdir -p '{stage}' && ditto -xk '{pkg}' '{stage}'",
            stage = stage_str,
            pkg = pkg_str
        ),
        "macos_dmg" => format!(
            "rm -rf '{stage}' && mkdir -p '{stage}' && mnt=$(mktemp -d) && hdiutil attach '{pkg}' -nobrowse -quiet -mountpoint \"$mnt\" && cp -R \"$mnt\"/*.app '{stage}/' && hdiutil detach \"$mnt\" -quiet || true",
            stage = stage_str,
            pkg = pkg_str
        ),
        _ => return Err(format!("不支持的 macOS 安装包格式：{}", kind)),
    };

    let script = format!(
        "#!/bin/bash\nset -e\nwhile kill -0 {pid} 2>/dev/null; do sleep 0.3; done\n{extract}\nnew_app=$(find '{stage}' -maxdepth 2 -name '*.app' | head -n 1)\nif [ -n \"$new_app\" ]; then\n  rm -rf '/Applications/DharmaGate.app' && cp -R \"$new_app\" '/Applications/DharmaGate.app'\n  if [ -d '/Applications/DharmaGate Zen.app' ]; then\n    rm -rf '/Applications/DharmaGate Zen.app' && cp -R \"$new_app\" '/Applications/DharmaGate Zen.app'\n  fi\n  open '/Applications/DharmaGate.app'\nfi\n",
        pid = pid,
        extract = extract_cmd,
        stage = stage_str
    );

    std::fs::write(&script_path, script).map_err(|e| format!("写入升级脚本失败：{}", e))?;
    std::process::Command::new("/bin/bash")
        .arg(&script_path)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("启动 macOS 升级程序失败：{}", e))?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn apply_platform_installer(
    package_path: &Path,
    kind: &str,
    updates_dir: &Path,
) -> Result<(), String> {
    let pid = std::process::id();
    let pkg_str = package_path.to_string_lossy();
    let script_path = updates_dir.join("apply-update.ps1");
    let exe_path = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let install_cmd = match kind {
        "win_exe" => format!(
            "Start-Process -FilePath '{pkg}' -ArgumentList '/S' -Wait",
            pkg = pkg_str
        ),
        "win_msi" => format!(
            "Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i','{pkg}','/passive','/norestart' -Wait",
            pkg = pkg_str
        ),
        "win_zip" => {
            let install_dir = std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|d| d.to_string_lossy().to_string()))
                .unwrap_or_else(|| updates_dir.to_string_lossy().to_string());
            format!(
                "Expand-Archive -Path '{pkg}' -DestinationPath '{dir}' -Force",
                pkg = pkg_str,
                dir = install_dir
            )
        }
        _ => return Err(format!("不支持的 Windows 安装包格式：{}", kind)),
    };

    let script = format!(
        "Wait-Process -Id {pid} -ErrorAction SilentlyContinue\nStart-Sleep -Milliseconds 400\n{install}\nif (Test-Path '{exe}') {{ Start-Process -FilePath '{exe}' }}\n",
        pid = pid,
        install = install_cmd,
        exe = exe_path
    );
    std::fs::write(&script_path, script).map_err(|e| format!("写入 Windows 升级脚本失败：{}", e))?;
    std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-File",
            &script_path.to_string_lossy(),
        ])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("启动 Windows 升级程序失败：{}", e))?;
    Ok(())
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn apply_platform_installer(
    _package_path: &Path,
    _kind: &str,
    _updates_dir: &Path,
) -> Result<(), String> {
    Err("当前系统暂不支持自动替换安装，请前往 GitHub Releases 手动下载安装。".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer_version("v0.2.1", "0.2.0"));
        assert!(is_newer_version("0.3.0", "0.2.9"));
        assert!(!is_newer_version("0.2.0", "0.2.0"));
        assert!(!is_newer_version("0.1.9", "0.2.0"));
    }

    #[test]
    fn selects_best_asset_for_mac_and_windows() {
        let assets = vec![
            (
                "DharmaGate-v0.2.1-darwin-aarch64.dmg".into(),
                "https://github.com/boardx/dharmagate/releases/download/v0.2.1/DharmaGate-v0.2.1-darwin-aarch64.dmg".into(),
                25_000_000,
            ),
            (
                "DharmaGate-v0.2.1-darwin-aarch64.app.tar.gz".into(),
                "https://github.com/boardx/dharmagate/releases/download/v0.2.1/DharmaGate-v0.2.1-darwin-aarch64.app.tar.gz".into(),
                22_000_000,
            ),
            (
                "DharmaGate-v0.2.1-windows-x86_64-setup.exe".into(),
                "https://github.com/boardx/dharmagate/releases/download/v0.2.1/DharmaGate-v0.2.1-windows-x86_64-setup.exe".into(),
                24_000_000,
            ),
        ];
        let mac = select_asset_for_platform("darwin-aarch64", &assets).unwrap();
        assert_eq!(mac.kind, "macos_tar");
        let win = select_asset_for_platform("windows-x86_64", &assets).unwrap();
        assert_eq!(win.kind, "win_exe");
    }

    #[test]
    fn rejects_untrusted_download_urls() {
        assert!(is_trusted_download_url(
            "https://github.com/boardx/dharmagate/releases/download/v0.2.1/a.dmg"
        ));
        assert!(!is_trusted_download_url("https://evil.example.com/a.exe"));
        assert!(!is_trusted_download_url("http://github.com/boardx/dharmagate/a.exe"));
    }
}
