import { prettyTitle } from "../../format";
import type { DocumentSummary } from "../../types";
import { documentMeta } from "./readerWorkspaceTypes";

interface ReaderDocumentListProps {
  documents: DocumentSummary[];
  activeDocumentId: string | null;
  hasActiveDocument: boolean;
  pendingDeleteDocumentId: string | null;
  onPendingDeleteDocumentChange: (documentId: string | null) => void;
  onOpenDocument: (documentId: string) => void;
  onDeleteDocument: (documentId: string) => void;
}

export function ReaderDocumentList({
  documents,
  activeDocumentId,
  hasActiveDocument,
  pendingDeleteDocumentId,
  onPendingDeleteDocumentChange,
  onOpenDocument,
  onDeleteDocument,
}: ReaderDocumentListProps) {
  if (documents.length === 0) {
    return (
      <p className="reader-muted">
        No documents yet. Import a PDF or paste text to begin.
      </p>
    );
  }

  return (
    <div className="reader-document-list">
      {documents.map((document) => {
        const isActive =
          hasActiveDocument && document.document_id === activeDocumentId;
        const isConfirming = pendingDeleteDocumentId === document.document_id;

        return (
          <div
            key={document.document_id}
            className={`reader-document-row${isActive ? " active" : ""}`}
          >
            <button
              type="button"
              onClick={() => {
                onPendingDeleteDocumentChange(null);
                onOpenDocument(document.document_id);
              }}
            >
              <strong>{prettyTitle(document.original_filename)}</strong>
              <small>{documentMeta(document)}</small>
            </button>
            {isConfirming ? (
              <div className="reader-document-confirm">
                <button
                  type="button"
                  onClick={() => {
                    onPendingDeleteDocumentChange(null);
                    onDeleteDocument(document.document_id);
                  }}
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => onPendingDeleteDocumentChange(null)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="reader-document-remove"
                onClick={() =>
                  onPendingDeleteDocumentChange(document.document_id)
                }
                aria-label={`Remove ${prettyTitle(document.original_filename)}`}
              >
                Remove
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
