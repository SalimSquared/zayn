# Zayn Menu Bar Background Wake Spike (GW-2)

## Goal
Implement a safe, macOS-native menu bar presence for Zayn that allows the app to remain active and polling for wake events even when the main workspace window is hidden.

## What was Implemented

### 1. Menu Bar Presence (Tauri Tray)
- Added a Zayn status item to the macOS menu bar.
- Menu Items:
    - **Show Zayn**: Restores and focuses the main window.
    - **Hide Window**: Hides the main window without quitting the app.
    - **Quit Zayn**: Explicitly exits the app and shuts down the backend.
- Left-clicking the menu bar icon also restores the window.

### 2. Close-to-Hide Behavior
- Modified the main window's close event.
- If **Global Wake** or **Keep Alive in Menu Bar** is enabled, clicking the red "X" (close) button hides the window instead of quitting.
- This allows Zayn's local background workers (like openWakeWord) to remain functional while the app is out of sight.

### 3. Global Wake Settings
- Added a new configuration section: `voice_presence.global_wake`.
- **Enabled**: Off by default. Explicit opt-in required.
- **Keep app alive**: If on, closing the window won't quit the app.
- **No Command Buffering**: Hardcoded to `true`. Zayn only listens for the wake phrase while hidden. Command recording only starts once the app is visible and has greeted the user.

### 4. Background Detection Bridge
- Updated `OpenWakeWordLocalProvider` to call the Tauri `show_main_window` command upon detection.
- This ensures that if "Hey Zayn" is heard while the window is hidden, the workspace is immediately brought to the front before the conversation loop begins.

## Safety & Privacy
- **Local Only**: All background wake detection remains 100% local (via Python `openwakeword`).
- **Visual Feedback**: macOS displays a recording indicator (yellow dot) in the menu bar whenever the wake worker is active, providing native transparency.
- **No Silent Capture**: Command transcription never starts until the app is visible.
- **Off by Default**: No background listening occurs until the user enables it in Settings.

## Limitations & Next Steps (GW-3)
- **Polling Dependency**: The frontend still polls the backend for wake events. If macOS aggressively throttles the hidden webview, detection might lag.
- **Paused State**: The "Pause Wake" menu item logic is partially implemented; full sync with the backend worker's `pause` endpoint will be refined in GW-3.
- **Start at Login**: Not yet implemented.

## Implementation Details
- **Tauri v2**: Used the new `tray-icon` and `menu` features.
- **Rust Bridge**: Added `GlobalWakeState` to track the enabled flag in the Rust process for synchronous close-to-hide decisions.
