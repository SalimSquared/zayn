import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { listBookmarks, runTtsBenchmark } from "../api/client";
import { messageOf } from "../format";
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
import type { ReaderMode } from "../reader/useReaderController";
import { routeAskZayn } from "../assistant/askZaynRouter";
import { createContextSnapshot } from "../assistant/contextSnapshot";
import type { AskZaynRouteResult, ZaynCommandAction } from "../assistant/actionTypes";
import { ActionResultStack } from "./ActionResultStack";
import { ReaderCanvas } from "./reader/ReaderCanvas";
import { ReaderImportPanel } from "./reader/ReaderImportPanel";
import { ReaderLibraryPanel } from "./reader/ReaderLibraryPanel";
import { ReaderToolDrawer } from "./reader/ReaderToolDrawer";
import { ReaderToolRail } from "./reader/ReaderToolRail";
import {
  READER_PANEL_TITLES,
  type ReaderPanelSection,
} from "./reader/readerWorkspaceTypes";

interface ReaderWorkspaceProps {
  backendStatus: BackendStatus;
  documents: DocumentSummary[];
  segments?: Segment[];
  readerMode: ReaderMode;
  selectedDocument: DocumentSummary | null;
  selectedDocumentId: string | null;
  lastDocument: DocumentSummary | null;
  selectedReaderContext: ReaderSelection | null;
  isUploading: boolean;
  parserStatus: ParserStatusResponse | null;
  playback: PlaybackController;
  onUpload: (file: File, parser: ParserChoice) => void;
  onImportText: () => void;
  onSelectDocument: (documentId: string) => void;
  onContinueLastDocument: () => Promise<void> | void;
  onBackToLibrary: () => void;
  onDeleteDocument: (documentId: string) => void;
  onOpenBookmarks: () => void;
  onOpenReadingSetup: () => void;
  onAskZaynDocumentAction: (question: string) => Promise<string>;
  children?: ReactNode;
}

