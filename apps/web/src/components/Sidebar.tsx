// The left rail is navigation only. Product work happens inside surfaces.

import type { BackendStatus } from "../types";
import zaynLogo from "../assets/zayn-logo.png";

const STATUS_LABEL: Record<BackendStatus, string> = {
  checking: "Connecting…",
  starting: "Starting backend…",
  connected: "Connected",
  offline: "Offline",
  error: "Backend failed to start",
};

interface SidebarProps {
  activeSurface:
    | "home"
    | "reader"
    | "projects"
    | "notes"
    | "tasks"
    | "settings"
    | "bookmarks"
    | "command";
  backendStatus: BackendStatus;
  onOpenHome: () => void;
  onOpenReader: () => void;
  onOpenSettings: () => void;
  onOpenProjects: () => void;
  onOpenNotes: () => void;
  onOpenTasks: () => void;
  compact?: boolean;
}

export function Sidebar({
  activeSurface,
  backendStatus,
  onOpenHome,
  onOpenReader,
  onOpenSettings,
  onOpenProjects,
  onOpenNotes,
  onOpenTasks,
  compact = false,
}: SidebarProps) {
  return (
    <aside className={`rail${compact ? " rail-compact" : ""}`}>
      <div className="rail-top">
        <div className="brand">
          <img className="brand-logo" src={zaynLogo} alt="Zayn" />
          <div>
            <h1 className="brand-name">Zayn</h1>
            <p className="brand-sub">Assistant OS</p>
          </div>
        </div>

        <div className="rail-statusline">
          <div
            className={`status status-${backendStatus}`}
            role="status"
            aria-live="polite"
          >
            <span className="status-dot" aria-hidden="true" />
            <span>{STATUS_LABEL[backendStatus]}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
          >
            ⚙
          </button>
        </div>

        <nav className="rail-main-nav" aria-label="Zayn workspaces">
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "home" ? " active" : ""}`}
            onClick={onOpenHome}
            title="Home"
          >
            <span>Home</span>
            <small>Command Center</small>
          </button>
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "reader" ? " active" : ""}`}
            onClick={onOpenReader}
            title="Reader"
          >
            <span>Reader</span>
            <small>Documents · TTS</small>
          </button>
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "projects" ? " active" : ""}`}
            onClick={onOpenProjects}
            title="Projects"
          >
            <span>Projects</span>
            <small>Research workspaces</small>
          </button>
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "notes" ? " active" : ""}`}
            onClick={onOpenNotes}
            title="Notes"
          >
            <span>Notes</span>
            <small>Obsidian preview</small>
          </button>
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "tasks" ? " active" : ""}`}
            onClick={onOpenTasks}
            title="Tasks"
          >
            <span>Tasks</span>
            <small>Local follow-ups</small>
          </button>
          <button
            type="button"
            className={`rail-nav-btn${activeSurface === "settings" ? " active" : ""}`}
            onClick={onOpenSettings}
            title="Settings"
          >
            <span>Settings</span>
            <small>Models · voice</small>
          </button>
        </nav>
      </div>

      <div className="rail-footer">
        <span>Zayn surfaces</span>
        <small>Local-first · permissioned</small>
      </div>
    </aside>
  );
}
