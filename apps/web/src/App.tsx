import { useCallback, useEffect, useMemo, useState } from "react";
import {
  applyDocumentFilters,
  askDocument,
  getDocumentAudit,
  getDocumentFilters,
  getDocumentSegments,
  getHealth,
  getParserStatus,
  getAssistantStatus,
  importDocument,
  listDocuments,
  reprocessDocument,
} from "./api/client";
import { messageOf } from "./format";
import { ensureBackendStarted, isDesktopApp } from "./desktop/tauriBackend";
import { usePlayback } from "./usePlayback";
import {
  DEFAULT_FILTER_SETTINGS,
  type BackendStatus,
  type DocumentAuditResponse,
  type DocumentSummary,
  type FilterSettings,
  type ParserChoice,
  type ParserStatusResponse,
  type Segment,
  type AssistantStatusResponse,
  type Highlight,
} from "./types";
import { Sidebar } from "./components/Sidebar";
import { ReaderView } from "./components/ReaderView";
import { SettingsPanel } from "./components/SettingsPanel";
import { AssistantPanel } from "./components/AssistantPanel";
import { SearchPanel } from "./components/SearchPanel";
import { StudyNotesPanel } from "./components/StudyNotesPanel";
import { StudyArtifactsPanel } from "./components/StudyArtifactsPanel";
import { PlaybackBar } from "./components/PlaybackBar";
import { AppSettingsModal } from "./components/AppSettingsModal";

const SKIP_REASON_LABELS: Record<string, string> = {
  outside_reading_area: "Outside reading area",
  page_number: "Page numbers",
  repeated_header_footer: "Headers / footers",
  empty_after_filtering: "Emptied by filters",
};

function skipReasonSummary(reasons: Record<string, number>): string {
  return Object.entries(reasons)
    .map(([key, count]) => `${SKIP_REASON_LABELS[key] ?? key}: ${count}`)
    .join(" · ");
}

