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
  onAsk: (
    mode: AssistantMode,
    question: string,
    conversationId: string,
  ) => Promise<AskDocumentResponse | string>;
}

export function WorkspacePanel(props: WorkspacePanelProps) {
  return (
    <aside className="workspace">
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
          />
        </div>
      )}
    </aside>
  );
}
