import { prettyTitle } from "../../format";
import type { DocumentSummary } from "../../types";
import { ReaderDocumentList } from "./ReaderDocumentList";
import { documentMeta } from "./readerWorkspaceTypes";

interface ReaderLibraryPanelProps {
  documents: DocumentSummary[];
  activeDocument: DocumentSummary | null;
  activeDocumentId: string | null;
  lastDocument: DocumentSummary | null;
  hasActiveDocument: boolean;
  pendingDeleteDocumentId: string | null;
  onPendingDeleteDocumentChange: (documentId: string | null) => void;
  onOpenDocument: (documentId: string) => void;
  onContinueLastDocument: () => Promise<void> | void;
  onDeleteDocument: (documentId: string) => void;
}

export function ReaderLibraryPanel({
  documents,
  activeDocument,
  activeDocumentId,
  lastDocument,
  hasActiveDocument,
  pendingDeleteDocumentId,
  onPendingDeleteDocumentChange,
  onOpenDocument,
  onContinueLastDocument,
  onDeleteDocument,
}: ReaderLibraryPanelProps) {
  return (
    <article className="reader-workspace-card reader-library-card">
      <div className="home-card-head">
        <span>Library</span>
        <small>{documents.length}</small>
      </div>
      {activeDocument && (
        <button
          type="button"
          className="reader-current-compact"
          onClick={() => onOpenDocument(activeDocument.document_id)}
        >
          <span>Current</span>
          <strong>{prettyTitle(activeDocument.original_filename)}</strong>
          <small>{documentMeta(activeDocument)}</small>
        </button>
      )}
      {!hasActiveDocument && lastDocument && (
        <button
          type="button"
          className="reader-current-compact reader-continue-compact"
          onClick={() => void onContinueLastDocument()}
        >
          <span>Continue</span>
          <strong>{prettyTitle(lastDocument.original_filename)}</strong>
          <small>{documentMeta(lastDocument)}</small>
        </button>
      )}
      <ReaderDocumentList
        documents={documents}
        activeDocumentId={activeDocumentId}
        hasActiveDocument={hasActiveDocument}
        pendingDeleteDocumentId={pendingDeleteDocumentId}
        onPendingDeleteDocumentChange={onPendingDeleteDocumentChange}
        onOpenDocument={onOpenDocument}
        onDeleteDocument={onDeleteDocument}
      />
    </article>
  );
}
