import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteDocument as deleteDocumentRequest,
  getDocumentSegments,
  listDocuments,
} from "../api/client";
import { messageOf } from "../format";
import type {
  DocumentSection,
  DocumentSummary,
  ReaderSelection,
  Segment,
} from "../types";

export type ReaderMode = "library" | "reading" | "study";

export type ReaderTool =
  | "library"
  | "import"
  | "passage"
  | "audio"
  | "notes"
  | "more"
  | null;

export interface ReaderContext {
  mode: ReaderMode;
  activeDocumentId: string | null;
  activeDocumentTitle: string | null;
  hasActiveDocument: boolean;
  hasSegments: boolean;
  selectedPassageText: string | null;
  selectedPassageSource: string | null;
  activeSegmentText: string | null;
}

interface UseReaderControllerOptions {
  onOpenStart?: (documentId: string) => void;
  onClearActiveDocument?: () => void;
  onError?: (message: string) => void;
}

export function useReaderController({
  onOpenStart,
  onClearActiveDocument,
  onError,
}: UseReaderControllerOptions = {}) {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [lastDocumentId, setLastDocumentId] = useState<string | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [sections, setSections] = useState<DocumentSection[]>([]);
  const [activeSection, setActiveSection] =
    useState<DocumentSection | null>(null);
  const [selectedPassage, setSelectedPassage] =
    useState<ReaderSelection | null>(null);
  const [mode, setMode] = useState<ReaderMode>("library");
  const [activeTool, setActiveTool] = useState<ReaderTool>(null);
  const [isLoadingDocument, setIsLoadingDocument] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeDocument = useMemo(
    () =>
      documents.find((document) => document.document_id === activeDocumentId) ??
      null,
    [documents, activeDocumentId],
  );

  const lastDocument = useMemo(
    () =>
      documents.find((document) => document.document_id === lastDocumentId) ??
      null,
    [documents, lastDocumentId],
  );

  useEffect(() => {
    if (!activeDocumentId || documents.length === 0) return;
    if (documents.some((document) => document.document_id === activeDocumentId)) {
      return;
    }
    setActiveDocumentId(null);
    setMode("library");
    setSegments([]);
    setSections([]);
    setActiveSection(null);
    setSelectedPassage(null);
  }, [activeDocumentId, documents]);

  useEffect(() => {
    if (!selectedPassage || selectedPassage.document_id === activeDocumentId) {
      return;
    }
    setSelectedPassage(null);
  }, [activeDocumentId, selectedPassage]);

  const refreshDocuments = useCallback(async () => {
    const docs = await listDocuments();
    setDocuments(docs);
    return docs;
  }, []);

  const goToLibraryMode = useCallback(() => {
    setActiveDocumentId(null);
    setMode("library");
    setSegments([]);
    setSections([]);
    setActiveSection(null);
    setSelectedPassage(null);
    setActiveTool(null);
    setError(null);
    onClearActiveDocument?.();
  }, [onClearActiveDocument]);

  const clearActiveDocument = goToLibraryMode;

  const openDocument = useCallback(
    async (
      documentId: string,
      _options: { explicit?: boolean } = { explicit: true },
    ) => {
      setLastDocumentId(documentId);
      setActiveDocumentId(documentId);
      setMode("reading");
      setSegments([]);
      setSections([]);
      setActiveSection(null);
      setSelectedPassage(null);
      setActiveTool(null);
      setError(null);
      onOpenStart?.(documentId);
      setIsLoadingDocument(true);
      try {
        const result = await getDocumentSegments(documentId);
        setSegments(result.segments);
        setSections(result.sections ?? []);
        setActiveSection(result.section ?? null);
      } catch (caught) {
        const message = messageOf(caught);
        setError(message);
        onError?.(message);
      } finally {
        setIsLoadingDocument(false);
      }
    },
    [onError, onOpenStart],
  );

  const continueLastDocument = useCallback(async () => {
    if (!lastDocumentId || !lastDocument) return;
    await openDocument(lastDocumentId);
  }, [lastDocument, lastDocumentId, openDocument]);

  const deleteDocument = useCallback(
    async (documentId: string) => {
      const document = documents.find((item) => item.document_id === documentId);
      const title = document?.original_filename ?? "this document";
      await deleteDocumentRequest(documentId);
      setDocuments((current) =>
        current.filter((item) => item.document_id !== documentId),
      );
      if (lastDocumentId === documentId) {
        setLastDocumentId(null);
      }
      if (activeDocumentId === documentId) {
        clearActiveDocument();
      }
      return { title };
    },
    [activeDocumentId, clearActiveDocument, documents, lastDocumentId],
  );

  const clearSelectedPassage = useCallback(() => {
    setSelectedPassage(null);
  }, []);

  const readerContext: ReaderContext = useMemo(
    () => ({
      mode,
      activeDocumentId,
      activeDocumentTitle: activeDocument?.original_filename ?? null,
      hasActiveDocument: Boolean(activeDocument),
      hasSegments: segments.length > 0,
      selectedPassageText:
        selectedPassage?.document_id === activeDocumentId
          ? selectedPassage.text
          : null,
      selectedPassageSource:
        selectedPassage?.document_id === activeDocumentId
          ? selectedPassage.source_label
          : null,
      activeSegmentText: null,
    }),
    [activeDocument, activeDocumentId, mode, segments.length, selectedPassage],
  );

  return {
    documents,
    setDocuments,
    activeDocumentId,
    activeDocument,
    selectedDocumentId: activeDocumentId,
    selectedDocument: activeDocument,
    lastDocumentId,
    lastDocument,
    segments,
    setSegments,
    sections,
    setSections,
    activeSection,
    setActiveSection,
    selectedPassage,
    selectedReaderContext: selectedPassage,
    setSelectedPassage,
    setSelectedReaderContext: setSelectedPassage,
    mode,
    setMode,
    activeTool,
    setActiveTool,
    isLoadingDocument,
    setIsLoadingDocument,
    error,
    readerContext,
    openDocument,
    clearActiveDocument,
    goToLibraryMode,
    continueLastDocument,
    clearSelectedPassage,
    refreshDocuments,
    deleteDocument,
  };
}
