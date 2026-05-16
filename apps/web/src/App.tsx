import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getDocumentSegments,
  getHealth,
  importDocument,
  listDocuments,
} from "./api/client";
import { messageOf } from "./format";
import type { BackendStatus, DocumentSummary, Segment } from "./types";
import { Sidebar } from "./components/Sidebar";
import { ReaderView } from "./components/ReaderView";
import { SettingsPanel } from "./components/SettingsPanel";
import { PlaybackBar } from "./components/PlaybackBar";

export default function App() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null,
  );
  const [segments, setSegments] = useState<Segment[]>([]);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSegments, setIsLoadingSegments] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedDocument = useMemo(
    () =>
      documents.find((doc) => doc.document_id === selectedDocumentId) ?? null,
    [documents, selectedDocumentId],
  );

  // Initial load: probe the backend, then fetch the document library.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getHealth();
      } catch {
        if (!cancelled) setBackendStatus("offline");
        return;
      }
      if (cancelled) return;
      setBackendStatus("connected");
      try {
        const docs = await listDocuments();
        if (!cancelled) setDocuments(docs);
      } catch (error) {
        if (!cancelled) setErrorMessage(messageOf(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-dismiss success messages; errors stay until the next action.
  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  const openDocument = useCallback(async (documentId: string) => {
    setSelectedDocumentId(documentId);
    setActiveSegmentId(null);
    setSegments([]);
    setErrorMessage(null);
    setIsLoadingSegments(true);
    try {
      const result = await getDocumentSegments(documentId);
      setSegments(result.segments);
    } catch (error) {
      setErrorMessage(messageOf(error));
    } finally {
      setIsLoadingSegments(false);
    }
  }, []);

  const handleUpload = useCallback(
    async (file: File) => {
      setIsUploading(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      try {
        const imported = await importDocument(file);
        const docs = await listDocuments();
        setDocuments(docs);
        setSuccessMessage(
          `Imported "${file.name}" — ${imported.page_count} pages, ${imported.segment_count} segments.`,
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

  const toast = errorMessage
    ? { kind: "error" as const, text: errorMessage }
    : successMessage
      ? { kind: "success" as const, text: successMessage }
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
      />
      <ReaderView
        document={selectedDocument}
        segments={segments}
        activeSegmentId={activeSegmentId}
        isLoadingSegments={isLoadingSegments}
        backendStatus={backendStatus}
        onSelectSegment={setActiveSegmentId}
      />
      <SettingsPanel />
      <PlaybackBar />

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          <span>{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss"
            onClick={() => {
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
