// The left Library rail — brand, backend status, import, and the document
// library. The calm dark "home base" the rest of the app orbits.

import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type {
  BackendStatus,
  DocumentSummary,
  ParserChoice,
  ParserStatusResponse,
} from "../types";
import { prettyTitle } from "../format";
import zaynLogo from "../assets/zayn-logo.png";

const STATUS_LABEL: Record<BackendStatus, string> = {
  checking: "Connecting…",
  starting: "Starting backend…",
  connected: "Connected",
  offline: "Offline",
  error: "Backend failed to start",
};

const OCR_OPTIONS: { value: ParserChoice; label: string }[] = [
  { value: "pymupdf", label: "Fast Local · PyMuPDF" },
  { value: "auto", label: "Advanced · Auto" },
  { value: "mistral_ocr", label: "Cloud Advanced · Mistral OCR" },
];

interface SidebarProps {
  backendStatus: BackendStatus;
  documents: DocumentSummary[];
  selectedDocumentId: string | null;
  isUploading: boolean;
  parserStatus: ParserStatusResponse | null;
  onSelectDocument: (documentId: string) => void;
  onUpload: (file: File, parser: ParserChoice) => void;
  onDeleteDocument: (documentId: string) => void;
  onOpenSettings: () => void;
  onOpenBriefing: () => void;
  onOpenCommand: () => void;
  onOpenBookmarks: () => void;
}

export function Sidebar({
  backendStatus,
  documents,
  selectedDocumentId,
  isUploading,
  parserStatus,
  onSelectDocument,
  onUpload,
  onDeleteDocument,
  onOpenSettings,
  onOpenBriefing,
  onOpenCommand,
  onOpenBookmarks,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ocrMode, setOcrMode] = useState<ParserChoice>("auto");
  const [pendingDeleteDocumentId, setPendingDeleteDocumentId] = useState<string | null>(null);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onUpload(file, ocrMode);
    event.target.value = "";
  }

  const uploadDisabled = isUploading || backendStatus !== "connected";
  const mistralAvailable = parserStatus?.mistral_ocr.available ?? false;

  return (
    <aside className="rail">
      <div className="rail-top">
        <div className="brand">
          <img className="brand-logo" src={zaynLogo} alt="Zayn" />
          <div>
            <h1 className="brand-name">Zayn</h1>
            <p className="brand-sub">Reading &amp; study companion</p>
          </div>
        </div>

        <div className="rail-statusline">
          <div
            className={`status status-${backendStatus}`}
            role="status"
            aria-live="polite"
          >
            <span className="status-dot" aria-hidden="true" />
            <span>{STATUS_LABEL[backendStatus]}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
          >
            ⚙
          </button>
        </div>

        <div className="import-block">
          <button
            type="button"
            className="btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadDisabled}
          >
            {isUploading ? "Importing…" : "Import PDF"}
          </button>
          <div className="parser-pick">
            <span className="parser-pick-label">OCR</span>
            <select
              className="rail-select"
              value={ocrMode}
              onChange={(event) =>
                setOcrMode(event.target.value as ParserChoice)}
              disabled={uploadDisabled}
              aria-label="OCR mode"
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
          </div>
          {!mistralAvailable && ocrMode === "mistral_ocr" && (
            <p className="rail-hint">Add and enable Mistral OCR in Settings.</p>
          )}
        </div>

        <div className="rail-assistant-actions" aria-label="Zayn assistant tools">
          <button type="button" className="rail-action-btn" onClick={onOpenBriefing}>
            <span>Morning Briefing</span>
            <small>Orient the day</small>
          </button>
          <button type="button" className="rail-action-btn" onClick={onOpenCommand}>
            <span>Command</span>
            <small>Search notes · tasks</small>
          </button>
          <button type="button" className="rail-action-btn" onClick={onOpenBookmarks}>
            <span>Bookmarks</span>
            <small>Saved passages · folders</small>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={handleFileChange}
        />
      </div>

      <div className="library">
        <div className="library-head">
          <span>Library</span>
          <span className="library-count">{documents.length}</span>
        </div>

        {documents.length === 0 ? (
          <p className="empty-mini">
            No documents yet. Import a PDF to begin reading.
          </p>
        ) : (
          <div className="library-scroll">
            {documents.map((doc) => {
              const isActive = doc.document_id === selectedDocumentId;
              const isConfirmingDelete = pendingDeleteDocumentId === doc.document_id;
              return (
                <div
                  key={doc.document_id}
                  className={`doc-item${isActive ? " active" : ""}${isConfirmingDelete ? " confirming-delete" : ""}`}
                >
                  <button
                    type="button"
                    className="doc-open"
                    onClick={() => {
                      setPendingDeleteDocumentId(null);
                      onSelectDocument(doc.document_id);
                    }}
                    aria-current={isActive ? "true" : undefined}
                  >
                    <span className="doc-title">
                      {prettyTitle(doc.original_filename)}
                    </span>
                    <span className="doc-meta">
                      {doc.page_count} pages ·{" "}
                      {doc.import_mode === "large_document"
                        ? `${doc.parsed_sections_count ?? 0}/${doc.total_sections ?? 0} sections`
                        : `${doc.segment_count} segments`}
                      {doc.parser ? ` · ${doc.parser}` : ""}
                    </span>
                  </button>
                  {isConfirmingDelete ? (
                    <div className="doc-delete-confirm" aria-label={`Confirm removing ${prettyTitle(doc.original_filename)}`}>
                      <button
                        type="button"
                        className="doc-delete-confirm-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          setPendingDeleteDocumentId(null);
                          onDeleteDocument(doc.document_id);
                        }}
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        className="doc-delete-cancel-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          setPendingDeleteDocumentId(null);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="doc-remove"
                      onClick={(event) => {
                        event.stopPropagation();
                        setPendingDeleteDocumentId(doc.document_id);
                      }}
                      aria-label={`Remove ${prettyTitle(doc.original_filename)}`}
                      title="Remove from Zayn"
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
