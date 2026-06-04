import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { listBookmarks, runTtsBenchmark } from "../api/client";
import { messageOf, prettyTitle } from "../format";
import type {
  BackendStatus,
  Bookmark,
  DocumentSummary,
  ParserChoice,
  ParserStatusResponse,
  ReaderSelection,
  Segment,
} from "../types";
import type { PlaybackController } from "../usePlayback";
import { routeAskZayn } from "../assistant/askZaynRouter";
import { createContextSnapshot } from "../assistant/contextSnapshot";
import type { AskZaynRouteResult, ZaynCommandAction } from "../assistant/actionTypes";
import { ActionResultStack } from "./ActionResultStack";

const OCR_OPTIONS: { value: ParserChoice; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "pymupdf", label: "Fast Local · PyMuPDF" },
  { value: "mistral_ocr", label: "Cloud Advanced · Mistral OCR" },
];

interface ReaderWorkspaceProps {
  backendStatus: BackendStatus;
  documents: DocumentSummary[];
  segments?: Segment[];
  selectedDocument: DocumentSummary | null;
  selectedDocumentId: string | null;
  selectedReaderContext: ReaderSelection | null;
  isUploading: boolean;
  parserStatus: ParserStatusResponse | null;
  playback: PlaybackController;
  onUpload: (file: File, parser: ParserChoice) => void;
  onImportText: () => void;
  onSelectDocument: (documentId: string) => void;
  onDeleteDocument: (documentId: string) => void;
  onOpenBookmarks: () => void;
  onOpenReadingSetup: () => void;
  onAskZaynDocumentAction: (question: string) => Promise<string>;
  children?: ReactNode;
}

function documentMeta(document: DocumentSummary): string {
  const kind = document.source_kind === "text" ? "Text" : "PDF";
  const count =
    document.source_kind === "text"
      ? `${document.segment_count} segments`
      : `${document.page_count} pages`;
  return `${kind} · ${count}`;
}

