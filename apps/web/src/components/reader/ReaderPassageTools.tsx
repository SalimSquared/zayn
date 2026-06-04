import type { ReaderSelection } from "../../types";

interface ReaderPassageToolsProps {
  selectedReaderContext: ReaderSelection | null;
  onExplainSelection: () => void;
  onReadSelection: () => void;
  onSaveNotePreview: () => void;
  onAddFollowUp: () => void;
}

export function ReaderPassageTools({
  selectedReaderContext,
  onExplainSelection,
  onReadSelection,
  onSaveNotePreview,
  onAddFollowUp,
}: ReaderPassageToolsProps) {
  return (
    <article className="reader-workspace-card">
      <div className="home-card-head">
        <span>Selected Passage</span>
        <small>
          {selectedReaderContext
            ? `${selectedReaderContext.char_count} chars`
            : "Reader"}
        </small>
      </div>
      {selectedReaderContext ? (
        <>
          <p className="reader-excerpt">"{selectedReaderContext.text}"</p>
          <div className="reader-card-actions">
            <button
              type="button"
              className="home-primary-action"
              onClick={onExplainSelection}
            >
              Explain
            </button>
            <button type="button" onClick={onReadSelection}>
              Read aloud
            </button>
            <button type="button" onClick={onSaveNotePreview}>
              Save note preview
            </button>
            <button type="button" onClick={onAddFollowUp}>
              Add follow-up
            </button>
          </div>
        </>
      ) : (
        <p className="reader-muted">
          Select text in the reader to explain it, read it aloud, or turn it
          into a note preview.
        </p>
      )}
    </article>
  );
}
