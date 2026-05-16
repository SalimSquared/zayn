// The bottom playback bar. Controls are intentionally disabled — sentence-level
// TTS playback arrives in a later mission.

export function PlaybackBar() {
  return (
    <footer className="playbar">
      <div className="playbar-controls">
        <button type="button" className="pb-btn" disabled aria-label="Previous sentence">
          ‹
        </button>
        <button type="button" className="pb-btn pb-play" disabled aria-label="Play">
          ▶
        </button>
        <button type="button" className="pb-btn" disabled aria-label="Next sentence">
          ›
        </button>
        <button type="button" className="pb-speed" disabled>
          1.0×
        </button>
      </div>

      <div className="playbar-track" aria-hidden="true">
        <span className="playbar-fill" />
      </div>

      <p className="playbar-note">Playback &amp; voice — coming soon</p>
    </footer>
  );
}
