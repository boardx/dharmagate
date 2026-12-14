#!/bin/bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/../../.." && pwd)"
export PATH="$HOME/.cargo/bin:$PATH"

echo "[1/3] Running Rust workspace tests and building Tauri 2 release binary..."
cargo test --workspace --manifest-path "$repo_root/Cargo.toml"
cargo build --release -p dharmagate-desktop-tauri --manifest-path "$repo_root/Cargo.toml"

bin="$repo_root/target/release/dharmagate-desktop-tauri"
app="/Applications/DharmaGate Zen.app"

echo "[2/3] Assembling $app..."
osascript -e 'tell application "DharmaGate Zen" to quit' >/dev/null 2>&1 || true
pkill -f "/Applications/DharmaGate Zen.app/Contents/MacOS/dharmagate-desktop-tauri" >/dev/null 2>&1 || true
sleep 0.4

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$bin" "$app/Contents/MacOS/dharmagate-desktop-tauri"
chmod +x "$app/Contents/MacOS/dharmagate-desktop-tauri"
cp "$repo_root/apps/desktop-tauri/src-tauri/icons/icon.icns" "$app/Contents/Resources/icon.icns"

cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>DharmaGate Zen</string>
  <key>CFBundleDisplayName</key><string>DharmaGate Zen</string>
  <key>CFBundleIdentifier</key><string>us.dharmagate.zen.tauri</string>
  <key>CFBundleVersion</key><string>0.2.0</string>
  <key>CFBundleShortVersionString</key><string>0.2.0</string>
  <key>CFBundleExecutable</key><string>dharmagate-desktop-tauri</string>
  <key>CFBundleIconFile</key><string>icon.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
</dict>
</plist>
PLIST

codesign --force --deep --sign - "$app" >/dev/null 2>&1 || true

echo "[3/3] Launching $app..."
open -g "$app"
du -sh "$app"
echo "Installed and launched $app"