export default function App() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null,
  );
  const [segments, setSegments] = useState<Segment[]>([]);
  const [filterSettings, setFilterSettings] = useState<FilterSettings>(
    DEFAULT_FILTER_SETTINGS,
  );
  const [parserStatus, setParserStatus] = useState<ParserStatusResponse | null>(null);
  const [assistantStatus, setAssistantStatus] = useState<AssistantStatusResponse | null>(null);
  const [documentAudit, setDocumentAudit] = useState<DocumentAuditResponse | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [isAuditing, setIsAuditing] = useState(false);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLoadingSegments, setIsLoadingSegments] = useState(false);
  const [isApplyingFilters, setIsApplyingFilters] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const playback = usePlayback(selectedDocumentId, segments);

  const selectedDocument = useMemo(
    () =>
      documents.find((doc) => doc.document_id === selectedDocumentId) ?? null,
    [documents, selectedDocumentId],
  );

  // Initial load. In the desktop app, ask the Tauri shell to auto-launch the
  // backend and poll until it answers; in the browser, a single health check.
  useEffect(() => {
    let cancelled = false;

    async function loadDocuments(): Promise<void> {
      try {
        const docs = await listDocuments();
        if (!cancelled) setDocuments(docs);
      } catch (error) {
        if (!cancelled) setErrorMessage(messageOf(error));
      }
    }

    async function waitForHealth(timeoutMs: number): Promise<boolean> {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline && !cancelled) {
        try {
          await getHealth();
          return true;
        } catch {
          await new Promise((resolve) => window.setTimeout(resolve, 700));
        }
      }
      return false;
    }

    (async () => {
      if (isDesktopApp()) {
        setBackendStatus("starting");
        try {
          await ensureBackendStarted();
        } catch {
          // Launch command failed — still poll, in case a backend is up.
        }
        const ready = await waitForHealth(25000);
        if (cancelled) return;
        if (ready) {
          setBackendStatus("connected");
          await loadDocuments();
          getParserStatus().then(setParserStatus).catch(() => {});
          getAssistantStatus().then(setAssistantStatus).catch(() => {});
        } else {
          setBackendStatus("error");
        }
      } else {
        try {
          await getHealth();
        } catch {
          if (!cancelled) setBackendStatus("offline");
          return;
        }
        if (cancelled) return;
        setBackendStatus("connected");
        await loadDocuments();
        getParserStatus().then(setParserStatus).catch(() => {});
        getAssistantStatus().then(setAssistantStatus).catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-dismiss success messages; errors stay until the next action.
  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  const openDocument = useCallback(async (documentId: string) => {
    setSelectedDocumentId(documentId);
    setSegments([]);
    setFilterSettings(DEFAULT_FILTER_SETTINGS);
    setDocumentAudit(null);
    setErrorMessage(null);
    setIsLoadingSegments(true);
    setIsAuditing(true);
    try {
      const result = await getDocumentSegments(documentId);
      setSegments(result.segments);
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsLoadingSegments(false);
    }
    
    try {
      const filters = await getDocumentFilters(documentId);
      setFilterSettings(filters.settings);
    } catch {
      setFilterSettings(DEFAULT_FILTER_SETTINGS);
    }

    try {
      const audit = await getDocumentAudit(documentId);
      setDocumentAudit(audit);
    } catch {
      // Background failure is fine, don't crash the reader
    } finally {
      setIsAuditing(false);
    }
  }, []);

  const handleUpload = useCallback(
    async (file: File, parser: ParserChoice) => {
      setIsUploading(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      try {
        const imported = await importDocument(file, parser);
        const docs = await listDocuments();
        setDocuments(docs);
        setSuccessMessage(
          `Imported "${file.name}" with ${imported.parser} — ` +
            `${imported.page_count} pages, ${imported.segment_count} segments.`,
        );
        await openDocument(imported.document_id);
      } catch (error) {
        setErrorMessage(messageOf(error));
      } finally {
        setIsUploading(false);
      }
    },
    [openDocument],
  );

  const handleReprocess = useCallback(
    async (parser: ParserChoice) => {
      if (!selectedDocumentId) return;
      setIsReprocessing(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      try {
        await reprocessDocument(selectedDocumentId, parser);
        const docs = await listDocuments();
        setDocuments(docs);
        setSuccessMessage(`Document successfully reprocessed with ${parser}.`);
        await openDocument(selectedDocumentId);
      } catch (error) {
        setErrorMessage(messageOf(error));
      } finally {
        setIsReprocessing(false);
      }
    },
    [selectedDocumentId, openDocument]
  );

  const handleAsk = useCallback(
    async (mode: "ask" | "explain" | "summarize" | "study_questions", question?: string) => {
      if (!selectedDocumentId) return "";
      const result = await askDocument(selectedDocumentId, {
        mode,
        question,
        active_segment_id: playback.activeSegmentId ?? undefined,
      });
      return result.answer;
    },
    [selectedDocumentId, playback.activeSegmentId]
  );

  const applyFilters = useCallback(async () => {
    if (!selectedDocumentId) return;
    setIsApplyingFilters(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result = await applyDocumentFilters(
        selectedDocumentId,
        filterSettings,
      );
      // Replacing segments resets playback (see usePlayback): audio stops,
      // the preload cache clears, and no segment auto-plays.
      setSegments(result.segments);
      setFilterSettings(result.settings);
      const plural = result.skipped_segment_count === 1 ? "" : "s";
      const summary = skipReasonSummary(result.skip_reasons);
      setSuccessMessage(
        `Filters applied — ${result.skipped_segment_count} segment${plural} skipped.` +
          (summary ? ` ${summary}.` : ""),
      );
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsApplyingFilters(false);
    }
  }, [selectedDocumentId, filterSettings]);

  // One toast slot; playback errors take priority, then import errors/success.
  const toast = playback.playbackError
    ? {
        kind: "error" as const,
        text: playback.playbackError,
        onClose: playback.dismissError,
      }
    : errorMessage
      ? {
          kind: "error" as const,
          text: errorMessage,
          onClose: () => setErrorMessage(null),
        }
      : successMessage
        ? {
            kind: "success" as const,
            text: successMessage,
            onClose: () => setSuccessMessage(null),
          }
        : null;

  return (
    <div className="app">
      <Sidebar
        backendStatus={backendStatus}
        documents={documents}
        selectedDocumentId={selectedDocumentId}
        isUploading={isUploading}
        onSelectDocument={openDocument}
        onUpload={handleUpload}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
      <ReaderView
        document={selectedDocument}
        segments={segments}
        activeSegmentId={playback.activeSegmentId}
        isPlaying={playback.isPlaying}
        isLoadingSegments={isLoadingSegments}
        backendStatus={backendStatus}
        onSelectSegment={playback.selectSegment}
        highlights={highlights}
      />
      <SettingsPanel
        documentSelected={selectedDocumentId !== null}
        settings={filterSettings}
        onSettingsChange={setFilterSettings}
        onApply={applyFilters}
        isApplying={isApplyingFilters}
        documentAudit={documentAudit}
        isAuditing={isAuditing}
        parserStatus={parserStatus}
        onReprocess={handleReprocess}
        isReprocessing={isReprocessing}
      />
      <SearchPanel 
        documentSelected={selectedDocumentId !== null}
        documentId={selectedDocumentId}
        onSelectResult={(segmentId) => playback.selectSegment(segmentId)}
      />
      <AssistantPanel
        documentSelected={selectedDocumentId !== null}
        documentId={selectedDocumentId}
        activeSegmentId={playback.activeSegmentId}
        status={assistantStatus}
        onAsk={handleAsk}
      />
      <StudyArtifactsPanel
        documentSelected={selectedDocumentId !== null}
        documentId={selectedDocumentId}
        activeSegmentId={playback.activeSegmentId}
      />
      <StudyNotesPanel
        documentSelected={selectedDocumentId !== null}
        documentId={selectedDocumentId}
        activeSegmentId={playback.activeSegmentId}
        highlights={highlights}
        onHighlightsChange={setHighlights}
      />
      <PlaybackBar playback={playback} />

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          <span>{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss"
            onClick={toast.onClose}
          >
            ×
          </button>
        </div>
      )}

      {/* Global Settings Modal */}
      {isSettingsOpen && (
        <AppSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => {
            setIsSettingsOpen(false);
            // Refresh statuses
            getParserStatus().then(setParserStatus).catch(() => {});
            getAssistantStatus().then(setAssistantStatus).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
