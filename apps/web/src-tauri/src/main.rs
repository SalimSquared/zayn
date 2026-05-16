// KalamReader desktop wrapper.
//
// Phase 1 desktop app: a Tauri v2 shell that loads the existing React frontend
// in a native window and auto-launches the local Python FastAPI backend in
// development. Bundling the backend as a production sidecar is a later mission.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backend;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .manage(backend::BackendManager::default())
        .invoke_handler(tauri::generate_handler![backend::ensure_backend_started])
        .build(tauri::generate_context!())
        .expect("error while building the KalamReader desktop app")
        .run(|app_handle, event| {
            // When the app exits, stop the backend — but only if we launched it.
            if let tauri::RunEvent::Exit = event {
                backend::shutdown(&app_handle.state::<backend::BackendManager>());
            }
        });
}
