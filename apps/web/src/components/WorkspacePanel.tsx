import type {
  AssistantMode,
  AskDocumentResponse,
  AssistantStatusResponse,
  ReaderSelection,
} from "../types";
import { AssistantPanel } from "./AssistantPanel";

interface WorkspacePanelProps {
  documentSelected: boolean;
  documentId: string | null;
  activeSegmentId: string | null;
  assistantStatus: AssistantStatusResponse | null;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onAsk: (
    mode: AssistantMode,
    question: string,
    conversationId: string,
  ) => Promise<AskDocumentResponse | string>;
  onAssistantAudioPlay?: () => void;
  selectedContext?: ReaderSelection | null;
  onClearSelection?: () => void;
}

export function WorkspacePanel({
  documentSelected,
  documentId,
  activeSegmentId,
  assistantStatus,
  isOpen,
  onOpen,
  onClose,
  onAsk,
  onAssistantAudioPlay,
  selectedContext,
  onClearSelection,
}: WorkspacePanelProps) {
  return (
    <>
      <button
        type="button"
        className={`zayn-handle${isOpen ? " hidden" : ""}`}
        onClick={onOpen}
        disabled={!documentSelected}
        aria-label="Open Zayn"
      >
        <span>Zayn</span>
      </button>

      {isOpen && (
        <aside className="workspace zayn-drawer" aria-label="Zayn conversation">
          <div className="drawer-head">
            <div className="drawer-brand">
              <div className="drawer-mark" aria-hidden="true">Z</div>
              <div>
                <div className="drawer-title">Zayn</div>
                <div className="drawer-kicker">Document companion</div>
              </div>
            </div>
            <button
              type="button"
              className="drawer-close"
              onClick={onClose}
              aria-label="Close Zayn"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {!documentSelected ? (
            <div className="workspace-empty">
              <div className="workspace-empty-mark" aria-hidden="true">
                ❧
              </div>
              <div className="workspace-empty-title">No document open</div>
              <div className="workspace-empty-text">
                Import or choose a document to open its Zayn workspace.
              </div>
            </div>
          ) : (
            <div className="workspace-scroll workspace-zayn-scroll">
              <AssistantPanel
                documentId={documentId}
                activeSegmentId={activeSegmentId}
                status={assistantStatus}
                onAsk={onAsk}
                onAssistantAudioPlay={onAssistantAudioPlay}
                selectedContext={selectedContext}
                onClearSelection={onClearSelection}
              />
            </div>
          )}
        </aside>
      )}
    </>
  );
}
