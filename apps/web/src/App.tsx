import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyDocumentFilters,
  askDocument,
  documentPagePreviewUrl,
  estimateCloudParse,
  getDocumentAudit,
  getDocumentFilters,
  getSectionSegments,
  getHealth,
  getParserStatus,
  getAssistantStatus,
  getSettings,
  getTextDocumentSource,
  getWakeStatus,
  setGlobalWakeEnabled,
  importDocument,
  importTextDocument,
  listDocuments,
  parseDocumentSection,
  prepareFullDocument,
  reprocessDocument,
  setupDoclingWorker,
  showMainWindow,
  updateTextDocumentSource,
} from "./api/client";
import { messageOf } from "./format";
import { ensureBackendStarted, isDesktopApp } from "./desktop/tauriBackend";
import { usePlayback } from "./usePlayback";
import { useReaderController } from "./reader/useReaderController";
import {
  DEFAULT_FILTER_SETTINGS,
  type AssistantStatusResponse,
  type BackendStatus,
  type CloudParseEstimateResponse,
  type DocumentAuditResponse,
  type DocumentSummary,
  type DocumentSection,
  type FilterSettings,
  type Highlight,
  type ParserChoice,
  type ParserStatusResponse,
  type OcrCropMargins,
  type Segment,
  type KnowledgeCaptureSource,
} from "./types";
import type { ActiveSurface, SettingsTarget } from "./assistant/actionTypes";
import type { Bookmark } from "./types";
import { Sidebar } from "./components/Sidebar";
import { ReaderView } from "./components/ReaderView";
import { ReaderWorkspace } from "./components/ReaderWorkspace";
import { PlaybackBar } from "./components/PlaybackBar";
import { AppSettingsModal } from "./components/AppSettingsModal";
import { SettingsPanel } from "./components/SettingsPanel";
import { NotebookPanel, type NotebookTab } from "./components/NotebookPanel";
import { BriefingModal } from "./components/BriefingModal";
import { CommandModal } from "./components/CommandModal";
import { BookmarkSaveModal } from "./components/BookmarkSaveModal";
import { BookmarkLibrary } from "./components/BookmarkLibrary";
import { TextDocumentModal } from "./components/TextDocumentModal";
import { ProjectsWorkspace } from "./components/ProjectsWorkspace";
import { NotesWorkspace } from "./components/NotesWorkspace";
import { TasksWorkspace } from "./components/TasksWorkspace";
import { CompanionShell } from "./components/CompanionShell";
import { HomeCommandCenter } from "./components/HomeCommandCenter";
import type { ZaynProject, WakeStatusResponse, LocalSettings } from "./types";
import { useWakeWordPresence } from "./voice/useWakeWordPresence";
import { useVoiceV2Cartesia } from "./voice/useVoiceV2Cartesia";
import { useStudyMode } from "./voice/useStudyMode";

const SKIP_REASON_LABELS: Record<string, string> = {
  outside_reading_area: "Outside reading area",
  page_number: "Page numbers",
  repeated_header_footer: "Headers / footers",
  empty_after_filtering: "Emptied by filters",
};

type DocumentTool = "reading_setup" | "notebook";
type AppSurface = Exclude<ActiveSurface, "companion" | "unknown">;

type CloudParseRequest = {
  documentId: string;
  scope: "section" | "full_document";
  estimate: CloudParseEstimateResponse;
  section?: DocumentSection | null;
  cropMargins: OcrCropMargins;
  previewPage: number;
};

const DOCUMENT_TOOL_TITLES: Record<DocumentTool, string> = {
  reading_setup: "Reading Setup",
  notebook: "Notebook",
};

const DEFAULT_OCR_CROP_MARGINS: OcrCropMargins = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

function skipReasonSummary(reasons: Record<string, number>): string {
  return Object.entries(reasons)
    .map(([key, count]) => `${SKIP_REASON_LABELS[key] ?? key}: ${count}`)
    .join(" · ");
}

function recommendedCleanupSettings(settings: FilterSettings): FilterSettings {
  return {
    ...settings,
    reading_area: {
      ...settings.reading_area,
      enabled: true,
      top_percent: Math.max(settings.reading_area.top_percent, 8),
      bottom_percent: Math.max(settings.reading_area.bottom_percent, 8),
      left_percent: Math.max(settings.reading_area.left_percent, 2),
      right_percent: Math.max(settings.reading_area.right_percent, 2),
      overlap_threshold: settings.reading_area.overlap_threshold || 0.5,
    },
    layout_filters: {
      ...settings.layout_filters,
      skip_page_numbers: true,
      skip_repeated_headers_footers: true,
    },
    text_filters: {
      ...settings.text_filters,
      remove_urls: true,
      remove_repeated_whitespace: true,
      skip_empty_segments: true,
    },
  };
}

