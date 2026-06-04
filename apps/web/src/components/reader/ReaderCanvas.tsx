import type { ReactNode } from "react";
import { prettyTitle } from "../../format";
import type { DocumentSummary } from "../../types";
import type { ReaderPanelSection } from "./readerWorkspaceTypes";

interface ReaderCanvasProps {
  hasActiveDocument: boolean;
  lastDocument: DocumentSummary | null;
  uploadDisabled: boolean;
  onContinueLastDocument: () => Promise<void> | void;
  onSelectTool: (section: ReaderPanelSection) => void;
  children?: ReactNode;
}

export function ReaderCanvas({
  hasActiveDocument,
  lastDocument,
  uploadDisabled,
  onContinueLastDocument,
  onSelectTool,
  children,
}: ReaderCanvasProps) {
  return (
    <section className="reader-workspace-main" aria-label="Reader canvas">
      {hasActiveDocument ? (
        children
      ) : (
        <div className="reader-workspace-empty">
          <h2>Choose a document to start reading</h2>
          <p>
            Your library is open on the left. Select a document, continue the
            last one, or import a new source when you are ready to read.
          </p>
          <div className="reader-empty-actions">
            {lastDocument && (
              <button
                type="button"
                className="home-primary-action"
                onClick={() => void onContinueLastDocument()}
              >
                Continue {prettyTitle(lastDocument.original_filename)}
              </button>
            )}
            <button type="button" onClick={() => onSelectTool("library")}>
              Show library
            </button>
            <button
              type="button"
              onClick={() => onSelectTool("import")}
              disabled={uploadDisabled}
            >
              Import
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
