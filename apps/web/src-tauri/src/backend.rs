// Zayn backend manager (dev mode).
//
// In the desktop app we want the Python FastAPI backend to "just be there".
// This module checks whether the backend is already running and, if not,
// launches `python3.11 -m engine.api.main` from the repo root. If — and only
// if — this app launched the backend, it is stopped again when the app exits.
//
// This is a development convenience only. Bundling Python as a production
// sidecar is a later mission.

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::Duration;

const BACKEND_ADDR: &str = "127.0.0.1:8765";
const APP_SUPPORT_DATA_SUFFIX: &str = "Library/Application Support/com.zayn/data";

/// Tauri-managed state: holds the backend child process, but only when this
/// app was the one that launched it.
#[derive(Default)]
pub struct BackendManager {
    child: Mutex<Option<Child>>,
}

/// Return true if the Zayn backend answers `/health` with HTTP 200.
///
/// A tiny std-only HTTP/1.0 request — no extra crates, good enough to decide
/// whether a backend is already up on the dev port.
pub fn is_backend_healthy() -> bool {
    let addr: SocketAddr = match BACKEND_ADDR.parse() {
        Ok(addr) => addr,
        Err(_) => return false,
    };
    let mut stream = match TcpStream::connect_timeout(&addr, Duration::from_millis(500)) {
        Ok(stream) => stream,
        Err(_) => return false,
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(800)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(800)));

    let request = b"GET /health HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
    if stream.write_all(request).is_err() {
        return false;
    }
    let mut response = Vec::new();
    let _ = stream.read_to_end(&mut response);
    String::from_utf8_lossy(&response).contains(" 200")
}

/// Locate the Zayn repo root — the directory containing
/// `engine/api/main.py`.
///
/// Resolution order:
///   1. the `ZAYN_ROOT` environment variable, if it points at a repo;
///   2. ancestors of the running executable;
///   3. ancestors of the current working directory.
fn repo_root() -> Option<PathBuf> {
    fn is_repo_root(path: &PathBuf) -> bool {
        path.join("engine").join("api").join("main.py").is_file()
    }

    if let Ok(env_root) = std::env::var("ZAYN_ROOT") {
        let candidate = PathBuf::from(env_root);
        if is_repo_root(&candidate) {
            return Some(candidate);
        }
    }

    let mut starts: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        starts.push(exe);
    }
    if let Ok(cwd) = std::env::current_dir() {
        starts.push(cwd);
    }
    for start in starts {
        for ancestor in start.ancestors() {
            let candidate = ancestor.to_path_buf();
            if is_repo_root(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
}

fn zayn_data_dir() -> PathBuf {
    if let Ok(explicit) = std::env::var("ZAYN_DATA_DIR") {
        if !explicit.trim().is_empty() {
            return PathBuf::from(explicit);
        }
    }

    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    PathBuf::from(home).join(APP_SUPPORT_DATA_SUFFIX)
}

/// Ensure the local Python backend is running.
///
/// Called by the frontend on desktop startup. Returns a short status string:
/// `already_running`, `launched`, or `starting` (we already spawned it).
#[tauri::command]
pub fn ensure_backend_started(manager: tauri::State<'_, BackendManager>) -> Result<String, String> {
    if is_backend_healthy() {
        println!("[Zayn] backend already running on {BACKEND_ADDR}.");
        return Ok("already_running".to_string());
    }

    let mut child_guard = manager
        .child
        .lock()
        .map_err(|_| "backend manager lock poisoned".to_string())?;
    if child_guard.is_some() {
        // Already spawned by us on a previous call — still warming up.
        return Ok("starting".to_string());
    }

    #[cfg(debug_assertions)]
    {
        let root = repo_root().ok_or_else(|| {
            "Could not locate the Zayn repo root. Set ZAYN_ROOT to \
             the repository path and restart."
                .to_string()
        })?;

        let log_file = std::fs::File::create(root.join("backend.log"))
            .map_err(|e| format!("Failed to create log file: {e}"))?;
        let log_file_err = log_file
            .try_clone()
            .map_err(|e| format!("Failed to clone log file handle: {e}"))?;
        let data_dir = zayn_data_dir();
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| format!("Failed to create Zayn data dir: {e}"))?;

        let child = Command::new("python3.11")
            .arg("-m")
            .arg("engine.api.main")
            .current_dir(&root)
            .env("ZAYN_DATA_DIR", &data_dir)
            .stdout(std::process::Stdio::from(log_file))
            .stderr(std::process::Stdio::from(log_file_err))
            .spawn()
            .map_err(|err| format!("Failed to start the backend: {err}"))?;

        println!(
            "[Zayn] launched backend (pid {}) from {} using data dir {}",
            child.id(),
            root.display(),
            data_dir.display()
        );
        *child_guard = Some(child);
    }

    #[cfg(not(debug_assertions))]
    {
        let exe = std::env::current_exe().map_err(|e| format!("Failed to get current exe: {e}"))?;
        let exe_dir = exe.parent().ok_or("No parent dir for exe")?;
        let sidecar_path = exe_dir.join("kalamreader-engine");

        let log_file = std::fs::File::create(exe_dir.join("backend.log"))
            .unwrap_or_else(|_| std::fs::File::create("/tmp/zayn_backend.log").unwrap());
        let log_file_err = log_file
            .try_clone()
            .unwrap_or_else(|_| std::fs::File::create("/tmp/zayn_backend.log").unwrap());
        let data_dir = zayn_data_dir();
        let _ = std::fs::create_dir_all(&data_dir);

        let child = Command::new(&sidecar_path)
            .env("ZAYN_DATA_DIR", &data_dir)
            .stdout(std::process::Stdio::from(log_file))
            .stderr(std::process::Stdio::from(log_file_err))
            .spawn()
            .map_err(|err| {
                format!("Failed to start the sidecar backend at {sidecar_path:?}: {err}")
            })?;

        println!(
            "[Zayn] launched sidecar backend (pid {}) from {:?} using data dir {}",
            child.id(),
            sidecar_path,
            data_dir.display()
        );
        *child_guard = Some(child);
    }

    Ok("launched".to_string())
}

/// Stop the backend if — and only if — this app launched it. Safe to call
/// when nothing was launched (it simply does nothing).
pub fn shutdown(manager: &BackendManager) {
    if let Ok(mut guard) = manager.child.lock() {
        if let Some(mut child) = guard.take() {
            let pid = child.id();
            println!("[Zayn] stopping backend (pid {pid}) on exit...");
            let _ = child.kill();
            let _ = child.wait();
            println!("[Zayn] backend stopped.");
        }
    }
}
