// The right-hand panel: Zayn voice (preview), Reading Area crop, and basic
// text/layout filters. Reading Area + filters are real and apply to the
// selected document.

import type {
  FilterSettings,
  LayoutFilterSettings,
  ReadingAreaSettings,
  TextFilterSettings,
} from "../types";

interface SettingsPanelProps {
  documentSelected: boolean;
  settings: FilterSettings;
  onSettingsChange: (settings: FilterSettings) => void;
  onApply: () => void;
  isApplying: boolean;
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
