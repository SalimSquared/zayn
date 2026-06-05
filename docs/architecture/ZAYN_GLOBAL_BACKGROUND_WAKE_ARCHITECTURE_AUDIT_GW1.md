# Zayn Global Background Wake Architecture Audit (GW-1)

## Executive Summary

Zayn has a stable in-app conversation mode (CM-1 through CM-7) that supports local wake word detection using openWakeWord. However, detection currently requires the main application window to be open and active because the frontend polls the backend for detection events. 

This audit explores moving toward a **Global Background Wake** where Zayn can be summoned even when the main window is closed or hidden, while strictly maintaining local-only processing and no-silent-action safety guarantees.

## Current Architecture

| Component | Implementation |
| :--- | :--- |
| **Wake Engine** | `openwakeword` running in a Python background thread (`engine/voice/wake/openwakeword_provider.py`). |
| **Audio Capture** | `sounddevice` (PortAudio) in Python. |
| **Event Loop** | React frontend polls `/voice/wake/openwakeword/status` every 250ms via `OpenWakeWordLocalProvider`. |
| **Lifecycle** | The Python backend is managed by Tauri and killed when the main app exits. |
| **Constraint** | Detection stops if the Tauri window is closed or the app is quit. |

## macOS Permission & Packaging Findings

- **Permissions**: `NSMicrophoneUsageDescription` exists in `Info.plist`. It currently specifies "in-app push-to-talk". This must be expanded to include "background wake detection".
- **Entitlements**: Background microphone access on macOS typically requires the `com.apple.security.device.microphone` entitlement if sandboxed.
- **Privacy Indicators**: macOS will show a yellow dot in the menu bar whenever Zayn (or its helper) is capturing audio. This provides native transparency.
- **Helper process**: If a separate helper process is used, it may require its own bundle identifier and signature to reliably inherit or request mic permissions.

## Architecture Option Comparison

| Option | UX | Technical Complexity | Battery/CPU | Risk |
| :--- | :--- | :--- | :--- | :--- |
| **A: In-App Only** | Current. Window must be open. | Low | Low (Inactive when window closed) | Lowest |
| **B: Hidden Window** | App stays in Dock when "closed". | Low | Medium (Full app overhead) | Low |
| **C: Menu Bar Helper** | Zayn icon in menu bar; listening state visible. | Medium | Medium | **Recommended** |
| **D: LaunchAgent** | True system daemon; no visible icon. | High | Low (Worker only) | High (Privacy/Visibility) |

## Recommended Staged Roadmap

1. **GW-1 (Current)**: Architecture Audit & Planning.
2. **GW-2**: **Menu Bar Presence (Option C) Spike**. Modify Tauri app to support "Run in Menu Bar" mode where closing the window doesn't quit the app.
3. **GW-3**: **Background Polling/Events**. Ensure the backend worker remains alive and can trigger a window-focus/Companion-open event even when hidden.
4. **GW-4**: **Settings & Opt-in**. Add "Enable Global Wake" toggle with clear privacy warnings and "Mic Active" indicators.
5. **GW-5**: **Lifecycle Hardening**. Handle macOS sleep/wake and audio device changes for the background worker.

## Safety Model (Non-Negotiables)

- **Explicit Opt-in**: Global background wake is **OFF** by default.
- **Local-Only**: Wake detection happens 100% locally. No ambient audio is ever sent to the cloud.
- **No Command Buffering**: The helper only listens for the wake phrase. It does NOT record the command following the wake phrase until the main app is active and the greeting has finished (maintaining the "No hidden recording" rule).
- **Existing Pipeline**: Once "Hey Zayn" is detected, the flow handsoff to the existing `CM-7` conversation pipeline (Greeting -> Capture -> Preview -> Confirm).
- **Manual Kill-switch**: A "Stop Listening" option must be easily accessible from the menu bar or a global shortcut.

## Event/IPC Plan

- **Mechanism**: The Python backend worker already provides a polling endpoint. 
- **Trigger**: When the Tauri app is in "Background Mode" (Menu bar only), it will continue to poll the local backend.
- **Activation**: On detection, Tauri will:
    1. Focus the application.
    2. Open/Expand the Companion panel.
    3. Trigger the standard `registerTurnStart("wake")` flow.
- **Alternative**: Transition to a WebSocket or Tauri Sidecar event if 250ms polling causes visible UI lag in background.

## Failure Modes

- **Mic Permission Denied**: Helper must report "Mic Unavailable" in menu bar.
- **Model Files Missing**: Explicit "Setup Required" state.
- **False Positives**: Easily dismissed via "Stop Speaking" or "Go to sleep" (CM-3).
- **Zayn Already Open**: Avoid double-activation if the user is already typing in a project.

## GW-2 Spike Specification

- Add `tray_icon` support to `tauri.conf.json`.
- Implement a basic `SystemTray` in `main.rs`.
- Add a "Show Zayn" and "Quit" menu item.
- Modify `on_window_event` to prevent quitting on window close if "Global Wake" is enabled.

---

*This document serves as the foundation for the GW phase. Implementation has not yet begun.*
