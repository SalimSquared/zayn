# macOS Production Packaging

This document outlines the process for building a standalone `Zayn.app` macOS bundle.

## Stage 1: Tauri Production Build
To build the frontend and the Rust Tauri wrapper into a proper `.app`:

```bash
cd apps/web
npm run build
npm run tauri:build
```

The output application will be located at:
`apps/web/src-tauri/target/release/bundle/macos/Zayn.app`

You can move this bundle directly to your `/Applications` folder:
```bash
cp -r apps/web/src-tauri/target/release/bundle/macos/Zayn.app /Applications/
```

This proper `Zayn.app` solves the issue of the Automator script spawning a new window every time it is clicked in the Dock. macOS natively manages this `.app` bundle as a single application instance.

## Stage 2: Bundled Python Environment

Zayn uses heavy ML dependencies (PyTorch, Chatterbox, PyMuPDF) that do not package well with PyInstaller. Instead, Zayn uses a **Bundled Portable Python Environment**.

The script `scripts/build_backend_sidecar.sh` performs the following steps:
1. Downloads a portable Python build (from `python-build-standalone`).
2. Extracts it directly into `apps/web/src-tauri/resources/python`.
3. Installs all required dependencies from `requirements.txt` into the bundled Python.
4. Generates a lightweight bash executable (`kalamreader-engine-<target-triple>`) that resolves the `.app` path and launches the bundled Python interpreter with `engine.api.main`.

Tauri is configured via `tauri.conf.json` to include both the Python bundle and the `engine` directory in the app's `Resources` folder during the build.

This ensures `Zayn.app` is completely self-contained and avoids system Python conflicts.

## Storage Paths
In production (inside `.app`), the macOS read-only sandbox prevents Zayn from writing data next to its source code. The sidecar ensures all databases, audio caches, and settings are securely written to:
`~/Library/Application Support/com.zayn/data`

In development, Zayn continues to write to `repo_root/data`.