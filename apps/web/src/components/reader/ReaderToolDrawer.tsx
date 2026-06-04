import { prettyTitle } from "../../format";
import type {
  Bookmark,
  DocumentSummary,
  ParserChoice,
  ReaderSelection,
} from "../../types";
import type { PlaybackController } from "../../usePlayback";
import { ReaderImportPanel } from "./ReaderImportPanel";
import { ReaderLibraryPanel } from "./ReaderLibraryPanel";
import { ReaderPassageTools } from "./ReaderPassageTools";
import type { ReaderPanelSection } from "./readerWorkspaceTypes";

interface ReaderToolDrawerProps {
  activeSection: ReaderPanelSection;
  documents: DocumentSummary[];
  activeDocument: DocumentSummary | null;
  activeDocumentId: string | null;
  lastDocument: DocumentSummary | null;
  hasActiveDocument: boolean;
  selectedReaderContext: ReaderSelection | null;
  isUploading: boolean;
  uploadDisabled: boolean;
  parserMode: ParserChoice;
  mistralAvailable: boolean;
  playback: PlaybackController;
  bookmarks: Bookmark[];
  bookmarkError: string | null;
  pendingDeleteDocumentId: string | null;
  onPendingDeleteDocumentChange: (documentId: string | null) => void;
  onParserModeChange: (parser: ParserChoice) => void;
  onImportPdf: () => void;
  onImportText: () => void;
  onOpenDocument: (documentId: string) => void;
  onContinueLastDocument: () => Promise<void> | void;
  onDeleteDocument: (documentId: string) => void;
  onOpenBookmarks: () => void;
  onOpenReadingSetup: () => void;
  onAskCommand: (command: string) => void;
}

export function ReaderToolDrawer({
  activeSection,
  documents,
  activeDocument,
  activeDocumentId,
  lastDocument,
  hasActiveDocument,
  selectedReaderContext,
  isUploading,
  uploadDisabled,
  parserMode,
  mistralAvailable,
  playback,
  bookmarks,
  bookmarkError,
  pendingDeleteDocumentId,
  onPendingDeleteDocumentChange,
  onParserModeChange,
  onImportPdf,
  onImportText,
  onOpenDocument,
  onContinueLastDocument,
  onDeleteDocument,
  onOpenBookmarks,
  onOpenReadingSetup,
  onAskCommand,
}: ReaderToolDrawerProps) {
  if (activeSection === "import") {
    return (
      <ReaderImportPanel
        isUploading={isUploading}
        uploadDisabled={uploadDisabled}
        parserMode={parserMode}
        mistralAvailable={mistralAvailable}
        onParserModeChange={onParserModeChange}
        onImportPdf={onImportPdf}
        onImportText={onImportText}
      />
    );
  }

  if (activeSection === "passage") {
    return (
      <ReaderPassageTools
        selectedReaderContext={selectedReaderContext}
        onExplainSelection={() => onAskCommand("Explain this selected passage.")}
        onReadSelection={() => onAskCommand("Read selected text aloud.")}
        onSaveNotePreview={() => onAskCommand("Make this a note")}
        onAddFollowUp={() => onAskCommand("Add task from this reading")}
      />
    );
  }

  if (activeSection === "audio") {
    return (
      <article className="reader-workspace-card">
        <div className="home-card-head">
          <span>Audio</span>
          <small>{playback.isPlaying ? "Playing" : "Reader"}</small>
        </div>
        <h2>Read aloud</h2>
        <p className="reader-muted">
          Use Microsoft TTS for the open document or selected passage.
        </p>
        <div className="reader-card-actions">
          <button
            type="button"
            className="home-primary-action"
            onClick={playback.togglePlay}
            disabled={
              !activeDocument ||
              playback.totalSegments === 0 ||
              playback.isGeneratingAudio
            }
          >
            {playback.isPlaying ? "Pause read-aloud" : "Read aloud document"}
          </button>
          <button
            type="button"
            onClick={() => onAskCommand("Read selected text aloud.")}
            disabled={!selectedReaderContext}
          >
            Read selection
          </button>
        </div>
      </article>
    );
  }

  if (activeSection === "notes") {
    return (
      <article className="reader-workspace-card">
        <div className="home-card-head">
          <span>Notes</span>
          <small>
            {bookmarks.length ? `${bookmarks.length} saved` : "Preview-first"}
          </small>
        </div>
        <h2>Capture from reading</h2>
        <div className="reader-card-actions">
          <button
            type="button"
            className="home-primary-action"
            onClick={() => onAskCommand("Save this to Obsidian")}
            disabled={!selectedReaderContext && !activeDocument}
          >
            Create note preview
          </button>
          <button type="button" onClick={onOpenBookmarks}>
            Saved passages
          </button>
        </div>
        {bookmarkError ? (
          <p className="reader-muted">
            Saved passages are unavailable: {bookmarkError}
          </p>
        ) : bookmarks.length ? (
          <div className="reader-bookmark-list">
            {bookmarks.map((bookmark) => (
              <button key={bookmark.id} type="button" onClick={onOpenBookmarks}>
                <strong>
                  {bookmark.document_filename
                    ? prettyTitle(bookmark.document_filename)
                    : "Saved passage"}
                </strong>
                <small>{bookmark.text}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="reader-muted">
            Saved passages and note previews stay here when you need them.
          </p>
        )}
      </article>
    );
  }

  if (activeSection === "more") {
    return (
      <article className="reader-workspace-card">
        <div className="home-card-head">
          <span>More</span>
          <small>Document tools</small>
        </div>
        <h2>Document options</h2>
        <div className="reader-card-actions">
          <button
            type="button"
            className="home-primary-action"
            onClick={onOpenReadingSetup}
            disabled={!activeDocument}
          >
            Setup
          </button>
          <button
            type="button"
            onClick={() => onAskCommand("Summarize the current document.")}
            disabled={!activeDocument}
          >
            Summarize
          </button>
        </div>
      </article>
    );
  }

  return (
    <ReaderLibraryPanel
      documents={documents}
      activeDocument={activeDocument}
      activeDocumentId={activeDocumentId}
      lastDocument={lastDocument}
      hasActiveDocument={hasActiveDocument}
      pendingDeleteDocumentId={pendingDeleteDocumentId}
      onPendingDeleteDocumentChange={onPendingDeleteDocumentChange}
      onOpenDocument={onOpenDocument}
      onContinueLastDocument={onContinueLastDocument}
      onDeleteDocument={onDeleteDocument}
    />
  );
}
