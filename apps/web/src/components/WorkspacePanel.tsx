// The Workspace panel — the single contextual panel on the right.
//
// It replaces the old sprawl of five competing panels with three calm,
// focused modes that orbit the reader:
//   · Clean — document intelligence + reading-area / filter cleanup
//   · Ask   — the Zayn assistant
//   · Study — search, notes & highlights, and study artifacts

import { useState } from "react";
import type {
  AssistantMode,
  AskDocumentResponse,
  AssistantStatusResponse,
  DocumentAuditResponse,
  FilterSettings,
  Highlight,
  ParserChoice,
  ParserStatusResponse,
} from "../types";
import { SettingsPanel } from "./SettingsPanel";
import { AssistantPanel } from "./AssistantPanel";
import { SearchPanel } from "./SearchPanel";
import { StudyNotesPanel } from "./StudyNotesPanel";
import { StudyArtifactsPanel } from "./StudyArtifactsPanel";

type WorkspaceMode = "clean" | "ask" | "study";

const MODES: { id: WorkspaceMode; label: string }[] = [
  { id: "clean", label: "Clean" },
  { id: "ask", label: "Ask Zayn" },
  { id: "study", label: "Study" },
];

interface WorkspacePanelProps {
  documentSelected: boolean;
  documentId: string | null;
  activeSegmentId: string | null;
  filterSettings: FilterSettings;
  onSettingsChange: (settings: FilterSettings) => void;
  onApplyFilters: () => void;
  onApplyRecommendedCleanup: () => void;
  onDismissCleanupRecommendation: () => void;
  isApplyingFilters: boolean;
  recommendedCleanupApplied: boolean;
  recommendationDismissed: boolean;
  documentAudit: DocumentAuditResponse | null;
  isAuditing: boolean;
  parserStatus: ParserStatusResponse | null;
  onReprocess: (parser: ParserChoice) => void;
  isReprocessing: boolean;
  onSetupDocling: () => void;
  isSettingUpDocling: boolean;
  assistantStatus: AssistantStatusResponse | null;
  onAsk: (mode: AssistantMode, question: string, conversationId: string) => Promise<AskDocumentResponse | string>;
  highlights: Highlight[];
  onHighlightsChange: (highlights: Highlight[]) => void;
  onSelectSegment: (segmentId: string) => void;
}

export function WorkspacePanel(props: WorkspacePanelProps) {
  const [mode, setMode] = useState<WorkspaceMode>("clean");

  return (
    <aside className="workspace">
      <div className="mode-switch" role="tablist" aria-label="Workspace mode">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            className={`mode-tab${mode === m.id ? " active" : ""}`}
            onClick={() => setMode(m.id)}
          >
            <span className="mode-tab-label">{m.label}</span>
          </button>
        ))}
      </div>

      {!props.documentSelected ? (
        <div className="workspace-empty">
          <div className="workspace-empty-mark" aria-hidden="true">
            ❧
          </div>
          <div className="workspace-empty-title">No document open</div>
          <div className="workspace-empty-text">
            Import or choose a document to clean its layout, ask Zayn about it,
            and build study notes.
          </div>
        </div>
      ) : (
        <div className="workspace-scroll">
          {mode === "clean" && (
            <SettingsPanel
              settings={props.filterSettings}
              onSettingsChange={props.onSettingsChange}
              onApply={props.onApplyFilters}
              onApplyRecommended={props.onApplyRecommendedCleanup}
              onDismissRecommendation={props.onDismissCleanupRecommendation}
              isApplying={props.isApplyingFilters}
              recommendedCleanupApplied={props.recommendedCleanupApplied}
              recommendationDismissed={props.recommendationDismissed}
              documentAudit={props.documentAudit}
              isAuditing={props.isAuditing}
              parserStatus={props.parserStatus}
              onReprocess={props.onReprocess}
              isReprocessing={props.isReprocessing}
              onSetupDocling={props.onSetupDocling}
              isSettingUpDocling={props.isSettingUpDocling}
            />
          )}
          {mode === "ask" && (
            <AssistantPanel
              documentId={props.documentId}
              activeSegmentId={props.activeSegmentId}
              status={props.assistantStatus}
              onAsk={props.onAsk}
            />
          )}
          {mode === "study" && (
            <>
              <SearchPanel
                documentId={props.documentId}
                onSelectResult={props.onSelectSegment}
              />
              <StudyNotesPanel
                documentId={props.documentId}
                activeSegmentId={props.activeSegmentId}
                highlights={props.highlights}
                onHighlightsChange={props.onHighlightsChange}
              />
              <StudyArtifactsPanel
                documentId={props.documentId}
                activeSegmentId={props.activeSegmentId}
              />
            </>
          )}
        </div>
      )}
    </aside>
  );
}
