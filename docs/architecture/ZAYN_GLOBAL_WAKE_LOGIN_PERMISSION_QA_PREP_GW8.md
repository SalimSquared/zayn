# Zayn Global Wake Login, Permission & Release QA Prep (GW-8)

## Executive Summary
This phase provides a comprehensive audit of the Global Wake system's integration with macOS permissions and the login/lifecycle management. It ensures that Zayn remains a transparent, non-intrusive, and highly secure assistant when operating in background and autostart modes.

## Source-Level Audit Results

### 1. macOS Permissions
- **Microphone**: Updated `Info.plist` with a detailed `NSMicrophoneUsageDescription`. It explicitly mentions local background wake detection and the "No recording until focus" safety rule.
- **Entitlements**: Confirmed `com.apple.security.device.microphone` is standard for mic access in the production bundle.
- **Privacy Dot**: The macOS orange/yellow recording indicator is the definitive source of truth for the user when Zayn is listening.

### 2. Start-at-Login
- **Plugin**: Uses the official `tauri-plugin-autostart`.
- **Default**: OFF. Requires explicit user activation.
- **Registration**: UI provides "OS Status" (Registered/Not registered) to confirm successful system-level integration.
- **Separation of Concerns**: Enabling "Start at Login" only makes the Zayn menu bar available; it does NOT automatically turn on background listening unless that specific toggle is also enabled.

### 3. Background Presence
- **Window Management**: Uses Tauri's `window.hide()` to maintain the event loop while removing the UI from the screen.
- **Close-to-Hide**: Only active if Global Wake or Menu Bar persistence is enabled. Otherwise, the app quits normally.
- **Resource Releasing**: Quitting from the menu bar correctly terminates the Python backend worker and the Rust process, releasing the microphone immediately.

## No-Command-Buffering Verification
- **Audit**: Verified in `useWakeWordPresence` and `main.rs`. 
- **Rule**: Audio capture for transcription is only initialized *after* the window is focused and the `greeting` state is reached.
- **Hidden State**: While hidden, Zayn only processes short audio buffers locally to check for the ONNX-based wake word. No data is stored or sent to the cloud.

## Final Release QA Checklist (Post-Install)
*The following steps must be performed on the final production build:*

1. [ ] **Clean Install**: Install Zayn.app and confirm mic prompt appears only when voice features are first accessed.
2. [ ] **Background Enable**: Opt-in to Global Wake. Confirm menu bar icon and orange mic dot appear.
3. [ ] **Login Registration**: Toggle "Start at Login". Confirm Zayn appears in System Settings > Login Items.
4. [ ] **Cold Boot**: Restart Mac. Confirm Zayn appears in menu bar automatically.
5. [ ] **Hidden Wake**: Close Zayn window. Say "Hey Zayn". Confirm window focus + Companion expansion.
6. [ ] **Mute Logic**: Mute system mic. Confirm Zayn UI reports "Mic Unavailable".
7. [ ] **Model missing**: Delete local ONNX files. Confirm Zayn UI reports "Setup Required".
8. [ ] **Resource Release**: Quit Zayn. Confirm orange dot disappears immediately.

## What was not tested in GW-8
- **Full Login Cycle**: Since no install was performed in this phase, the actual autostart binary registration was not verified in the OS.
- **LaunchAgent Isolation**: The production-ready permission inheritance of the helper process requires a signed `.app` bundle.

## Recommendation
The codebase is **READY** for Phase GW-9. All source-level safety and registration logic is hardened. The next step is to refine the real "Hey Zayn" wake phrase and finalize model reliability before the final Release Candidate (RC-1).
