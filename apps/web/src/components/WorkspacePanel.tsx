import type {
  AssistantMode,
  AskDocumentResponse,
  AssistantStatusResponse,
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
}

export function WorkspacePanel(props: WorkspacePanelProps) {
  return (
    <>
      <button
        type="button"
        className={`zayn-handle${props.isOpen ? " hidden" : ""}`}
        onClick={props.onOpen}
        disabled={!props.documentSelected}
        aria-label="Open Zayn"
      >
        <span>Zayn</span>
      </button>

      {props.isOpen && (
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
              onClick={props.onClose}
              aria-label="Close Zayn"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {!props.documentSelected ? (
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
                documentId={props.documentId}
                activeSegmentId={props.activeSegmentId}
                status={props.assistantStatus}
                onAsk={props.onAsk}
                onAssistantAudioPlay={props.onAssistantAudioPlay}
              />
            </div>
          )}
        </aside>
      )}
    </>
  );
}
