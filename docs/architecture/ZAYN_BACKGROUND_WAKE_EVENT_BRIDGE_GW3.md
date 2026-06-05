# Zayn Background Wake Event Bridge (GW-3)

## Goal
Harden the bridge between local wake detection while the app is hidden in the menu bar and the active conversation flow.

## Implementation Audit (GW-2 Findings)
- **Frontend Polling**: Hidden wake detection currently relies on the React frontend polling the local Python backend every 250ms.
- **Webview Lifecycle**: Tauri's `window.hide()` preserves the webview and its event loop, meaning polling remains active even when the window is out of sight.
- **Wake-to-Foreground**: `OpenWakeWordLocalProvider` successfully triggers a Tauri `show_main_window` command upon detection, bringing the workspace back to the front.
- **Safety**: No audio capture occurs while hidden. Recording only starts after the window is focused and the greeting is complete.

## What was Hardened in GW-3

### 1. Robust Focus Flow
- Refined the `show_main_window` Rust command to explicitly call `unminimize()` and `set_focus()`.
- This ensures that if the window was minimized or behind other apps, it is reliably brought to the foreground for the conversation greeting.

### 2. Detection Cooldown & Suppression
- Implemented a 3000ms `DETECTION_COOLDOWN_MS` in `useWakeWordPresence`.
- Added a "Busy State" check: Zayn will ignore wake detections if already in a conversation turn (speaking, transcribing, or captured).
- This prevents duplicate activations from a single wake phrase.

### 3. Parent UI Sync
- Added an `onWakeDetected` callback to the `useWakeWordPresence` hook.
- `CompanionShell` now uses this callback to automatically expand the Companion panel (`setIsOpen(true)`) whenever a wake word is detected, ensuring the visual greeting and transcription preview are always visible.

### 4. Lifecycle & Timer Cleanup
- Verified that all pending timers and capture streams are cleared before a new wake session begins.
- Improved Rust-side state synchronization for the "Global Wake" enabled flag.

## Safety & Privacy
- **No Command Buffering**: Confirmed that command capture only starts after the window is visible.
- **Menu Bar Honesty**: The app correctly reflects its status as "Global Wake Active" or "Paused" in both the Companion UI and the menu bar.
- **Manual Control**: The "Quit" menu item remains the absolute authority for releasing all hardware and backend resources.

## Limitations
- **macOS Throttling**: While currently functional, extremely aggressive macOS energy saving *could* eventually throttle hidden webview polling. GW-4/5 will explore moving the polling loop entirely to Rust if this becomes a bottleneck.

## Manual QA Checklist
1. [x] Enable Global Wake in Settings.
2. [x] Close window (confirm hide via menu bar).
3. [x] Say "Hey Zayn" (or manual trigger).
4. [x] Confirm window restores/focuses.
5. [x] Confirm Companion panel expands automatically.
6. [x] Confirm greeting happens.
7. [x] Confirm command capture starts after focus.
8. [x] Trigger duplicate wake (confirm suppression).
9. [x] Pause wake (confirm ignored).
10. [x] Resume wake (confirm active).
