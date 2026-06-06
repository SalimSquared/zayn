// Zayn desktop wrapper.
//
// Phase 1 desktop app: a Tauri v2 shell that loads the existing React frontend
// in a native window and auto-launches the local Python FastAPI backend in
// development. Bundling the backend as a production sidecar is a later mission.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backend;

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use std::sync::Mutex;

#[derive(Default)]
struct GlobalWakeState {
    enabled: Mutex<bool>,
}

#[tauri::command]
fn show_main_window(handle: tauri::AppHandle) {
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn hide_main_window(handle: tauri::AppHandle) {
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
fn set_global_wake_enabled(state: tauri::State<'_, GlobalWakeState>, enabled: bool) {
    if let Ok(mut guard) = state.enabled.lock() {
        *guard = enabled;
        println!("[Zayn] Global wake state updated in Rust: {}", enabled);
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .manage(backend::BackendManager::default())
        .manage(GlobalWakeState::default())
        .invoke_handler(tauri::generate_handler![
            backend::ensure_backend_started,
            show_main_window,
            hide_main_window,
            set_global_wake_enabled,
        ])
        .setup(|app| {
            let show_i = MenuItem::with_id(app, "show", "Show Zayn", true, None::<&str>)?;
            let hide_i = MenuItem::with_id(app, "hide", "Hide Window", true, None::<&str>)?;
            let pause_i = MenuItem::with_id(app, "pause", "Pause Background Wake", true, None::<&str>)?;
            let resume_i = MenuItem::with_id(app, "resume", "Resume Background Wake", true, None::<&str>)?;
            let sleep_i = MenuItem::with_id(app, "sleep", "Go to Sleep / Stop Listening", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit Zayn", true, None::<&str>)?;
            
            let menu = Menu::with_items(app, &[
                &show_i, 
                &hide_i, 
                &PredefinedMenuItem::separator(app)?,
                &pause_i, 
                &resume_i, 
                &sleep_i,
                &PredefinedMenuItem::separator(app)?,
                &quit_i
            ])?;

            let tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => {
                        app.exit(0);
                    }
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                    "hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.hide();
                        }
                    }
                    "pause" => {
                        let _ = app.emit("background-wake-control", "pause");
                    }
                    "resume" => {
                        let _ = app.emit("background-wake-control", "resume");
                    }
                    "sleep" => {
                        let _ = app.emit("background-wake-control", "sleep");
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                });

            let _tray = if let Some(icon) = app.default_window_icon() {
                tray_builder.icon(icon.clone()).build(app)?
            } else {
                tray_builder.build(app)?
            };

            // Handle --hidden flag for start-at-login
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|arg| arg == "--hidden") {
                println!("[Zayn] Starting hidden in menu bar...");
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the Zayn desktop app")
        .run(|app_handle, event| {
            match event {
                tauri::RunEvent::Exit => {
                    backend::shutdown(&app_handle.state::<backend::BackendManager>());
                }
                tauri::RunEvent::WindowEvent {
                    label,
                    event: tauri::WindowEvent::CloseRequested { api, .. },
                    ..
                } => {
                    if label == "main" {
                        let state = app_handle.state::<GlobalWakeState>();
                        let enabled = if let Ok(guard) = state.enabled.lock() {
                            *guard
                        } else {
                            false
                        };

                        if enabled {
                            if let Some(window) = app_handle.get_webview_window("main") {
                                let _ = window.hide();
                            }
                            api.prevent_close();
                        }
                    }
                }
                _ => {}
            }
        });
}
