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

## Stage 2: Backend Sidecar Packaging (Spike)
Currently, `Zayn.app` requires a Python sidecar to run the local FastAPI backend.

We attempted to package the backend using **PyInstaller** (`scripts/build_backend_sidecar.sh`). 

### Result: Partial Success / Failed Execution
The PyInstaller build succeeds and produces a binary `kalamreader-engine-<target-triple>`. However, running the sidecar fails with the following unhandled exception:

```
ModuleNotFoundError: No module named 'fitz'
[PYI-24610:ERROR] Failed to execute script 'sidecar_main' due to unhandled exception!
```

**Likely Cause:**
`fitz` is the legacy internal namespace used by `pymupdf`. PyInstaller's static analysis struggles to accurately bundle heavy dynamic libraries like `pymupdf` (and large ML libraries like `torch` / `chatterbox`). The bundle ends up missing critical internal binary dependencies required for extraction and TTS.

### Recommended Next Packaging Route
Randomly patching PyInstaller hidden-imports for massive ML frameworks is brittle and leads to huge memory footprints.

Instead of PyInstaller, the recommended future packaging route for Zayn is:
1. **PyOxidizer** or **PyStand**: A more robust embeddable Python packaging tool.
2. **Bundled Python Environment**: Instead of compiling a single executable binary, bundle a minimal portable Python distribution (e.g. `python-build-standalone`) directly inside `Zayn.app/Contents/Resources/python/` and use a bash script sidecar to launch it. This preserves the standard site-packages folder structure which ML libraries expect.

## Current Limitations
Until the sidecar packaging is fully resolved:
- The compiled `Zayn.app` cannot launch successfully on a machine that does not have Python 3.11 and the required `requirements.txt` dependencies installed locally.
- For now, developer mode (`npm run tauri:dev`) remains the most stable way to run the full stack locally.