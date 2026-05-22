// Clean mode — manual reading-area / filter cleanup controls, optional parser
// reprocessing, and quiet document-intelligence help. Rendered inside the
// Workspace panel; a document is always selected here.

import type {
  DocumentAuditResponse,
  DocumentSection,
  DocumentSummary,
  FilterSettings,
  LayoutFilterSettings,
  ParserChoice,
  ParserStatusResponse,
  ReadingAreaSettings,
  TextFilterSettings,
} from "../types";

interface SettingsPanelProps {
  settings: FilterSettings;
  onSettingsChange: (settings: FilterSettings) => void;
  onApply: () => void;
  onApplyRecommended: () => void;
  onDismissRecommendation: () => void;
  isApplying: boolean;
  recommendedCleanupApplied: boolean;
  recommendationDismissed: boolean;
  documentAudit: DocumentAuditResponse | null;
  isAuditing: boolean;
  parserStatus: ParserStatusResponse | null;
  document: DocumentSummary | null;
  activeSection: DocumentSection | null;
  onReprocess: (parser: ParserChoice) => void;
  isReprocessing: boolean;
  onSetupDocling: () => void;
  isSettingUpDocling: boolean;
  onCloudParseCurrentSection: () => void;
  onCloudParseFullDocument: () => void;
  isCloudParsing: boolean;
}

const LAYOUT_OPTIONS: { key: keyof LayoutFilterSettings; label: string }[] = [
  { key: "skip_page_numbers", label: "Skip page numbers" },
  {
    key: "skip_repeated_headers_footers",
    label: "Skip repeated headers / footers",
  },
];

const TEXT_OPTIONS: { key: keyof TextFilterSettings; label: string }[] = [
  { key: "remove_urls", label: "Remove URLs" },
  { key: "remove_citations", label: "Remove citations" },
  { key: "remove_round_brackets", label: "Remove round brackets ( )" },
  { key: "remove_square_brackets", label: "Remove square brackets [ ]" },
  { key: "remove_curly_brackets", label: "Remove curly brackets { }" },
];

const MARGIN_FIELDS: {
  key: keyof Pick<
    ReadingAreaSettings,
    "top_percent" | "bottom_percent" | "left_percent" | "right_percent"
  >;
  label: string;
}[] = [
  { key: "top_percent", label: "Top" },
  { key: "bottom_percent", label: "Bottom" },
  { key: "left_percent", label: "Left" },
  { key: "right_percent", label: "Right" },
];

const MARGIN_MAX = 40;

function Toggle(props: {
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      className={`switch${props.checked ? " on" : ""}`}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    >
      <span className="switch-knob" aria-hidden="true" />
    </button>
  );
}

