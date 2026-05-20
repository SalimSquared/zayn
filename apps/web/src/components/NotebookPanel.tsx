import type { Highlight } from "../types";
import { SearchPanel } from "./SearchPanel";
import { StudyArtifactsPanel } from "./StudyArtifactsPanel";
import { StudyNotesPanel } from "./StudyNotesPanel";
import { MissListPanel } from "./MissListPanel";
import { TasksPanel } from "./TasksPanel";

export type NotebookTab = "search" | "notes" | "artifacts" | "miss_list" | "tasks";

interface NotebookPanelProps {
  documentId: string | null;
  activeSegmentId: string | null;
  activeTab: NotebookTab;
  highlights: Highlight[];
  onTabChange: (tab: NotebookTab) => void;
  onSelectSearchResult: (segmentId: string) => void;
  onHighlightsChange: (highlights: Highlight[]) => void;
}

const NOTEBOOK_TABS: { id: NotebookTab; label: string }[] = [
  { id: "search", label: "Search" },
  { id: "notes", label: "Notes" },
  { id: "artifacts", label: "Artifacts" },
  { id: "miss_list", label: "Miss List" },
  { id: "tasks", label: "Tasks" },
];

export function NotebookPanel({
  documentId,
  activeSegmentId,
  activeTab,
  highlights,
  onTabChange,
  onSelectSearchResult,
  onHighlightsChange,
}: NotebookPanelProps) {
  return (
    <section className="notebook-panel">
      <div className="notebook-tabs" role="tablist" aria-label="Document notebook">
        {NOTEBOOK_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`notebook-tab${activeTab === tab.id ? " active" : ""}`}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="notebook-content">
        {activeTab === "search" && (
          <SearchPanel
            documentId={documentId}
            onSelectResult={onSelectSearchResult}
          />
        )}
        {activeTab === "notes" && (
          <StudyNotesPanel
            documentId={documentId}
            activeSegmentId={activeSegmentId}
            highlights={highlights}
            onHighlightsChange={onHighlightsChange}
          />
        )}
        {activeTab === "artifacts" && (
          <StudyArtifactsPanel
            documentId={documentId}
            activeSegmentId={activeSegmentId}
          />
        )}
        {activeTab === "miss_list" && (
          <MissListPanel documentId={documentId} />
        )}
        {activeTab === "tasks" && (
          <TasksPanel documentId={documentId} />
        )}
      </div>
    </section>
  );
}
