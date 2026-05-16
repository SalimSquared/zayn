// The right-hand panel: Zayn voice (preview), Reading Area crop, and basic
// text/layout filters. Reading Area + filters are real and apply to the
// selected document.

import type {
  DocumentAuditResponse,
  FilterSettings,
  LayoutFilterSettings,
  ParserChoice,
  ParserStatusResponse,
  ReadingAreaSettings,
  TextFilterSettings,
} from "../types";

interface SettingsPanelProps {
  documentSelected: boolean;
  settings: FilterSettings;
  onSettingsChange: (settings: FilterSettings) => void;
  onApply: () => void;
  isApplying: boolean;
  documentAudit: DocumentAuditResponse | null;
  isAuditing: boolean;
  parserStatus: ParserStatusResponse | null;
  onReprocess: (parser: ParserChoice) => void;
  isReprocessing: boolean;
}

const LAYOUT_OPTIONS: { key: keyof LayoutFilterSettings; label: string }[] = [
  { key: "skip_page_numbers", label: "Skip page numbers" },
  { key: "skip_repeated_headers_footers", label: "Skip repeated headers / footers" },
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
  documentSelected,
  settings,
  onSettingsChange,
  onApply,
  isApplying,
  documentAudit,
  isAuditing,
  parserStatus,
  onReprocess,
  isReprocessing,
}: SettingsPanelProps) {
  const area = settings.reading_area;
  const controlsDisabled = !documentSelected || isApplying;
  const marginsDisabled = controlsDisabled || !area.enabled;

  function patchReadingArea(patch: Partial<ReadingAreaSettings>) {
    onSettingsChange({
      ...settings,
      reading_area: { ...settings.reading_area, ...patch },
    });
  }

  function setMargin(field: (typeof MARGIN_FIELDS)[number]["key"], value: number) {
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
    <aside className="rightpanel">
      {documentSelected && (
        <section className="panel-card">
          <div className="card-head">
            <h3 className="card-title">Document Intelligence</h3>
          </div>
          <div className="card-body">
            {isAuditing ? (
              <p className="settings-note">Analyzing document...</p>
            ) : documentAudit ? (
              <>
                <div className="filter-row">
                  <span style={{ fontWeight: "bold" }}>Recommendation</span>
                  <span>{documentAudit.recommendation}</span>
                </div>
                <p className="settings-note" style={{ marginBottom: "12px" }}>
                  {documentAudit.recommendation_reason}
                </p>

                <div className="audit-stats" style={{ fontSize: "0.85rem", marginBottom: "12px" }}>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "#666" }}>
                    <li>Parser used: {documentAudit.parser}</li>
                    <li>{documentAudit.page_count} pages, {documentAudit.segment_count} segments</li>
                    {documentAudit.repeated_headers_footers.length > 0 && (
                      <li>{documentAudit.repeated_headers_footers.length} repeated header/footer texts</li>
                    )}
                    {documentAudit.edge_block_count > 0 && (
                      <li>{documentAudit.edge_block_count} edge blocks detected</li>
                    )}
                    {documentAudit.possible_multi_column && (
                      <li>Possible multi-column layout detected</li>
                    )}
                  </ul>
                  {documentAudit.warnings.length > 0 && (
                    <div style={{ marginTop: "8px", color: "#d9534f" }}>
                      <strong>Warnings:</strong>
                      <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                        {documentAudit.warnings.map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                {documentAudit.recommendation === "Try Reading Area margins" && (
                  <button
                    type="button"
                    className="apply-btn"
                    onClick={onApply}
                    disabled={isApplying}
                    style={{ marginBottom: "12px", width: "100%" }}
                  >
                    {isApplying ? "Applying..." : "Apply recommended cleanup"}
                  </button>
                )}

                <div className="reprocess-section" style={{ borderTop: "1px solid #eee", paddingTop: "12px" }}>
                  <label className="parser-select-wrap" style={{ display: "block", marginBottom: "8px" }}>
                    <span className="parser-select-label">Reprocess with:</span>
                    <select
                      className="parser-select"
                      style={{ width: "100%", marginTop: "4px" }}
                      disabled={isReprocessing}
                      onChange={(e) => {
                        const val = e.target.value as ParserChoice;
                        if (val) onReprocess(val);
                        e.target.value = ""; // reset after action
                      }}
                      defaultValue=""
                    >
                      <option value="" disabled>Select parser...</option>
                      <option value="pymupdf">Fast · PyMuPDF</option>
                      <option value="docling" disabled={!parserStatus?.docling.available}>
                        Advanced · Docling {!parserStatus?.docling.available ? "(Unavailable)" : ""}
                      </option>
                      <option value="auto">Auto</option>
                    </select>
                  </label>
                  {!parserStatus?.docling.available && (
                    <p className="settings-note" style={{ fontSize: "0.75rem", color: "#999" }}>
                      {parserStatus?.docling.reason}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="settings-note">Audit not available.</p>
            )}
          </div>
        </section>
      )}

      <section className="panel-card">
        <div className="card-head">
          <h3 className="card-title">Zayn Voice</h3>
          <span className="card-badge">Soon</span>
        </div>
        <div className="card-body">
          <div className="voice-row">
            <div className="voice-avatar" aria-hidden="true">
              Z
            </div>
            <div>
              <div className="voice-name">Zayn</div>
              <div className="voice-sub">Warm narrator · English &amp; Arabic</div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h3 className="card-title">Reading Area</h3>
        </div>
        <div className="card-body">
          {!documentSelected && (
            <p className="settings-note">
              Select a document to adjust its reading filters.
            </p>
          )}
          <div className="filter-row">
            <span>Crop ignored margins</span>
            <Toggle
              checked={area.enabled}
              disabled={controlsDisabled}
              onChange={(next) => patchReadingArea({ enabled: next })}
            />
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
        </div>
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h3 className="card-title">Basic Filters</h3>
        </div>
        <div className="card-body">
          {LAYOUT_OPTIONS.map((option) => (
            <div className="filter-row" key={option.key}>
              <span>{option.label}</span>
              <Toggle
                checked={settings.layout_filters[option.key]}
                disabled={controlsDisabled}
                onChange={(next) => setLayoutFilter(option.key, next)}
              />
            </div>
          ))}
          {TEXT_OPTIONS.map((option) => (
            <div className="filter-row" key={option.key}>
              <span>{option.label}</span>
              <Toggle
                checked={settings.text_filters[option.key]}
                disabled={controlsDisabled}
                onChange={(next) => setTextFilter(option.key, next)}
              />
            </div>
          ))}
        </div>
      </section>

      <button
        type="button"
        className="apply-btn"
        onClick={onApply}
        disabled={controlsDisabled}
      >
        {isApplying ? "Applying…" : "Apply filters"}
      </button>
    </aside>
  );
}
