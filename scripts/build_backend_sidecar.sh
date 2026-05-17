#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/.." || exit 1
REPO_ROOT=$(pwd)

echo "Building Zayn Python Environment Bundle..."

# Determine the target architecture
TARGET_ARCH=$(uname -m)
if [ "$TARGET_ARCH" = "arm64" ] || [ "$TARGET_ARCH" = "aarch64" ]; then
    PYTHON_URL="https://github.com/indygreg/python-build-standalone/releases/download/20240224/cpython-3.11.8+20240224-aarch64-apple-darwin-install_only.tar.gz"
else
    PYTHON_URL="https://github.com/indygreg/python-build-standalone/releases/download/20240224/cpython-3.11.8+20240224-x86_64-apple-darwin-install_only.tar.gz"
fi

RESOURCES_DIR="apps/web/src-tauri/resources"
PYTHON_DIR="$RESOURCES_DIR/python"

mkdir -p "$RESOURCES_DIR"

if [ ! -d "$PYTHON_DIR" ]; then
    echo "Downloading portable Python from $PYTHON_URL..."
    curl -L "$PYTHON_URL" -o python.tar.gz
    
    echo "Extracting Python..."
    # The tarball extracts to a 'python' folder
    tar -xzf python.tar.gz -C "$RESOURCES_DIR"
    rm python.tar.gz
else
    echo "Python environment already exists at $PYTHON_DIR. Skipping download."
fi

# Ensure pip is up to date and install dependencies
echo "Installing dependencies into the bundled environment..."
"$PYTHON_DIR/bin/python3" -m pip install --upgrade pip
"$PYTHON_DIR/bin/python3" -m pip install -r requirements.txt

# Create the bash sidecar
DEST_DIR="apps/web/src-tauri/binaries"
mkdir -p "$DEST_DIR"

TARGET_TRIPLE=$(rustc -vV | grep host | awk '{print $2}')
if [ -z "$TARGET_TRIPLE" ]; then
    TARGET_TRIPLE="aarch64-apple-darwin" # fallback
fi

SIDECAR_BIN="$DEST_DIR/kalamreader-engine-$TARGET_TRIPLE"

echo "Creating launcher sidecar script..."
cat << 'EOF' > "$SIDECAR_BIN"
#!/usr/bin/env bash

# Tauri Sidecar Bash Launcher
# This script is called by the Tauri app in production.
# It resolves its own location, finds the bundled Python environment
# and the engine folder, and starts the FastAPI backend.

# Get the directory where this sidecar executable lives
DIR="$( cd "$( dirname "$0" )" && pwd )"

# In a macOS .app bundle, Tauri places sidecars in Contents/MacOS/
# and resources in Contents/Resources/.
# So we go up one level from MacOS, then into Resources.
APP_CONTENTS_DIR="$(dirname "$DIR")"
RESOURCES_DIR="$APP_CONTENTS_DIR/Resources"

if [ -z "${ZAYN_DATA_DIR:-}" ]; then
  export ZAYN_DATA_DIR="$HOME/Library/Application Support/com.zayn/data"
fi

echo "[Sidecar] Starting from $DIR"
echo "[Sidecar] Resources dir: $RESOURCES_DIR"
echo "[Sidecar] Data dir: $ZAYN_DATA_DIR"

# Ensure data dir exists
mkdir -p "$ZAYN_DATA_DIR"

# Launch the bundled Python interpreter, pointing it to the bundled engine
cd "$RESOURCES_DIR" || exit 1
exec "./python/bin/python3" -m engine.api.main "$@"
EOF

chmod +x "$SIDECAR_BIN"

# We also need to copy the engine module to resources during the build process, 
# but we can configure Tauri to include it via the resources array in tauri.conf.json.

echo "Success! Bundled Python environment created in $PYTHON_DIR"
echo "Sidecar binary created at: $SIDECAR_BIN"