export function ReaderWorkspace({
  backendStatus,
  documents,
  segments = [],
  selectedDocument,
  selectedDocumentId,
  selectedReaderContext,
  isUploading,
  parserStatus,
  playback,
  onUpload,
  onImportText,
  onSelectDocument,
  onDeleteDocument,
  onOpenBookmarks,
  onOpenReadingSetup,
  onAskZaynDocumentAction,
  children,
}: ReaderWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastDocumentIdRef = useRef<string | null>(selectedDocumentId);
  const [parserMode, setParserMode] = useState<ParserChoice>("auto");
  const [isPanelExpanded, setIsPanelExpanded] = useState(() => !selectedDocumentId);
  const [pendingDeleteDocumentId, setPendingDeleteDocumentId] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<AskZaynRouteResult | null>(null);

  const uploadDisabled = isUploading || backendStatus !== "connected";
  const mistralAvailable = parserStatus?.mistral_ocr.available ?? false;
  const recentDocuments = documents.slice(0, 8);
  const hasActiveDocument = Boolean(selectedDocument);

  useEffect(() => {
    let cancelled = false;

    async function loadBookmarks() {
      try {
        const result = await listBookmarks(
          selectedDocumentId ? { document_id: selectedDocumentId } : {},
        );
        if (!cancelled) {
          setBookmarks(result.slice(0, 4));
          setBookmarkError(null);
        }
      } catch (error) {
        if (!cancelled) setBookmarkError(messageOf(error));
      }
    }

    if (backendStatus === "connected") void loadBookmarks();
    return () => {
      cancelled = true;
    };
  }, [backendStatus, selectedDocumentId]);

  useEffect(() => {
    if (lastDocumentIdRef.current === selectedDocumentId) return;
    lastDocumentIdRef.current = selectedDocumentId;
    setIsPanelExpanded(!selectedDocumentId);
  }, [selectedDocumentId]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onUpload(file, parserMode);
    event.target.value = "";
  }

  function updateAction(
    target: ZaynCommandAction,
    patch: Partial<ZaynCommandAction>,
  ) {
    setAskResult((current) =>
      current
        ? {
            ...current,
            actions: current.actions.map((item) =>
              item.id === target.id && JSON.stringify(item.payload) === JSON.stringify(target.payload)
                ? { ...item, ...patch }
                : item,
            ),
          }
        : current,
    );
  }

  async function runAskZaynAction(action: ZaynCommandAction) {
    if (!action.canExecute || action.status !== "ready") return;
    updateAction(action, { status: "running" });

    try {
      if (action.id === "document.explain_selection" || action.id === "document.summarize_current") {
        const question = typeof action.payload.question === "string"
          ? action.payload.question
          : "Help with the current document.";
        const answer = await onAskZaynDocumentAction(question);
        updateAction(action, {
          status: "completed",
          resultSummary: "Document assistant answered.",
          resultMarkdown: answer,
        });
      } else if (action.id === "tts.speak_selected") {
        const text = selectedReaderContext?.text?.trim() ?? segments.find(s => s.id === playback.activeSegmentId)?.clean_tts_text?.trim();
        if (!text) throw new Error("Select a passage in Reader before using selected-text TTS.");
        if (text.length > 1200) {
          throw new Error("Selected text is too long for quick Microsoft TTS. Select 1200 characters or fewer.");
        }
        const result = await runTtsBenchmark({
          text,
          language: "en",
          provider: "azure_speech",
          voice_profile: "zayn",
        });
        updateAction(action, {
          status: "completed",
          resultSummary: `Microsoft TTS audio ready (${result.cached ? "cached" : "generated"}).`,
          payload: { ...action.payload, ttsResult: result, charCount: text.length },
        });
      } else {
        updateAction(action, {
          status: "unavailable",
          disabledReason: "This action is not executable from here right now.",
        });
      }
    } catch (error) {
      updateAction(action, {
        status: "failed",
        errorMessage: messageOf(error),
      });
    }
  }

  function simulateAskCommand(command: string) {
    const activeSeg = segments.find(s => s.id === playback.activeSegmentId);
    const result = routeAskZayn({
      command,
      context: createContextSnapshot({
        activeSurface: "reader",
        document: selectedDocument,
        selectedContext: selectedReaderContext,
        activeSegmentId: playback.activeSegmentId,
        activeSegmentText: activeSeg?.clean_tts_text ?? activeSeg?.original_text ?? null,
        activeSegmentIndex: playback.activeIndex >= 0 ? playback.activeIndex : null,
        activeProject: null,
        playback,
        assistantStatus: null,
      }),
    });
    setAskResult(result);
    
    // Auto-execute if it's a ready safe action
    const autoAction = result.actions[0];
    if (autoAction && autoAction.canExecute && autoAction.status === "ready") {
      window.setTimeout(() => void runAskZaynAction(autoAction), 0);
    }
  }

  return (
    <main
      className={[
        "reader-workspace",
        hasActiveDocument ? "reader-workspace--focused has-document" : "reader-workspace--setup",
        isPanelExpanded ? "reader-workspace--panel-expanded" : "reader-workspace--panel-collapsed",
      ].join(" ")}
    >
      <section
        className="reader-workspace-panel reader-sidepanel"
        aria-label="Reading controls"
        aria-expanded={isPanelExpanded}
      >
        <div className="reader-sidepanel-rail" aria-label="Reader quick controls">
          <button
            type="button"
            className="reader-panel-toggle"
            onClick={() => setIsPanelExpanded((current) => !current)}
            aria-label={isPanelExpanded ? "Collapse Reader panel" : "Expand Reader panel"}
            aria-expanded={isPanelExpanded}
          >
            {isPanelExpanded ? "‹" : "›"}
          </button>
          <button type="button" onClick={() => setIsPanelExpanded(true)} title="Library">
            <span>Lib</span>
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadDisabled} title="Import PDF">
            <span>PDF</span>
          </button>
          <button type="button" onClick={onImportText} disabled={uploadDisabled} title="Import Text">
            <span>Text</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPanelExpanded(true);
              if (selectedReaderContext) simulateAskCommand("Explain this selected passage.");
            }}
            className={selectedReaderContext ? "has-selection" : ""}
            title={selectedReaderContext ? "Selected passage actions" : "No passage selected"}
          >
            <span>Pass</span>
          </button>
          <button type="button" onClick={onOpenReadingSetup} disabled={!selectedDocument} title="Reading setup">
            <span>Set</span>
          </button>
          <button type="button" onClick={onOpenBookmarks} title="Saved passages">
            <span>Save</span>
          </button>
        </div>

        <div className="reader-sidepanel-content">
          <div className="reader-workspace-head">
            <p className="home-kicker">Reader</p>
            <h1>Reading &amp; Comprehension</h1>
            <p>
              {hasActiveDocument
                ? "Library, selected passage, import, and setup stay tucked beside the reading canvas."
                : "Import, clean, listen, explain, and study documents with Zayn."}
            </p>
          </div>

          {askResult && (
            <article className="reader-workspace-card" role="status" aria-live="polite">
              <div className="home-card-head">
                <span>Ask Zayn Action</span>
                <button type="button" onClick={() => setAskResult(null)}>Close</button>
              </div>
              <ActionResultStack
                result={askResult}
                onExecute={(action) => void runAskZaynAction(action)}
                onCancel={(action) => updateAction(action, { status: "unavailable", disabledReason: "Canceled." })}
              />
            </article>
          )}

          <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Import</span>
            <small>{isUploading ? "Working" : "PDF or text"}</small>
          </div>
          <h2>Bring in a source</h2>
          <div className="reader-card-actions">
            <button
              type="button"
              className="home-primary-action"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadDisabled}
            >
              {isUploading ? "Importing..." : "Import PDF"}
            </button>
            <button type="button" onClick={onImportText} disabled={uploadDisabled}>
              Import Text
            </button>
          </div>
          <details className="reader-advanced">
            <summary>Advanced parser options</summary>
            <p className="reader-muted">
              Auto chooses the safest available parser for this document. Advanced controls are optional.
            </p>
            <label className="reader-field">
              <span>Parser mode</span>
              <select
                value={parserMode}
                onChange={(event) =>
                  setParserMode(event.target.value as ParserChoice)}
                disabled={uploadDisabled}
              >
                {OCR_OPTIONS.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={option.value === "mistral_ocr" && !mistralAvailable}
                  >
                    {option.value === "mistral_ocr" && !mistralAvailable
                      ? "Cloud Advanced · Mistral OCR (add key)"
                      : option.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={onOpenReadingSetup} disabled={!selectedDocument}>
              Open cleanup controls
            </button>
          </details>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={handleFileChange}
          />
          </article>

          <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Current Document</span>
            <small>{selectedDocument ? documentMeta(selectedDocument) : "None"}</small>
          </div>
          <h2>
            {selectedDocument
              ? prettyTitle(selectedDocument.original_filename)
              : "No document selected"}
          </h2>
          <div className="reader-card-actions">
            <button
              type="button"
              className="home-primary-action"
              onClick={playback.togglePlay}
              disabled={!selectedDocument || playback.totalSegments === 0 || playback.isGeneratingAudio}
            >
              {playback.isPlaying ? "Pause read-aloud" : "Read aloud"}
            </button>
            <button
              type="button"
              onClick={() => simulateAskCommand("Summarize the current document.")}
              disabled={!selectedDocument}
            >
              Summarize document
            </button>
          </div>
          </article>

          <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Selected Passage</span>
            <small>{selectedReaderContext ? `${selectedReaderContext.char_count} chars` : "Reader"}</small>
          </div>
          {selectedReaderContext ? (
            <>
              <p className="reader-excerpt">"{selectedReaderContext.text}"</p>
              <div className="reader-card-actions">
                <button
                  type="button"
                  className="home-primary-action"
                  onClick={() => simulateAskCommand("Explain this selected passage.")}
                >
                  Explain this passage
                </button>
                <button
                  type="button"
                  onClick={() => simulateAskCommand("Read selected text aloud.")}
                >
                  Read this aloud
                </button>
                <button type="button" onClick={() => simulateAskCommand("Make this a note")}>
                  Make note preview
                </button>
              </div>
            </>
          ) : (
            <p className="reader-muted">Select text in the reader to explain or hear it.</p>
          )}
          </article>

          <article className="reader-workspace-card reader-library-card">
          <div className="home-card-head">
            <span>Library</span>
            <small>{documents.length}</small>
          </div>
          {recentDocuments.length === 0 ? (
            <p className="reader-muted">
              No documents yet. Import a PDF or paste text to begin.
            </p>
          ) : (
            <div className="reader-document-list">
              {recentDocuments.map((document) => {
                const isActive = document.document_id === selectedDocumentId;
                const isConfirming = pendingDeleteDocumentId === document.document_id;
                return (
                  <div
                    key={document.document_id}
                    className={`reader-document-row${isActive ? " active" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteDocumentId(null);
                        onSelectDocument(document.document_id);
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
                            setPendingDeleteDocumentId(null);
                            onDeleteDocument(document.document_id);
                          }}
                        >
                          Remove
                        </button>
                        <button type="button" onClick={() => setPendingDeleteDocumentId(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="reader-document-remove"
                        onClick={() => setPendingDeleteDocumentId(document.document_id)}
                        aria-label={`Remove ${prettyTitle(document.original_filename)}`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </article>

          <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Saved Passages</span>
            <small>{bookmarks.length ? `${bookmarks.length} recent` : "Reader"}</small>
          </div>
          {bookmarkError ? (
            <p className="reader-muted">Saved passages are unavailable: {bookmarkError}</p>
          ) : bookmarks.length ? (
            <div className="reader-bookmark-list">
              {bookmarks.map((bookmark) => (
                <button
                  key={bookmark.id}
                  type="button"
                  onClick={onOpenBookmarks}
                >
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
              Saved passages will appear here. For now, the full bookmark
              library remains available as a Reader surface.
            </p>
          )}
          <button type="button" onClick={onOpenBookmarks}>
            Open saved passages
          </button>
          </article>
        </div>
      </section>

      <section className="reader-workspace-main" aria-label="Reader canvas">
        {selectedDocument ? (
          children
        ) : (
          <div className="reader-workspace-empty">
            <h2>Choose a document to start reading</h2>
            <p>
              The reading canvas opens here once a source is selected. Playback,
              selection, cleanup, and Zayn document chat stay connected to this
              workspace.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