export function ReaderWorkspace({
  backendStatus,
  documents,
  segments = [],
  readerMode,
  selectedDocument,
  selectedDocumentId,
  lastDocument,
  selectedReaderContext,
  isUploading,
  parserStatus,
  playback,
  onUpload,
  onImportText,
  onSelectDocument,
  onContinueLastDocument,
  onBackToLibrary,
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
  const [activePanelSection, setActivePanelSection] = useState<ReaderPanelSection>("library");
  const [pendingDeleteDocumentId, setPendingDeleteDocumentId] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<AskZaynRouteResult | null>(null);

  const uploadDisabled = isUploading || backendStatus !== "connected";
  const mistralAvailable = parserStatus?.mistral_ocr.available ?? false;
  const hasActiveDocument = readerMode !== "library" && Boolean(selectedDocument);
  const activeDocument = hasActiveDocument ? selectedDocument : null;
  const isLibraryMode = readerMode === "library";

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
    setActivePanelSection("library");
  }, [selectedDocumentId]);

  function openPanelSection(section: ReaderPanelSection) {
    setActivePanelSection(section);
    setIsPanelExpanded(true);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onUpload(file, parserMode);
    event.target.value = "";
  }

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="application/pdf,.pdf"
      hidden
      onChange={handleFileChange}
    />
  );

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
        document: activeDocument,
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

  if (isLibraryMode) {
    return (
      <main className="reader-workspace reader-workspace--library">
        {fileInput}
        <section className="reader-library-stage" aria-label="Reader library">
          <div className="reader-workspace-head reader-library-stage-head">
            <p className="home-kicker">Reader</p>
            <h1>Reading &amp; Comprehension</h1>
            <p>
              Choose a source from your library, continue the last one, or
              import something new.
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

          <div className="reader-library-stage-grid">
            <ReaderLibraryPanel
              documents={documents}
              activeDocument={null}
              activeDocumentId={selectedDocumentId}
              lastDocument={lastDocument}
              hasActiveDocument={false}
              pendingDeleteDocumentId={pendingDeleteDocumentId}
              onPendingDeleteDocumentChange={setPendingDeleteDocumentId}
              onOpenDocument={onSelectDocument}
              onContinueLastDocument={onContinueLastDocument}
              onDeleteDocument={onDeleteDocument}
            />
            <ReaderImportPanel
              isUploading={isUploading}
              uploadDisabled={uploadDisabled}
              parserMode={parserMode}
              mistralAvailable={mistralAvailable}
              onParserModeChange={setParserMode}
              onImportPdf={() => fileInputRef.current?.click()}
              onImportText={onImportText}
            />
          </div>
        </section>
      </main>
    );
  }

  return (
    <main
      className={[
        "reader-workspace",
        readerMode === "study"
          ? "reader-workspace--study reader-workspace--focused"
          : "reader-workspace--reading reader-workspace--focused",
        hasActiveDocument ? "has-document" : "reader-workspace--setup",
        isPanelExpanded ? "reader-workspace--panel-expanded" : "reader-workspace--panel-collapsed",
      ].join(" ")}
    >
      <section
        className="reader-workspace-panel reader-sidepanel"
        aria-label="Reading controls"
        aria-expanded={isPanelExpanded}
      >
        <ReaderToolRail
          activeSection={activePanelSection}
          isPanelExpanded={isPanelExpanded}
          uploadDisabled={uploadDisabled}
          hasSelectedPassage={Boolean(selectedReaderContext)}
          onTogglePanel={() => setIsPanelExpanded((current) => !current)}
          onSelectSection={openPanelSection}
        />

        <div className="reader-sidepanel-content">
          <div className="reader-workspace-head">
            <p className="home-kicker">Reader</p>
            <h1>Reading &amp; Comprehension</h1>
            <p>
              {hasActiveDocument
                ? "Library, selected passage, import, and setup stay tucked beside the reading canvas."
                : "Choose a source from your library, continue the last one, or import something new."}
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

          {fileInput}
          <div className="reader-panel-section-title">
            <span>{READER_PANEL_TITLES[activePanelSection]}</span>
            {hasActiveDocument && (
              <div className="reader-panel-section-actions">
                <button type="button" onClick={onBackToLibrary}>
                  Back to library
                </button>
                <button type="button" onClick={() => setIsPanelExpanded(false)}>
                  Close
                </button>
              </div>
            )}
          </div>
          <ReaderToolDrawer
            activeSection={activePanelSection}
            documents={documents}
            activeDocument={activeDocument}
            activeDocumentId={selectedDocumentId}
            lastDocument={lastDocument}
            hasActiveDocument={hasActiveDocument}
            selectedReaderContext={selectedReaderContext}
            isUploading={isUploading}
            uploadDisabled={uploadDisabled}
            parserMode={parserMode}
            mistralAvailable={mistralAvailable}
            playback={playback}
            bookmarks={bookmarks}
            bookmarkError={bookmarkError}
            pendingDeleteDocumentId={pendingDeleteDocumentId}
            onPendingDeleteDocumentChange={setPendingDeleteDocumentId}
            onParserModeChange={setParserMode}
            onImportPdf={() => fileInputRef.current?.click()}
            onImportText={onImportText}
            onOpenDocument={onSelectDocument}
            onContinueLastDocument={onContinueLastDocument}
            onDeleteDocument={onDeleteDocument}
            onOpenBookmarks={onOpenBookmarks}
            onOpenReadingSetup={onOpenReadingSetup}
            onAskCommand={simulateAskCommand}
          />
        </div>
      </section>

      <ReaderCanvas
        hasActiveDocument={hasActiveDocument}
        lastDocument={lastDocument}
        uploadDisabled={uploadDisabled}
        onContinueLastDocument={onContinueLastDocument}
        onSelectTool={openPanelSection}
      >
        {children}
      </ReaderCanvas>
    </main>
  );
}
