import type { ParserChoice } from "../../types";
import { OCR_OPTIONS } from "./readerWorkspaceTypes";

interface ReaderImportPanelProps {
  isUploading: boolean;
  uploadDisabled: boolean;
  parserMode: ParserChoice;
  mistralAvailable: boolean;
  onParserModeChange: (parser: ParserChoice) => void;
  onImportPdf: () => void;
  onImportText: () => void;
}

export function ReaderImportPanel({
  isUploading,
  uploadDisabled,
  parserMode,
  mistralAvailable,
  onParserModeChange,
  onImportPdf,
  onImportText,
}: ReaderImportPanelProps) {
  return (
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
          onClick={onImportPdf}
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
          Auto chooses the safest available parser for this document. Advanced
          controls are optional.
        </p>
        <label className="reader-field">
          <span>Parser mode</span>
          <select
            value={parserMode}
            onChange={(event) =>
              onParserModeChange(event.target.value as ParserChoice)
            }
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
      </details>
    </article>
  );
}
