#!/bin/bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/../../.." && pwd)"
export PATH="$HOME/.cargo/bin:$PATH"

echo "[1/3] Running Rust workspace tests and building Tauri 2 release binary..."
cargo test --workspace --manifest-path "$repo_root/Cargo.toml"
cargo build --release -p dharmagate-desktop-tauri --manifest-path "$repo_root/Cargo.toml"

bin="$repo_root/target/release/dharmagate-desktop-tauri"
app_zen="/Applications/DharmaGate Zen.app"
app_main="/Applications/DharmaGate.app"

echo "[2/3] Assembling unified offline apps ($app_main & $app_zen)..."
osascript -e 'tell application "DharmaGate Zen" to quit' >/dev/null 2>&1 || true
osascript -e 'tell application "DharmaGate" to quit' >/dev/null 2>&1 || true
pkill -f "/Applications/DharmaGate Zen.app/Contents/MacOS/dharmagate-desktop-tauri" >/dev/null 2>&1 || true
pkill -f "/Applications/DharmaGate.app/Contents/MacOS/" >/dev/null 2>&1 || true
sleep 0.4

install_bundle() {
  local target_app="$1"
  local display_name="$2"
  local bundle_id="$3"
  rm -rf "$target_app"
  mkdir -p "$target_app/Contents/MacOS" "$target_app/Contents/Resources"
  cp "$bin" "$target_app/Contents/MacOS/dharmagate-desktop-tauri"
  chmod +x "$target_app/Contents/MacOS/dharmagate-desktop-tauri"
  cp "$repo_root/apps/desktop-tauri/src-tauri/icons/icon.icns" "$target_app/Contents/Resources/icon.icns"
  local app_ver
  app_ver="$(sed -n 's/^version = "\([^"]*\)"/\1/p' "$repo_root/Cargo.toml" | head -n1)"
  app_ver="${app_ver:-0.2.1}"
  cat > "$target_app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${display_name}</string>
  <key>CFBundleDisplayName</key><string>${display_name}</string>
  <key>CFBundleIdentifier</key><string>${bundle_id}</string>
  <key>CFBundleVersion</key><string>${app_ver}</string>
  <key>CFBundleShortVersionString</key><string>${app_ver}</string>
  <key>CFBundleExecutable</key><string>dharmagate-desktop-tauri</string>
  <key>CFBundleIconFile</key><string>icon.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSMicrophoneUsageDescription</key><string>用于 3D 道场同修语音共修与语音问答，仅在您主动开启麦克风时使用。</string>
</dict>
</plist>
PLIST
  codesign --force --deep --sign - "$target_app" >/dev/null 2>&1 || true
}

install_bundle "$app_zen" "DharmaGate Zen" "us.dharmagate.zen.tauri"
install_bundle "$app_main" "DharmaGate" "us.dharmagate.desktop.tauri"

echo "[3/3] Launching $app_main..."
open -g "$app_main"
du -sh "$app_main" "$app_zen"
echo "Installed unified offline client to $app_main and $app_zen"
