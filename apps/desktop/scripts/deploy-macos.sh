#!/bin/bash
set -euo pipefail

desktop_dir="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.cargo/bin:$PATH"

echo "[1/4] Building desktop runtime, Rust search binary, and running tests..."
(cd "$desktop_dir" && npm run prepare:desktop && npm test)
cargo test --locked --manifest-path "$desktop_dir/native/Cargo.toml"

echo "[2/4] Packaging DharmaGate.app and DMG..."
(cd "$desktop_dir" && CSC_IDENTITY_AUTO_DISCOVERY=false npm run package)

arch="$(uname -m)"
if [[ "$arch" == "arm64" ]]; then
  built_app="$desktop_dir/dist/mac-arm64/DharmaGate.app"
else
  built_app="$desktop_dir/dist/mac/DharmaGate.app"
fi

if [[ ! -d "$built_app" ]]; then
  echo "Built app not found at $built_app" >&2
  exit 1
fi

echo "[3/4] Installing /Applications/DharmaGate.app..."
osascript -e 'tell application "DharmaGate" to quit' >/dev/null 2>&1 || true
pkill -f "/Applications/DharmaGate.app/Contents/MacOS/DharmaGate" >/dev/null 2>&1 || true
sleep 0.5

rm -rf /Applications/DharmaGate.app
cp -R "$built_app" /Applications/DharmaGate.app
codesign --force --deep --sign - /Applications/DharmaGate.app >/dev/null 2>&1 || true

echo "[4/4] Launching /Applications/DharmaGate.app..."
unset ELECTRON_RUN_AS_NODE
open -g /Applications/DharmaGate.app
echo "Installed and launched /Applications/DharmaGate.app"
