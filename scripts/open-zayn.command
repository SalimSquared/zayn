#!/usr/bin/env bash

# Local developer launcher for Zayn (formerly KalamReader).
# This script starts the app in Tauri dev mode, which automatically launches the Python backend.

# Change to the directory where this script is located, then go to repo root
cd "$(dirname "$0")/.." || exit 1
REPO_ROOT=$(pwd)
WEB_APP_DIR="$REPO_ROOT/apps/web"

echo "Zayn Developer Launcher"
echo "-----------------------"
echo "Repository Root: $REPO_ROOT"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "ERROR: npm is not installed or not in your PATH."
    echo "Zayn requires Node.js and npm to run."
    read -p "Press Enter to close..."
    exit 1
fi

# Check if apps/web folder exists
if [ ! -d "$WEB_APP_DIR" ]; then
    echo "ERROR: The apps/web directory does not exist at expected location:"
    echo "  $WEB_APP_DIR"
    echo "Are you running this script from the correct location?"
    read -p "Press Enter to close..."
    exit 1
fi

echo "Starting Zayn..."
cd "$WEB_APP_DIR" || exit 1

# Run the Tauri dev server
npm run tauri:dev || {
    echo "-----------------------"
    echo "ERROR: Zayn failed to start."
    echo "Please check the terminal output above for more details."
    read -p "Press Enter to close..."
    exit 1
}
