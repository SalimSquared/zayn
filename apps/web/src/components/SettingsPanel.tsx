// The right-hand panel. These cards are visual previews of where TTS voice,
// skip filters, and reading settings will live. Nothing here is functional yet.

const FILTER_PREVIEW = [
  "Round brackets",
  "Square brackets",
  "URLs",
  "Citations",
];

const MARGIN_PREVIEW = ["Top", "Bottom", "Left", "Right"];

export function SettingsPanel() {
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
          <div className="faux-field" aria-hidden="true">
            <span>Speed</span>
            <span className="faux-value">1.0×</span>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h3 className="card-title">Filters</h3>
          <span className="card-badge">Soon</span>
        </div>
        <div className="card-body">
          <p className="card-note">Skip clutter so only the meaning is read.</p>
          <ul className="toggle-list" aria-hidden="true">
            {FILTER_PREVIEW.map((label) => (
              <li key={label} className="toggle-row">
                <span>{label}</span>
                <span className="faux-toggle" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h3 className="card-title">Reading Settings</h3>
          <span className="card-badge">Soon</span>
        </div>
        <div className="card-body">
          <p className="card-note">Margins to exclude headers, footers, and notes.</p>
          <div className="margin-grid" aria-hidden="true">
            {MARGIN_PREVIEW.map((label) => (
              <div key={label} className="margin-item">
                <span>{label}</span>
                <span className="faux-slider">
                  <span className="faux-knob" />
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </aside>
  );
}
