#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/.." || exit 1
REPO_ROOT=$(pwd)

echo "Building Zayn backend sidecar..."

# Ensure pyinstaller is available
if ! command -v pyinstaller &> /dev/null; then
    echo "Installing PyInstaller..."
    pip install pyinstaller
fi

# Determine the target triple
TARGET_TRIPLE=$(rustc -vV | grep host | awk '{print $2}')
if [ -z "$TARGET_TRIPLE" ]; then
    TARGET_TRIPLE="aarch64-apple-darwin" # fallback
fi

echo "Target triple: $TARGET_TRIPLE"

# Run PyInstaller
# Notes:
# - PyInstaller will bundle the Python interpreter and the required libraries.
# - The hidden imports ensure that all FastAPI routers and dependencies are included.
# - Some libraries like torch, transformers, and torchaudio are extremely large, 
#   so bundling them into a single executable might be very slow and result in a huge file.
#   This is a packaging spike to test feasibility.

pyinstaller --name "kalamreader-engine" \
            --onefile \
            --clean \
            --hidden-import "engine.api.sidecar_main" \
            --hidden-import "pymupdf" \
            --hidden-import "fitz" \
            --collect-all "pymupdf" \
            --collect-all "fitz" \
            --hidden-import "chatterbox" \
            --hidden-import "chatterbox.tts" \
            --hidden-import "chatterbox.mtl_tts" \
            --hidden-import "torch" \
            --hidden-import "torchaudio" \
            engine/api/sidecar_main.py

# Move to Tauri binaries folder
DEST_DIR="apps/web/src-tauri/binaries"
mkdir -p "$DEST_DIR"
cp "dist/kalamreader-engine" "$DEST_DIR/kalamreader-engine-$TARGET_TRIPLE"

echo "Success! Sidecar binary built at: $DEST_DIR/kalamreader-engine-$TARGET_TRIPLE"
