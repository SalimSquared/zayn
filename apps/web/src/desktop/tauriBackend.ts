// Desktop (Tauri) integration helpers.
//
// Every function here is safe to call in a plain browser: outside the Tauri
// shell `isDesktopApp()` is false and the backend helpers no-op, so the app
// behaves exactly as before in `npm run dev`.

import { invoke } from "@tauri-apps/api/core";

/** True when the app is running inside the Tauri desktop shell. */
export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Ask the desktop shell to ensure the Python backend is running.
 *
 * Returns the Rust command's status string (`already_running`, `launched`, or
 * `starting`). In the browser this is a no-op that resolves to `"browser"`.
 * May reject if the desktop shell fails to launch the backend.
 */
export async function ensureBackendStarted(): Promise<string> {
  if (!isDesktopApp()) return "browser";
  return invoke<string>("ensure_backend_started");
}