function Stepper(props: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (next: number) => void;
}) {
  const { label, value, disabled, onChange } = props;
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-controls">
        <button
          type="button"
          className="stepper-btn"
          disabled={disabled || value <= 0}
          aria-label={`Decrease ${label} margin`}
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          −
        </button>
        <span className="stepper-value">{value}%</span>
        <button
          type="button"
          className="stepper-btn"
          disabled={disabled || value >= MARGIN_MAX}
          aria-label={`Increase ${label} margin`}
          onClick={() => onChange(Math.min(MARGIN_MAX, value + 1))}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function SettingsPanel({
  settings,
  onSettingsChange,
  onApply,
  onApplyRecommended,
  onDismissRecommendation,
  isApplying,
  recommendedCleanupApplied,
  recommendationDismissed,
  documentAudit,
  isAuditing,
  parserStatus,
  document,
  activeSection,
  onReprocess,
  isReprocessing,
  onSetupDocling,
  isSettingUpDocling,
  onCloudParseCurrentSection,
  onCloudParseFullDocument,
  isCloudParsing,
}: SettingsPanelProps) {
  const area = settings.reading_area;
  const marginsDisabled = isApplying || !area.enabled;
  const doclingAvailable = parserStatus?.docling.available ?? false;
  const mistralStatus = parserStatus?.mistral_ocr;
  const mistralConfigured = Boolean(mistralStatus?.available);
  const activeSectionPages = activeSection
    ? activeSection.page_end - activeSection.page_start + 1
    : 0;
  const activeSectionCost = activeSectionPages / 1000;
  const fullDocumentPages = document?.page_count ?? 0;
  const fullDocumentCost = fullDocumentPages / 1000;
  const showRecommendation =
    documentAudit?.recommendation === "Try Reading Area margins" &&
    !recommendedCleanupApplied &&
    !recommendationDismissed;

  function patchReadingArea(patch: Partial<ReadingAreaSettings>) {
    onSettingsChange({
      ...settings,
      reading_area: { ...settings.reading_area, ...patch },
    });
  }

  function setMargin(
    field: (typeof MARGIN_FIELDS)[number]["key"],
    value: number,
  ) {
    onSettingsChange({
      ...settings,
      reading_area: { ...settings.reading_area, [field]: value },
    });
  }

  function setTextFilter(key: keyof TextFilterSettings, value: boolean) {
    onSettingsChange({
      ...settings,
      text_filters: { ...settings.text_filters, [key]: value },
    });
  }

  function setLayoutFilter(key: keyof LayoutFilterSettings, value: boolean) {
    onSettingsChange({
      ...settings,
      layout_filters: { ...settings.layout_filters, [key]: value },
    });
  }

  return (
    <>
      {/* Reading area */}
      <section className="ws-card ws-card-primary">
        <div className="ws-card-head">
          <span className="ws-card-title">Reading Area</span>
          <Toggle
            checked={area.enabled}
            disabled={isApplying}
            onChange={(next) => patchReadingArea({ enabled: next })}
          />
        </div>
        <div className="ws-card-body">
          <div className="manual-intro">
            Choose the page margins Zayn should ignore before applying cleanup.
          </div>
          <div className="ra-grid">
            {MARGIN_FIELDS.map((field) => (
              <Stepper
                key={field.key}
                label={field.label}
                value={area[field.key]}
                disabled={marginsDisabled}
                onChange={(next) => setMargin(field.key, next)}
              />
            ))}
          </div>
          <div>
            <div className={`page-preview${area.enabled ? "" : " disabled"}`}>
              <div
                className="page-readable"
                style={{
                  top: `${area.top_percent}%`,
                  bottom: `${area.bottom_percent}%`,
                  left: `${area.left_percent}%`,
                  right: `${area.right_percent}%`,
                }}
              />
            </div>
            <p className="page-preview-caption">
              {area.enabled
                ? "Shaded margins are ignored when reading."
                : "Reading Area crop is off — the whole page is read."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-accent btn-block"
            onClick={onApply}
            disabled={isApplying}
          >
            {isApplying ? "Applying…" : "Apply cleanup"}
          </button>
        </div>
      </section>

      {/* Text & layout filters */}
      <section className="ws-card">
        <div className="ws-card-head">
          <span className="ws-card-title">Cleanup Filters</span>
        </div>
        <div className="ws-card-body">
          {LAYOUT_OPTIONS.map((option) => (
            <div className="toggle-row" key={option.key}>
              <span>{option.label}</span>
              <Toggle
                checked={settings.layout_filters[option.key]}
                disabled={isApplying}
                onChange={(next) => setLayoutFilter(option.key, next)}
              />
            </div>
          ))}
          {TEXT_OPTIONS.map((option) => (
            <div className="toggle-row" key={option.key}>
              <span>{option.label}</span>
              <Toggle
                checked={settings.text_filters[option.key]}
                disabled={isApplying}
                onChange={(next) => setTextFilter(option.key, next)}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Parser */}
      <section className="ws-card">
        <div className="ws-card-head">
          <span className="ws-card-title">Advanced Parser</span>
        </div>
        <div className="ws-card-body">
          <div className="parser-status-row">
            <div>
              <div className="parser-status-title">Fast · PyMuPDF</div>
              <div className="ws-note">
                Active for normal PDFs. Fast, local, and already available.
              </div>
            </div>
            <span className="status-pill ok">Available</span>
          </div>
          <div className="parser-status-row">
            <div>
              <div className="parser-status-title">Advanced · Docling</div>
              <div className="ws-note">
                Optional for complex layouts, tables, and tricky reading order.
              </div>
            </div>
            <span className={`status-pill${doclingAvailable ? " ok" : ""}`}>
              {doclingAvailable ? "Configured" : "Optional"}
            </span>
          </div>
          <div className="parser-status-row">
            <div>
              <div className="parser-status-title">Cloud Advanced · Mistral OCR</div>
              <div className="ws-note">
                Paid cloud OCR for complex PDFs, scans, equations, tables, and
                multilingual layouts. Zayn asks before sending pages.
              </div>
            </div>
            <span className={`status-pill${mistralConfigured ? " ok" : ""}`}>
              {mistralConfigured ? "Configured" : "Needs key"}
            </span>
          </div>
          <div className="parser-note">
            {mistralConfigured ? (
              <>
                <div>
                  Model: {mistralStatus?.model ?? "mistral-ocr-latest"} · approx.
                  $0.001/page.
                </div>
                {activeSection && (
                  <div>
                    Current section: pages {activeSection.page_start}-
                    {activeSection.page_end} · estimated ${activeSectionCost.toFixed(4)}
                  </div>
                )}
                {document && document.import_mode === "large_document" && (
                  <div>
                    Full document: {fullDocumentPages} pages · estimated $
                    {fullDocumentCost.toFixed(4)}. Runs section by section.
                  </div>
                )}
                <div className="parser-action-row">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isCloudParsing || !activeSection}
                    onClick={onCloudParseCurrentSection}
                  >
                    {isCloudParsing ? "Parsing…" : "Parse current section"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isCloudParsing || !document || document.import_mode !== "large_document"}
                    onClick={onCloudParseFullDocument}
                  >
                    Parse full document
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  Add a Mistral API key in Settings → Parser / Cloud OCR, then
                  enable Cloud Advanced parsing.
                </div>
                {mistralStatus?.reason && <div>{mistralStatus.reason}</div>}
              </>
            )}
          </div>
          {!doclingAvailable && (
            <div className="parser-note">
              <div>
                Zayn will create a local Docling worker at{" "}
                <code>
                  {parserStatus?.docling.default_worker_path ??
                    "~/.venvs/zayn-docling/bin/python"}
                </code>{" "}
                so advanced parsing works automatically.
              </div>
              {parserStatus?.docling.reason && (
                <div>{parserStatus.docling.reason}</div>
              )}
              <button
                type="button"
                className="btn"
                onClick={onSetupDocling}
                disabled={isSettingUpDocling || !parserStatus?.docling.setup_available}
              >
                {isSettingUpDocling ? "Setting up…" : "Set up Advanced Parser"}
              </button>
            </div>
          )}
          {doclingAvailable && (
            <div className="parser-note parser-note-ready">
              <div>Advanced parser ready.</div>
              {parserStatus?.docling.version && (
                <div>Docling {parserStatus.docling.version}</div>
              )}
              {parserStatus?.docling.worker_path && (
                <code>{parserStatus.docling.worker_path}</code>
              )}
            </div>
          )}
          <div className="settings-field">
            <span className="field-label">Reprocess this document</span>
            <select
              className="field"
              disabled={isReprocessing}
              defaultValue=""
              onChange={(e) => {
                const value = e.target.value as ParserChoice;
                if (value) onReprocess(value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                {isReprocessing ? "Reprocessing…" : "Choose parser…"}
              </option>
              <option value="pymupdf">Fast · PyMuPDF</option>
              <option value="docling" disabled={!doclingAvailable}>
                Advanced · Docling
                {doclingAvailable ? "" : " (not configured)"}
              </option>
              <option value="mistral_ocr" disabled>
                Cloud Advanced · Mistral OCR (use buttons above)
              </option>
              <option value="auto">Auto</option>
            </select>
          </div>
        </div>
      </section>

      {/* Document intelligence */}
      <details className="ws-card intelligence-helper" open={showRecommendation}>
        <summary className="ws-card-head intelligence-summary">
          <span className="ws-card-title">Document Intelligence</span>
          <span className="summary-hint">
            {recommendedCleanupApplied
              ? "Cleanup applied"
              : isAuditing
                ? "Analysing"
                : documentAudit?.recommendation ?? "Optional"}
          </span>
        </summary>
        <div className="ws-card-body">
          {isAuditing ? (
            <p className="ws-note">Analysing the document…</p>
          ) : documentAudit ? (
            <>
              <div
                className={`recommendation${
                  recommendedCleanupApplied ? " recommendation-done" : ""
                }`}
              >
                <div className="recommendation-label">Status</div>
                <div className="recommendation-verdict">
                  {recommendedCleanupApplied
                    ? "Cleanup applied"
                    : documentAudit.recommendation}
                </div>
                <div className="recommendation-reason">
                  {recommendedCleanupApplied
                    ? "Using recommended reading area and layout filters."
                    : documentAudit.recommendation_reason}
                </div>
                {!recommendedCleanupApplied && (
                  <ul className="audit-facts">
                    <li>Parser used: {documentAudit.parser}</li>
                    <li>
                      {documentAudit.page_count} pages ·{" "}
                      {documentAudit.segment_count} segments
                    </li>
                    {documentAudit.repeated_headers_footers.length > 0 && (
                      <li>
                        {documentAudit.repeated_headers_footers.length} repeated
                        header/footer text(s)
                      </li>
                    )}
                    {documentAudit.edge_block_count > 0 && (
                      <li>{documentAudit.edge_block_count} edge blocks</li>
                    )}
                    {documentAudit.possible_multi_column && (
                      <li>Possible multi-column layout</li>
                    )}
                  </ul>
                )}
              </div>

              {showRecommendation && (
                <div className="button-row">
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={onApplyRecommended}
                    disabled={isApplying}
                  >
                    {isApplying ? "Applying…" : "Apply recommended cleanup"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={onDismissRecommendation}
                    disabled={isApplying}
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {documentAudit.warnings.length > 0 &&
                !recommendedCleanupApplied && (
                <div className="audit-warning">
                  <strong>Warnings</strong>
                  <ul>
                    {documentAudit.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <p className="ws-note">Document analysis is not available.</p>
          )}
        </div>
      </details>
    </>
  );
}
