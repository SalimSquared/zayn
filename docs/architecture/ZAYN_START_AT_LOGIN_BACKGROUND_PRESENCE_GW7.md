# Zayn Start-at-Login & Background Presence (GW-7)

## Goal
Implement a safe, explicit, and disabled-by-default "Start at Login" feature for Zayn. This allows Zayn's menu bar presence to be available immediately after the user logs into macOS, while maintaining strict privacy and user control.

## Feasibility Study

### Tauri v2 Autostart Plugin
- **Plugin**: `tauri-plugin-autostart`
- **Feasibility**: High. This is the official Tauri path for managing login items.
- **macOS Behavior**: Uses `LSSharedFileList` (Login Items) or `LaunchAgents` depending on the platform implementation details of the plugin. For macOS, it generally adds the app to the user's Login Items.

### Safety Model
- **OFF by default**: Start at Login must be explicitly enabled by the user in Settings.
- **No Background Recording**: Launching at login does NOT mean always-on recording. Zayn only listens for the wake phrase locally if "Background Wake" is also separately enabled.
- **Launch Mode**: Supports "Menu Bar Only" launch, where the main workspace window remains hidden until Zayn is summoned or "Show Zayn" is clicked.
- **Privacy Honesty**: If launched at login, Zayn will clearly show its status in the menu bar (Active, Paused, or Setup Required).

## Recommended Implementation Path

1.  **Settings Update**:
    - Add `voice_presence.global_wake.start_at_login` structure.
    - Fields: `enabled` (bool), `launch_mode` ("menu_bar_only" | "restore_window").

2.  **Plugin Integration**:
    - Add `tauri-plugin-autostart` to `Cargo.toml`.
    - Initialize the plugin in `main.rs`.
    - Add permissions to `capabilities/default.json`.

3.  **Frontend Bridge**:
    - Expose `enableStartAtLogin()`, `disableStartAtLogin()`, and `isStartAtLoginEnabled()` in `api/client.ts`.
    - These will call the plugin's commands.

4.  **UI Implementation**:
    - Add a new section in `AppSettingsModal.tsx` under Global Wake.
    - Provide clear explanations of the behavior and safety guarantees.

5.  **Launch Logic**:
    - Handle the `--hidden` flag or similar if the plugin supports it to implement "Menu Bar Only" launch.
    - If not natively supported by the plugin, manually hide the window on setup if the `start_at_login` flag was the reason for launch.

## Manual QA Checklist
1.  [ ] Enable "Start at Login" in Settings.
2.  [ ] Confirm OS reports Zayn as a Login Item (System Settings > General > Login Items).
3.  [ ] Restart Mac or Log out/in.
4.  [ ] Confirm Zayn launches automatically.
5.  [ ] If "Menu bar only" is selected, confirm no window appears, but icon is in menu bar.
6.  [ ] Confirm background wake follows its own enabled/disabled setting.
7.  [ ] Disable "Start at Login" and confirm it is removed from OS Login Items.

## Rollback Plan
- If the autostart plugin causes build failures or permission loops on macOS, remove the dependency and revert `main.rs` and `AppSettingsModal.tsx` changes.
- Fallback to a manual instruction doc for users to add Zayn to Login Items themselves.
