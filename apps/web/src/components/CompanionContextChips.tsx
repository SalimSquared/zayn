import type { ContextSnapshot } from "../assistant/actionTypes";

interface CompanionContextChipsProps {
  snapshot: ContextSnapshot;
}

function compact(value: string | null, fallback: string): string {
  if (!value) return fallback;
  return value.length > 34 ? `${value.slice(0, 33)}...` : value;
}

export function CompanionContextChips({ snapshot }: CompanionContextChipsProps) {
  const contextLabel = (() => {
    if (snapshot.activeSurface === "reader") {
      if (snapshot.hasUsableSelection) return "Reader · Selected passage";
      if (snapshot.hasActiveDocument) return `Reader · ${compact(snapshot.activeDocumentTitle, "Document")}`;
      return "Reader";
    }
    if (snapshot.activeSurface === "projects") {
      return snapshot.hasActiveProject
        ? `Project · ${compact(snapshot.activeProjectTitle, "Project")}`
        : "Projects";
    }
    if (snapshot.activeSurface === "tasks") {
      return snapshot.openTaskCount !== null ? `Tasks · ${snapshot.openTaskCount} open` : "Tasks";
    }
    if (snapshot.activeSurface === "notes") return "Notes · Obsidian preview";
    if (snapshot.activeSurface === "settings") return "Settings";
    return "Current app view";
  })();

  const chips = [
    { id: "surface", label: "Surface", value: snapshot.activeSurface, tone: "ready" },
    {
      id: "document",
      label: "Document",
      value: snapshot.hasActiveDocument ? compact(snapshot.activeDocumentTitle, "Document") : "No document",
      tone: snapshot.hasActiveDocument ? "active" : "muted",
    },
    {
      id: "passage",
      label: "Passage",
      value: snapshot.hasUsableSelection ? "Selected" : "No passage",
      tone: snapshot.hasUsableSelection ? "active" : "muted",
    },
    {
      id: "project",
      label: "Project",
      value: snapshot.hasActiveProject ? compact(snapshot.activeProjectTitle, "Project") : "No project",
      tone: snapshot.hasActiveProject ? "active" : "muted",
    },
    {
      id: "tasks",
      label: "Tasks",
      value: snapshot.openTaskCount !== null ? `${snapshot.openTaskCount} open` : "Unknown",
      tone: snapshot.openTaskCount ? "active" : "muted",
    },
    {
      id: "tts",
      label: "TTS",
      value: snapshot.ttsState ?? "idle",
      tone: snapshot.playbackActive ? "active" : "ready",
    },
    {
      id: "obsidian",
      label: "Obsidian",
      value: snapshot.obsidianVaultStatus ?? "Unknown",
      tone: snapshot.obsidianEnabled ? "ready" : "muted",
    },
  ];

  return (
    <details className="companion-context-details">
      <summary aria-label="Current Zayn context">
        <span>Context</span>
        <strong>{contextLabel}</strong>
      </summary>
      <div className="companion-context-grid">
        {chips.map((chip) => (
          <div key={chip.id} className={`companion-chip companion-chip-${chip.tone}`}>
            <span>{chip.label}</span>
            <strong>{chip.value}</strong>
          </div>
        ))}
      </div>
    </details>
  );
}
