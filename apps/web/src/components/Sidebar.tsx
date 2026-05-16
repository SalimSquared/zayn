import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { BackendStatus, DocumentSummary, ParserChoice } from "../types";
import { prettyTitle } from "../format";
import zaynLogo from "../assets/zayn-logo.png";

const STATUS_LABEL: Record<BackendStatus, string> = {
  checking: "Connecting…",
  starting: "Starting backend…",
  connected: "Connected",
  offline: "Offline",
  error: "Backend failed to start",
};

const PARSER_OPTIONS: { value: ParserChoice; label: string }[] = [
  { value: "pymupdf", label: "Fast · PyMuPDF" },
  { value: "docling", label: "Advanced · Docling" },
  { value: "auto", label: "Auto" },
];

interface SidebarProps {
  backendStatus: BackendStatus;
  documents: DocumentSummary[];
  selectedDocumentId: string | null;
  isUploading: boolean;
  onSelectDocument: (documentId: string) => void;
  onUpload: (file: File, parser: ParserChoice) => void;
  onOpenSettings: () => void;
}

export function Sidebar({
  backendStatus,
  documents,
  selectedDocumentId,
  isUploading,
  onSelectDocument,
  onUpload,
  onOpenSettings,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parser, setParser] = useState<ParserChoice>("pymupdf");

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onUpload(file, parser);
    // Reset so selecting the same file again still fires onChange.
    event.target.value = "";
  }

  const uploadDisabled = isUploading || backendStatus !== "connected";

  return (
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-logo" src={zaynLogo} alt="Zayn" />
        <div className="brand-text">
          <h1 className="brand-name">Zayn</h1>
          <p className="brand-sub">Voice reading assistant</p>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", padding: "0 4px" }}>
        <div
          className={`status status-${backendStatus}`}
          role="status"
          aria-live="polite"
        >
          <span className="status-dot" aria-hidden="true" />
          <span>{STATUS_LABEL[backendStatus]}</span>
        </div>
        <button 
          onClick={onOpenSettings} 
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", padding: "4px", color: "#666" }}
          title="Settings"
        >
          ⚙️
        </button>
      </div>

      <div className="upload-area">
        <button
          type="button"
          className="upload-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadDisabled}
        >
          {isUploading ? "Importing…" : "Import PDF"}
        </button>
        <label className="parser-select-wrap">
          <span className="parser-select-label">Parser</span>
          <select
            className="parser-select"
            value={parser}
            onChange={(event) =>
              setParser(event.target.value as ParserChoice)}
            disabled={uploadDisabled}
          >
            {PARSER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={handleFileChange}
      />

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
          <ul className="doc-list">
            {documents.map((doc) => {
              const isActive = doc.document_id === selectedDocumentId;
              return (
                <li key={doc.document_id}>
                  <button
                    type="button"
                    className={`doc-item${isActive ? " active" : ""}`}
                    onClick={() => onSelectDocument(doc.document_id)}
                    aria-current={isActive ? "true" : undefined}
                  >
                    <span className="doc-title">
                      {prettyTitle(doc.original_filename)}
                    </span>
                    <span className="doc-meta">
                      {doc.page_count} pages · {doc.segment_count} segments
                      {doc.parser ? ` · ${doc.parser}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
