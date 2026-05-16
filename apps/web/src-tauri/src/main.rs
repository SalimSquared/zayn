// KalamReader desktop wrapper.
//
// Phase 1: this is a thin Tauri v2 shell that loads the existing React
// frontend in a native window. The Python FastAPI backend is still started
// manually (`python3.11 -m engine.api.main`); bundling it as a sidecar is a
// later mission.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running the KalamReader desktop app");
}
