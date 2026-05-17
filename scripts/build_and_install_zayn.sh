#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WEB_DIR="$REPO_ROOT/apps/web"
APP_BUNDLE="$WEB_DIR/src-tauri/target/release/bundle/macos/Zayn.app"
INSTALL_DIR="/Applications/Zayn.app"
BUNDLED_PYTHON="$WEB_DIR/src-tauri/resources/python/bin/python3"

echo "Building Zayn frontend..."
cd "$WEB_DIR"
npm run build

if [ -x "$BUNDLED_PYTHON" ]; then
  echo "Updating bundled Python dependencies..."
  "$BUNDLED_PYTHON" -m pip install -r "$REPO_ROOT/requirements.txt"
else
  echo "WARNING: Bundled Python not found at $BUNDLED_PYTHON" >&2
  echo "The app may rely on an existing backend/runtime Python." >&2
fi

echo "Building Zayn.app with Tauri..."
npm run tauri:build -- --bundles app

if [ ! -d "$APP_BUNDLE" ]; then
  echo "ERROR: Expected app bundle was not produced: $APP_BUNDLE" >&2
  exit 1
fi

echo "Quitting any running Zayn instance..."
osascript -e 'tell application "Zayn" to quit' >/dev/null 2>&1 || true
sleep 1

echo "Installing updated app to /Applications..."
rm -rf "$INSTALL_DIR"
cp -R "$APP_BUNDLE" /Applications/

echo "Zayn.app installed successfully."
echo "Installed: $INSTALL_DIR"
echo "Finished: $(date '+%Y-%m-%d %H:%M:%S %Z')"