function sameSettings(a: FilterSettings, b: FilterSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function isRecommendedCleanupActive(settings: FilterSettings): boolean {
  return sameSettings(settings, recommendedCleanupSettings(settings));
}

function shouldShowPlaybackBar(
  surface: AppSurface,
  playback: ReturnType<typeof usePlayback>,
  readerMode: "library" | "reading" | "study",
): boolean {
  if (surface === "reader") return readerMode !== "library";
  return Boolean(
    playback.activeSegmentId ||
      playback.isPlaying ||
      playback.isPaused ||
      playback.isGeneratingAudio ||
      playback.playbackError,
  );
}

function shouldShowCompanion(): boolean {
  return true; // Globally accessible
}

export default function App() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [wakeStatus, setWakeStatus] = useState<WakeStatusResponse | null>(null);

  // Core voice presence state
  const wakePresence = useWakeWordPresence(settings, wakeStatus, {
    deviceId: settings?.voice_presence?.preferred_input_device_id,
  });
  const studyMode = useStudyMode();

  useEffect(() => {
    let active = true;
    getSettings().then(s => {
      if (active) setSettings(s);
    }).catch(console.error);
    return () => { active = false; };
  }, []);

  async function handleRefreshWakeStatus() {
    try {
      const status = await getWakeStatus();
      setWakeStatus(status);
    } catch (err) {
      console.error("Failed to refresh wake status", err);
    }
  }

  useEffect(() => {
    handleRefreshWakeStatus();
    const interval = window.setInterval(handleRefreshWakeStatus, 5000);
    
    const onFocus = () => {
      handleRefreshWakeStatus();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  // Sync global wake state to Rust (for close-to-hide)
  useEffect(() => {
    if (settings?.voice_presence?.global_wake) {
      setGlobalWakeEnabled(settings.voice_presence.global_wake.enabled).catch(console.error);
    }
  }, [settings?.voice_presence?.global_wake?.enabled]);

  const [filterSettings, setFilterSettings] = useState<FilterSettings>(
    DEFAULT_FILTER_SETTINGS,
  );
  const [parserStatus, setParserStatus] =
    useState<ParserStatusResponse | null>(null);
  const [assistantStatus, setAssistantStatus] =
    useState<AssistantStatusResponse | null>(null);
  const [documentAudit, setDocumentAudit] =
    useState<DocumentAuditResponse | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [isAuditing, setIsAuditing] = useState(false);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [isSettingUpDocling, setIsSettingUpDocling] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTarget, setSettingsTarget] = useState<SettingsTarget | null>(null);
  const [openDocumentTool, setOpenDocumentTool] =
    useState<DocumentTool | null>(null);
  const [notebookTab, setNotebookTab] = useState<NotebookTab>("search");
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isApplyingFilters, setIsApplyingFilters] = useState(false);
  const [isCloudParsing, setIsCloudParsing] = useState(false);
  const [cloudParseRequest, setCloudParseRequest] =
    useState<CloudParseRequest | null>(null);
  const [recommendedCleanupAppliedByDoc, setRecommendedCleanupAppliedByDoc] =
    useState<Record<string, boolean>>({});
  const [
    cleanupRecommendationDismissedByDoc,
    setCleanupRecommendationDismissedByDoc,
  ] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isBookmarkLibraryOpen, setIsBookmarkLibraryOpen] = useState(false);
  const [bookmarkSaveTarget, setBookmarkSaveTarget] = useState<{ segment: Segment; document: DocumentSummary } | null>(null);
  const [textDocumentModal, setTextDocumentModal] = useState<{
    mode: "create" | "edit";
    documentId?: string;
    title?: string;
    text?: string;
  } | null>(null);
  const [isSavingTextDocument, setIsSavingTextDocument] = useState(false);
  const [textDocumentError, setTextDocumentError] = useState<string | null>(null);
  // Phase 1 companion context: project is active only while the Projects surface is open.
  const [activeProject, setActiveProject] = useState<ZaynProject | null>(null);
  const [pendingKnowledgeCapture, setPendingKnowledgeCapture] =
    useState<KnowledgeCaptureSource | null>(null);
  const [activeView, setActiveView] = useState<Extract<AppSurface, "home" | "reader" | "projects" | "notes" | "tasks">>("home");
  const voiceV2 = useVoiceV2Cartesia(activeView);
  const pendingNavigationRef = useRef<string | null>(null);
  const reader = useReaderController({
    onOpenStart: (documentId) => {
      setActiveView("reader");
      setFilterSettings(DEFAULT_FILTER_SETTINGS);
      setDocumentAudit(null);
      setRecommendedCleanupAppliedByDoc((current) => ({
        ...current,
        [documentId]: false,
      }));
      setCleanupRecommendationDismissedByDoc((current) => ({
        ...current,
        [documentId]: false,
      }));
      setErrorMessage(null);
      setOpenDocumentTool(null);
      setIsAuditing(true);
    },
    onClearActiveDocument: () => {
      setDocumentAudit(null);
      setHighlights([]);
      setOpenDocumentTool(null);
    },
    onError: setErrorMessage,
  });

  const {
    documents,
    setDocuments,
    selectedDocumentId,
    selectedDocument,
    segments,
    setSegments,
    sections,
    setSections,
    activeSection,
    setActiveSection,
    selectedReaderContext,
    setSelectedReaderContext,
    mode: readerMode,
    lastDocument,
    isLoadingDocument: isLoadingSegments,
    setIsLoadingDocument: setIsLoadingSegments,
    openDocument,
    goToLibraryMode,
    continueLastDocument,
    refreshDocuments,
    deleteDocument: deleteReaderDocument,
  } = reader;

  const playback = usePlayback(selectedDocumentId, segments);
  const activeReaderSelection =
    selectedReaderContext?.document_id === selectedDocumentId
      ? selectedReaderContext
      : null;

  // After navigating to a bookmarked document, jump to the target segment once segments load.
  useEffect(() => {
    const segId = pendingNavigationRef.current;
    if (!segId || segments.length === 0) return;
    pendingNavigationRef.current = null;
    playback.selectSegment(segId);
  }, [segments]); // eslint-disable-line react-hooks/exhaustive-deps

  const recommendedCleanupApplied =
    selectedDocumentId !== null &&
    Boolean(recommendedCleanupAppliedByDoc[selectedDocumentId]);
  const cleanupRecommendationDismissed =
    selectedDocumentId !== null &&
    Boolean(cleanupRecommendationDismissedByDoc[selectedDocumentId]);

  // Initial load. In the desktop app, ask the Tauri shell to auto-launch the
  // backend and poll until it answers; in the browser, a single health check.
  useEffect(() => {
    let cancelled = false;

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
        if (!ready) {
          setBackendStatus("error");
          return;
        }
      } else {
        try {
          await getHealth();
        } catch {
          if (!cancelled) setBackendStatus("offline");
          return;
        }
        if (cancelled) return;
      }
      setBackendStatus("connected");
      try {
        await refreshDocuments();
      } catch (error) {
        if (!cancelled) setErrorMessage(messageOf(error));
      }
      getParserStatus().then(setParserStatus).catch(() => {});
      getAssistantStatus().then(setAssistantStatus).catch(() => {});
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshDocuments]);

  // Auto-dismiss success messages; errors stay until the next action.
  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsCommandOpen(true);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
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
          parser === "mistral_ocr"
            ? `Cloud OCR selected — confirm Mistral parsing for section 1 (${imported.page_count} pages total).`
            : imported.import_mode === "large_document"
            ? imported.first_section_status === "ready"
              ? `Large document detected — Advanced prepared section 1 (${imported.page_count} pages, ${imported.total_sections} sections).`
              : `Large document detected — Advanced parsing needs attention for section 1 (${imported.page_count} pages, ${imported.total_sections} sections).`
            : `Imported "${file.name}" with ${imported.parser} — ` +
              `${imported.page_count} pages, ${imported.segment_count} segments.`,
        );
        await openDocument(imported.document_id);
        if (parser === "mistral_ocr") {
          const firstSection = imported.sections?.[0];
          if (firstSection) {
            const estimate = await estimateCloudParse(imported.document_id, {
              scope: "section",
              section_id: firstSection.section_id,
            });
            setCloudParseRequest({
              documentId: imported.document_id,
              scope: "section",
              estimate,
              section: firstSection,
              cropMargins: DEFAULT_OCR_CROP_MARGINS,
              previewPage: estimate.page_start,
            });
          }
        }
      } catch (error) {
        setErrorMessage(messageOf(error));
      } finally {
        setIsUploading(false);
      }
    },
    [openDocument],
  );

  const handleOpenTextImport = useCallback(() => {
    setTextDocumentError(null);
    setTextDocumentModal({ mode: "create", title: "", text: "" });
  }, []);

  const handleOpenTextEdit = useCallback(async () => {
    if (!selectedDocumentId) return;
    setTextDocumentError(null);
    setErrorMessage(null);
    setIsSavingTextDocument(true);
    try {
      const source = await getTextDocumentSource(selectedDocumentId);
      setTextDocumentModal({
        mode: "edit",
        documentId: selectedDocumentId,
        title: source.title,
        text: source.text,
      });
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsSavingTextDocument(false);
    }
  }, [selectedDocumentId]);

  const handleConfirmTextDocument = useCallback(
    async (payload: { title?: string; text: string }) => {
      if (!textDocumentModal) return;
      setIsSavingTextDocument(true);
      setTextDocumentError(null);
      setErrorMessage(null);
      setSuccessMessage(null);
      try {
        const saved =
          textDocumentModal.mode === "edit" && textDocumentModal.documentId
            ? await updateTextDocumentSource(textDocumentModal.documentId, payload)
            : await importTextDocument(payload);
        const docs = await listDocuments();
        setDocuments(docs);
        setTextDocumentModal(null);
        setSuccessMessage(
          textDocumentModal.mode === "edit"
            ? `Updated "${saved.original_filename}".`
            : `Imported "${saved.original_filename}" as pasted text.`,
        );
        await openDocument(saved.document_id);
      } catch (error) {
        setTextDocumentError(messageOf(error));
      } finally {
        setIsSavingTextDocument(false);
      }
    },
    [openDocument, textDocumentModal],
  );

  const handleDeleteDocument = useCallback(async (documentId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const { title } = await deleteReaderDocument(documentId);
      setSuccessMessage(`Removed "${title}" from Zayn.`);
    } catch (error) {
      setErrorMessage(messageOf(error));
    }
  }, [deleteReaderDocument]);

  useEffect(() => {
    if (!selectedDocumentId) {
      setFilterSettings(DEFAULT_FILTER_SETTINGS);
      setDocumentAudit(null);
      setIsAuditing(false);
      return;
    }
    const documentId = selectedDocumentId;
    let cancelled = false;

    async function loadDocumentMetadata() {
      setIsAuditing(true);
      try {
        const filters = await getDocumentFilters(documentId);
        if (!cancelled) {
          setFilterSettings(filters.settings);
          setRecommendedCleanupAppliedByDoc((current) => ({
            ...current,
            [documentId]: isRecommendedCleanupActive(filters.settings),
          }));
        }
      } catch {
        if (!cancelled) setFilterSettings(DEFAULT_FILTER_SETTINGS);
      }

      try {
        const audit = await getDocumentAudit(documentId);
        if (!cancelled) setDocumentAudit(audit);
      } catch {
        // A background audit failure should not break the reader.
      } finally {
        if (!cancelled) setIsAuditing(false);
      }
    }

    void loadDocumentMetadata();
    return () => {
      cancelled = true;
    };
  }, [selectedDocumentId]);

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
        setSuccessMessage(`Document reprocessed with ${parser}.`);
        await openDocument(selectedDocumentId);
      } catch (error) {
        setErrorMessage(messageOf(error));
      } finally {
        setIsReprocessing(false);
      }
    },
    [selectedDocumentId, openDocument],
  );

  const handleSetupDocling = useCallback(async () => {
    setIsSettingUpDocling(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const status = await setupDoclingWorker();
      setParserStatus(status);
      if (status.docling.available) {
        setSuccessMessage("Advanced parser is ready.");
      } else {
        setErrorMessage(status.docling.reason ?? "Docling setup did not complete.");
      }
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsSettingUpDocling(false);
    }
  }, []);

  const handleFilterSettingsChange = useCallback(
    (nextSettings: FilterSettings) => {
      setFilterSettings(nextSettings);
      if (!selectedDocumentId) return;
      const recommended = recommendedCleanupSettings(filterSettings);
      if (!sameSettings(nextSettings, recommended)) {
        setRecommendedCleanupAppliedByDoc((current) => ({
          ...current,
          [selectedDocumentId]: false,
        }));
        setCleanupRecommendationDismissedByDoc((current) => ({
          ...current,
          [selectedDocumentId]: false,
        }));
      }
    },
    [filterSettings, selectedDocumentId],
  );

  const applyFilters = useCallback(async (overrideSettings?: FilterSettings) => {
    if (!selectedDocumentId) return false;
    const settingsToApply = overrideSettings ?? filterSettings;
    setIsApplyingFilters(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result = await applyDocumentFilters(
        selectedDocumentId,
        settingsToApply,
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
      return true;
    } catch (error) {
      setErrorMessage(messageOf(error));
      return false;
    } finally {
      setIsApplyingFilters(false);
    }
  }, [selectedDocumentId, filterSettings]);

  const loadSection = useCallback(async (section: DocumentSection) => {
    if (!selectedDocumentId) return;
    setIsLoadingSegments(true);
    setErrorMessage(null);
    try {
      let result = await getSectionSegments(selectedDocumentId, section.section_id);
      if (section.status !== "ready") {
        const parsed = await parseDocumentSection(selectedDocumentId, section.section_id);
        result = { document_id: selectedDocumentId, segments: parsed.segments, section: parsed.section };
      }
      setSegments(result.segments);
      setActiveSection(result.section ?? section);
      const docs = await listDocuments();
      setDocuments(docs);
      const updated = docs.find((doc) => doc.document_id === selectedDocumentId);
      setSections(updated?.sections ?? result.sections ?? sections);
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsLoadingSegments(false);
    }
  }, [selectedDocumentId, sections]);

  const prepareSection = useCallback(async (section: DocumentSection) => {
    if (!selectedDocumentId) return;
    setIsLoadingSegments(true);
    setErrorMessage(null);
    try {
      const parsed = await parseDocumentSection(selectedDocumentId, section.section_id);
      setSegments(parsed.segments);
      setActiveSection(parsed.section);
      const docs = await listDocuments();
      setDocuments(docs);
      const updated = docs.find((doc) => doc.document_id === selectedDocumentId);
      setSections(updated?.sections ?? sections.map((item) => item.section_id === parsed.section.section_id ? parsed.section : item));
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsLoadingSegments(false);
    }
  }, [selectedDocumentId, sections]);

  const prepareFull = useCallback(async () => {
    if (!selectedDocumentId) return;
    setIsLoadingSegments(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result = await prepareFullDocument(selectedDocumentId, "pymupdf");
      const docs = await listDocuments();
      setDocuments(docs);
      const updated = docs.find((doc) => doc.document_id === selectedDocumentId);
      setSections(updated?.sections ?? result.sections);
      const readyActive = (updated?.sections ?? result.sections).find(
        (section) => section.section_id === activeSection?.section_id && section.status === "ready",
      ) ?? (updated?.sections ?? result.sections).find((section) => section.status === "ready");
      if (readyActive) {
        const sectionSegments = await getSectionSegments(selectedDocumentId, readyActive.section_id);
        setSegments(sectionSegments.segments);
        setActiveSection(sectionSegments.section ?? readyActive);
      }
      setSuccessMessage(
        result.status === "ok"
          ? `Prepared full document — ${result.coverage.parsed_page_count}/${result.coverage.page_count} pages indexed.`
          : `Prepared ${result.parsed_count} sections; ${result.failed_count} still need attention.`,
      );
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsLoadingSegments(false);
    }
  }, [selectedDocumentId, activeSection]);

  const requestMistralSectionParse = useCallback(async () => {
    if (!selectedDocumentId || !activeSection) {
      setErrorMessage("Choose a large-document section before using Mistral OCR.");
      return;
    }
    setErrorMessage(null);
    try {
      const estimate = await estimateCloudParse(selectedDocumentId, {
        scope: "section",
        section_id: activeSection.section_id,
      });
      setCloudParseRequest({
        documentId: selectedDocumentId,
        scope: "section",
        estimate,
        section: activeSection,
        cropMargins: activeSection.ocr_crop_margins ?? DEFAULT_OCR_CROP_MARGINS,
        previewPage: estimate.page_start,
      });
    } catch (error) {
      setErrorMessage(messageOf(error));
    }
  }, [selectedDocumentId, activeSection]);

  const requestMistralFullDocumentParse = useCallback(async () => {
    if (!selectedDocumentId || sections.length === 0) {
      setErrorMessage("Mistral full-document parsing is available for sectioned documents.");
      return;
    }
    setErrorMessage(null);
    try {
      const estimate = await estimateCloudParse(selectedDocumentId, {
        scope: "full_document",
      });
      setCloudParseRequest({
        documentId: selectedDocumentId,
        scope: "full_document",
        estimate,
        section: null,
        cropMargins: DEFAULT_OCR_CROP_MARGINS,
        previewPage: estimate.page_start,
      });
    } catch (error) {
      setErrorMessage(messageOf(error));
    }
  }, [selectedDocumentId, sections.length]);

  const runConfirmedMistralParse = useCallback(async () => {
    if (!cloudParseRequest) return;
    const targetDocumentId = cloudParseRequest.documentId;
    setIsCloudParsing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const targets =
        cloudParseRequest.scope === "section"
          ? [cloudParseRequest.section].filter(Boolean) as DocumentSection[]
          : sections;
      if (targets.length === 0) {
        throw new Error("No sections are available for cloud parsing.");
      }

      let latest: Awaited<ReturnType<typeof parseDocumentSection>> | null = null;
      for (const section of targets) {
        latest = await parseDocumentSection(
          targetDocumentId,
          section.section_id,
          "mistral_ocr",
          true,
          cloudParseRequest.cropMargins,
        );
      }

      if (latest) {
        setSegments(latest.segments);
        setActiveSection(latest.section);
      }
      const docs = await listDocuments();
      setDocuments(docs);
      const updated = docs.find((doc) => doc.document_id === targetDocumentId);
      setSections(updated?.sections ?? sections);
      const pages = cloudParseRequest.estimate.pages;
      setSuccessMessage(
        `Mistral OCR finished for ${pages} page${pages === 1 ? "" : "s"}.`,
      );
      setCloudParseRequest(null);
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsCloudParsing(false);
    }
  }, [cloudParseRequest, sections]);

  const updateCloudParseMargin = useCallback((key: keyof OcrCropMargins, value: number) => {
    setCloudParseRequest((current) => {
      if (!current) return current;
      const nextValue = Number.isFinite(value) ? Math.min(45, Math.max(0, value)) : 0;
      return {
        ...current,
        cropMargins: {
          ...current.cropMargins,
          [key]: nextValue,
        },
      };
    });
  }, []);

  const moveCloudPreviewPage = useCallback((direction: -1 | 1) => {
    setCloudParseRequest((current) => {
      if (!current) return current;
      const start = current.estimate.page_start;
      const end = current.estimate.page_end;
      const next = Math.min(end, Math.max(start, current.previewPage + direction));
      return { ...current, previewPage: next };
    });
  }, []);

  const applyRecommendedCleanup = useCallback(async () => {
    if (!selectedDocumentId) return;
    const recommended = recommendedCleanupSettings(filterSettings);
    const applied = await applyFilters(recommended);
    if (applied) {
      setRecommendedCleanupAppliedByDoc((current) => ({
        ...current,
        [selectedDocumentId]: true,
      }));
      setCleanupRecommendationDismissedByDoc((current) => ({
        ...current,
        [selectedDocumentId]: false,
      }));
    }
  }, [applyFilters, filterSettings, selectedDocumentId]);

  const dismissCleanupRecommendation = useCallback(() => {
    if (!selectedDocumentId) return;
    setCleanupRecommendationDismissedByDoc((current) => ({
      ...current,
      [selectedDocumentId]: true,
    }));
  }, [selectedDocumentId]);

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

  const closeDocumentTool = () => setOpenDocumentTool(null);

  const openTasksSurface = () => {
    setOpenDocumentTool(null);
    setActiveView("tasks");
  };

  const openReaderLibrary = () => {
    goToLibraryMode();
    setActiveView("reader");
  };

  const openMissListNotebook = () => {
    setNotebookTab("miss_list");
    setOpenDocumentTool("notebook");
  };

  const openSettingsTarget = (target?: SettingsTarget) => {
    setSettingsTarget(target ?? null);
    setIsSettingsOpen(true);
  };

  const handleAskZaynDocumentAction = async (question: string): Promise<string> => {
    if (!selectedDocumentId) {
      throw new Error("Open a document before asking Zayn to use document context.");
    }
    const result = await askDocument(selectedDocumentId, {
      mode: "ask",
      question,
      active_segment_id: playback.activeSegmentId ?? undefined,
      selected_context: activeReaderSelection ?? undefined,
    });
    return result.answer;
  };

  const activeSurface: AppSurface = isSettingsOpen
    ? "settings"
    : isBookmarkLibraryOpen
      ? "bookmarks"
      : isCommandOpen
        ? "command"
        : openDocumentTool === "notebook" && notebookTab === "tasks"
          ? "tasks"
          : openDocumentTool === "notebook" && notebookTab === "notes"
            ? "notes"
            : activeView;
  const handleDocumentsChanged = useCallback(async () => {
    await refreshDocuments();
  }, [refreshDocuments]);

  const handleNavigateToSurface = useCallback((surface: Extract<AppSurface, "home" | "reader" | "projects" | "notes" | "tasks">) => {
    if (surface === "home") setActiveView("home");
    if (surface === "reader") openReaderLibrary();
    if (surface === "projects") setActiveView("projects");
    if (surface === "notes") setActiveView("notes");
    if (surface === "tasks") openTasksSurface();
  }, [openReaderLibrary, openTasksSurface]);

  const showPlaybackBar = shouldShowPlaybackBar(activeSurface, playback, readerMode);
  const showCompanion = shouldShowCompanion();
  const readerFocusShell =
    activeView === "reader" &&
    (readerMode === "reading" || readerMode === "study");

  const handleOpenBriefing = useCallback(() => setIsBriefingOpen(true), []);

  return (
    <div className={`app-shell${readerFocusShell ? " app-shell--focus-reader" : ""}`}>
      <Sidebar
        activeSurface={activeSurface}
        backendStatus={backendStatus}
        compact={readerFocusShell}
        onOpenHome={() => handleNavigateToSurface("home")}
        onOpenReader={() => handleNavigateToSurface("reader")}
        onOpenSettings={() => openSettingsTarget()}
        onOpenProjects={() => handleNavigateToSurface("projects")}
        onOpenNotes={() => handleNavigateToSurface("notes")}
        onOpenTasks={() => handleNavigateToSurface("tasks")}
      />
      {activeView === "home" ? (
        <HomeCommandCenter
          backendStatus={backendStatus}
          documents={documents}
          segments={segments}
          selectedDocument={selectedDocument}
          selectedReaderContext={activeReaderSelection}
          activeProject={activeProject}
          playback={playback}
          assistantStatus={assistantStatus}
          onOpenReader={() => handleNavigateToSurface("reader")}
          onOpenDocument={openDocument}
          onOpenProjects={() => handleNavigateToSurface("projects")}
          onOpenNotes={() => handleNavigateToSurface("notes")}
          onOpenTasks={() => handleNavigateToSurface("tasks")}
          onOpenSettings={openSettingsTarget}
          onOpenCommand={() => setIsCommandOpen(true)}
          onOpenBookmarks={() => setIsBookmarkLibraryOpen(true)}
          onOpenBriefing={handleOpenBriefing}
          onOpenZayn={() => handleNavigateToSurface("reader")}
          onImportText={handleOpenTextImport}
          onAskDocumentAction={handleAskZaynDocumentAction}
          onTalkStart={voiceV2.start}
          onTalkStop={voiceV2.stop}
          isRecording={voiceV2.isRecording}
          isTranscribing={voiceV2.isTranscribing}
          voiceV2={voiceV2}
          onPrepareKnowledgeCapture={setPendingKnowledgeCapture}
        />
      ) : activeView === "projects" ? (
        <ProjectsWorkspace
          parserStatus={parserStatus}
          onDocumentsChanged={handleDocumentsChanged}
          onActiveProjectChange={setActiveProject}
          onProjectSaved={(project: ZaynProject) => {
            setActiveProject(project.status === "active" ? project : null);
            setSuccessMessage(`Project saved: ${project.title}.`);
          }}
        />
      ) : activeView === "notes" ? (
        <NotesWorkspace
          pendingCapture={pendingKnowledgeCapture}
          onClearPendingCapture={() => setPendingKnowledgeCapture(null)}
          onOpenReader={() => handleNavigateToSurface("reader")}
          onOpenProjects={() => handleNavigateToSurface("projects")}
          onOpenSettings={() => openSettingsTarget("obsidian")}
        />
      ) : activeView === "tasks" ? (
        <TasksWorkspace
          backendStatus={backendStatus}
          onOpenBriefing={handleOpenBriefing}
        />
      ) : (
        <ReaderWorkspace
          backendStatus={backendStatus}
          documents={documents}
          readerMode={readerMode}
          selectedDocument={selectedDocument}
          selectedDocumentId={selectedDocumentId}
          lastDocument={lastDocument}
          selectedReaderContext={activeReaderSelection}
          isUploading={isUploading}
          parserStatus={parserStatus}
          playback={playback}
          onUpload={handleUpload}
          onImportText={handleOpenTextImport}
          onSelectDocument={openDocument}
          onContinueLastDocument={continueLastDocument}
          onBackToLibrary={goToLibraryMode}
          onDeleteDocument={handleDeleteDocument}
          onOpenBookmarks={() => setIsBookmarkLibraryOpen(true)}
          onOpenReadingSetup={() => setOpenDocumentTool("reading_setup")}
          onAskZaynDocumentAction={(question) => handleAskZaynDocumentAction(question)}
        >
          <ReaderView
            document={selectedDocument}
            segments={segments}
            sections={sections}
            activeSection={activeSection}
            activeSegmentId={playback.activeSegmentId}
            isPlaying={playback.isPlaying}
            isLoadingSegments={isLoadingSegments}
            backendStatus={backendStatus}
            onSelectSegment={playback.selectSegment}
            highlights={highlights}
            onOpenReadingSetup={() => setOpenDocumentTool("reading_setup")}
            onOpenNotebook={() => {
              setNotebookTab("search");
              setOpenDocumentTool("notebook");
            }}
            onEditTextDocument={handleOpenTextEdit}
            onLoadSection={loadSection}
            onPrepareSection={prepareSection}
            onPrepareFull={prepareFull}
            onSelectionChange={setSelectedReaderContext}
            onBookmarkSegment={(seg) => {
              if (!selectedDocument) return;
              setBookmarkSaveTarget({ segment: seg, document: selectedDocument });
            }}
          />
        </ReaderWorkspace>
      )}
      {showCompanion && (
        <CompanionShell
          activeSurface={activeSurface}
          document={selectedDocument}
          selectedContext={activeReaderSelection}
          activeProject={activeProject}
          activeSegmentId={playback.activeSegmentId}
          segments={segments}
          playback={playback}
          assistantStatus={assistantStatus}
          workspaceOpen={false}
          settings={settings}
          wakeStatus={wakeStatus}
          wakePresence={wakePresence}
          voiceV2={voiceV2}
          studyMode={studyMode}
          navigateToSurface={handleNavigateToSurface}
          openSettingsSection={openSettingsTarget}
          openTextImport={handleOpenTextImport}
          openBriefing={handleOpenBriefing}
          askDocumentAction={handleAskZaynDocumentAction}
          onPrepareKnowledgeCapture={setPendingKnowledgeCapture}
        />
      )}
      {showPlaybackBar && (
        <PlaybackBar
          playback={playback}
          document={selectedDocument}
          isLoadingDocument={isLoadingSegments}
        />
      )}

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

      {textDocumentModal && (
        <TextDocumentModal
          mode={textDocumentModal.mode}
          initialTitle={textDocumentModal.title}
          initialText={textDocumentModal.text}
          isSaving={isSavingTextDocument}
          error={textDocumentError}
          onCancel={() => {
            if (!isSavingTextDocument) {
              setTextDocumentModal(null);
              setTextDocumentError(null);
            }
          }}
          onConfirm={handleConfirmTextDocument}
        />
      )}

      {isSettingsOpen && (
        <AppSettingsModal
          isOpen={isSettingsOpen}
          targetSection={settingsTarget}
          latestTtsDiagnostic={playback.latestTtsDiagnostic}
          ttsDiagnosticsHistory={playback.ttsDiagnosticsHistory}
          wakePresence={{
            diagnostics: wakePresence.diagnostics,
            setupStatus: wakePresence.setupStatus,
          }}
          onSimulateWake={() => {
            // Simulated wake focus flow handled in CompanionShell 
            // if we pass down detection event, or just show window here.
            showMainWindow().catch(console.error);
          }}
          onClose={() => {
            setIsSettingsOpen(false);
            setSettingsTarget(null);
            // Refresh settings to propagate changes to hooks (e.g. useVoicePresenceSpeech)
            getSettings().then(setSettings).catch(console.error);
            getParserStatus().then(setParserStatus).catch(() => {});
            getAssistantStatus().then(setAssistantStatus).catch(() => {});
          }}
        />
      )}

      {isBriefingOpen && (
        <BriefingModal onClose={() => setIsBriefingOpen(false)} />
      )}

      {isCommandOpen && (
        <CommandModal
          documentId={selectedDocumentId}
          onClose={() => setIsCommandOpen(false)}
          onOpenBriefing={() => {
            setIsCommandOpen(false);
            setIsBriefingOpen(true);
          }}
          onOpenTasks={() => {
            setIsCommandOpen(false);
            openTasksSurface();
          }}
          onOpenMissList={() => {
            setIsCommandOpen(false);
            openMissListNotebook();
          }}
          onOpenZayn={() => {
            setIsCommandOpen(false);
            openReaderLibrary();
          }}
          onContinueRecentDocument={() => {
            setIsCommandOpen(false);
            const recent = documents[0]?.document_id;
            if (recent) void openDocument(recent);
          }}
          onOpenSettings={() => {
            setIsCommandOpen(false);
            openSettingsTarget();
          }}
        />
      )}

      {cloudParseRequest && (
        <div className="modal-scrim" role="presentation">
          <section
            className="modal cloud-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Mistral OCR parsing"
          >
            <header className="modal-head">
              <div>
                <div className="modal-title">Preview Mistral OCR margins</div>
                <div className="document-tool-subtitle">
                  Crop headers, page numbers, and footer noise before cloud OCR.
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close"
                onClick={() => setCloudParseRequest(null)}
                disabled={isCloudParsing}
              >
                ×
              </button>
            </header>
            <div className="modal-body">
              <div className="ocr-preview-layout">
                <div className="ocr-preview-controls">
                  <div className="parser-note">
                    <strong>
                      {cloudParseRequest.scope === "full_document"
                        ? "Full document"
                        : `Pages ${cloudParseRequest.estimate.page_start}-${cloudParseRequest.estimate.page_end}`}
                    </strong>
                    <span>
                      {cloudParseRequest.estimate.pages} page
                      {cloudParseRequest.estimate.pages === 1 ? "" : "s"} · estimated cost $
                      {cloudParseRequest.estimate.estimated_cost_usd.toFixed(4)}
                    </span>
                    <span>
                      Text outside the red margin box will be removed before
                      Mistral OCR sees the page.
                    </span>
                  </div>
                  <div className="ocr-margin-grid">
                    {(["top", "bottom", "left", "right"] as Array<keyof OcrCropMargins>).map((key) => (
                      <label className="ocr-margin-field" key={key}>
                        <span>{key[0].toUpperCase() + key.slice(1)}</span>
                        <input
                          type="number"
                          min={0}
                          max={45}
                          step={1}
                          value={cloudParseRequest.cropMargins[key]}
                          onChange={(event) =>
                            updateCloudParseMargin(key, Number(event.target.value))}
                          disabled={isCloudParsing}
                        />
                        <small>%</small>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="ocr-page-preview">
                  <div className="ocr-page-frame">
                    <img
                      src={documentPagePreviewUrl(
                        cloudParseRequest.documentId,
                        cloudParseRequest.previewPage,
                      )}
                      alt={`PDF page ${cloudParseRequest.previewPage}`}
                    />
                    <div
                      className="ocr-margin-box"
                      style={{
                        top: `${cloudParseRequest.cropMargins.top}%`,
                        bottom: `${cloudParseRequest.cropMargins.bottom}%`,
                        left: `${cloudParseRequest.cropMargins.left}%`,
                        right: `${cloudParseRequest.cropMargins.right}%`,
                      }}
                    />
                  </div>
                  <div className="ocr-page-nav">
                    <button
                      type="button"
                      className="reader-tool-btn"
                      onClick={() => moveCloudPreviewPage(-1)}
                      disabled={isCloudParsing || cloudParseRequest.previewPage <= cloudParseRequest.estimate.page_start}
                    >
                      Previous
                    </button>
                    <span>
                      Page {cloudParseRequest.previewPage} / {cloudParseRequest.estimate.page_end}
                    </span>
                    <button
                      type="button"
                      className="reader-tool-btn"
                      onClick={() => moveCloudPreviewPage(1)}
                      disabled={isCloudParsing || cloudParseRequest.previewPage >= cloudParseRequest.estimate.page_end}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setCloudParseRequest(null)}
                  disabled={isCloudParsing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={runConfirmedMistralParse}
                  disabled={isCloudParsing}
                >
                  {isCloudParsing ? "Parsing…" : "Approve margins & OCR"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {isBookmarkLibraryOpen && (
        <BookmarkLibrary
          onClose={() => setIsBookmarkLibraryOpen(false)}
          onNavigate={(documentId, segmentId) => {
            if (selectedDocumentId === documentId) {
              playback.selectSegment(segmentId);
            } else {
              pendingNavigationRef.current = segmentId;
              void openDocument(documentId);
            }
          }}
        />
      )}

      {bookmarkSaveTarget && (
        <BookmarkSaveModal
          segment={bookmarkSaveTarget.segment}
          document={bookmarkSaveTarget.document}
          onClose={() => setBookmarkSaveTarget(null)}
          onSaved={(_bm: Bookmark) => {
            setSuccessMessage("Bookmark saved.");
          }}
          onDeleted={() => {
            setSuccessMessage("Bookmark removed.");
          }}
        />
      )}

      {openDocumentTool &&
        (selectedDocumentId || openDocumentTool === "notebook") && (
        <div className="modal-scrim" role="presentation">
          <section
            className={`modal document-tool-modal document-tool-${openDocumentTool}`}
            role="dialog"
            aria-modal="true"
            aria-label={DOCUMENT_TOOL_TITLES[openDocumentTool]}
          >
            <header className="modal-head">
              <div>
                <div className="modal-title">
                  {DOCUMENT_TOOL_TITLES[openDocumentTool]}
                </div>
                {selectedDocument && (
                  <div className="document-tool-subtitle">
                    {selectedDocument.original_filename}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close"
                onClick={closeDocumentTool}
              >
                ×
              </button>
            </header>
            <div className="modal-body document-tool-body">
              {openDocumentTool === "reading_setup" && selectedDocumentId && (
                <SettingsPanel
                  settings={filterSettings}
                  onSettingsChange={handleFilterSettingsChange}
                  onApply={() => applyFilters()}
                  onApplyRecommended={applyRecommendedCleanup}
                  onDismissRecommendation={dismissCleanupRecommendation}
                  isApplying={isApplyingFilters}
                  recommendedCleanupApplied={recommendedCleanupApplied}
                  recommendationDismissed={cleanupRecommendationDismissed}
                  documentAudit={documentAudit}
                  isAuditing={isAuditing}
                  parserStatus={parserStatus}
                  document={selectedDocument}
                  activeSection={activeSection}
                  onReprocess={handleReprocess}
                  isReprocessing={isReprocessing}
                  onSetupDocling={handleSetupDocling}
                  isSettingUpDocling={isSettingUpDocling}
                  onCloudParseCurrentSection={requestMistralSectionParse}
                  onCloudParseFullDocument={requestMistralFullDocumentParse}
                  isCloudParsing={isCloudParsing}
                />
              )}
              {openDocumentTool === "notebook" && (
                <NotebookPanel
                  documentId={selectedDocumentId}
                  activeSegmentId={playback.activeSegmentId}
                  activeTab={notebookTab}
                  highlights={highlights}
                  onTabChange={setNotebookTab}
                  onHighlightsChange={setHighlights}
                  onSelectSearchResult={(segmentId) => {
                    playback.selectSegment(segmentId);
                    closeDocumentTool();
                  }}
                />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
