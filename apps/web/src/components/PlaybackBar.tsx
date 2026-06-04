// The bottom playback bar — sentence-level Zayn TTS transport controls.

import type { ChangeEvent } from "react";
import { PLAYBACK_RATES } from "../usePlayback";
import type { PlaybackController } from "../usePlayback";
import type { DocumentSummary } from "../types";

interface PlaybackBarProps {
  playback: PlaybackController;
  document?: DocumentSummary | null;
  isLoadingDocument?: boolean;
}

function statusText(
  p: PlaybackController,
  hasDocument: boolean,
  isLoadingDocument: boolean,
): string {
  if (p.totalSegments === 0) {
    if (hasDocument) {
      return isLoadingDocument
        ? "Loading document audio…"
        : "No readable segments ready";
    }
    return "Import or select a document to listen";
  }
  if (p.playbackError) return "Playback error";
  if (p.isGeneratingAudio) return "Preparing Zayn audio…";
  if (p.isPlaying) {
    return `Playing segment ${p.activeIndex + 1} of ${p.totalSegments}`;
  }
  if (p.hasFinished) return "Finished";
  if (p.isPaused) return "Paused";
  return "Ready";
}

/** A subtle, secondary hint about the upcoming segment — only while playing. */
function preloadHint(p: PlaybackController): string | null {
  if (!p.isPlaying) return null;
  if (p.nextSegmentStatus === "preloading") return "Preloading next…";
  if (p.nextSegmentStatus === "ready") return "Next ready";
  return null;
}

function rateLabel(rate: number): string {
  return `${rate.toFixed(2).replace(/0$/, "")}×`;
}

export function PlaybackBar({
  playback,
  document = null,
  isLoadingDocument = false,
}: PlaybackBarProps) {
  const p = playback;
  const idle = p.totalSegments === 0;
  const hasDocument = Boolean(document);
  const busy = p.isGeneratingAudio;
  const progress =
    p.totalSegments > 0 && p.activeIndex >= 0
      ? ((p.activeIndex + 1) / p.totalSegments) * 100
      : 0;
  const hint = preloadHint(p);

  function handleRateChange(event: ChangeEvent<HTMLSelectElement>) {
    p.changeRate(Number(event.target.value));
  }

  return (
    <footer className="playbar">
      <div className="playbar-controls">
        <button
          type="button"
          className="pb-btn"
          onClick={p.previous}
          disabled={idle || busy}
          aria-label="Previous segment"
        >
          ‹
        </button>
        <button
          type="button"
          className="pb-btn pb-play"
          onClick={p.togglePlay}
          disabled={idle || busy}
          aria-label={p.isPlaying ? "Pause" : "Play"}
        >
          {busy ? (
            <span className="pb-spinner" aria-hidden="true" />
          ) : p.isPlaying ? (
            "❚❚"
          ) : (
            "▶"
          )}
        </button>
        <button
          type="button"
          className="pb-btn"
          onClick={p.next}
          disabled={idle || busy}
          aria-label="Next segment"
        >
          ›
        </button>
      </div>

      <div className="playbar-main">
        <div className="playbar-statusline">
          <span
            className={
              p.playbackError ? "playbar-status error" : "playbar-status"
            }
          >
            {statusText(p, hasDocument, isLoadingDocument)}
          </span>
          {hint && (
            <span className="playbar-preload">
              <span
                className={`preload-dot ${p.nextSegmentStatus}`}
                aria-hidden="true"
              />
              {hint}
            </span>
          )}
        </div>
        <div className="playbar-track" aria-hidden="true">
          <span className="playbar-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <label className="pb-speed-wrap">
        <span className="pb-speed-label">Speed</span>
        <select
          className="pb-speed"
          value={p.playbackRate}
          onChange={handleRateChange}
          disabled={idle}
        >
          {PLAYBACK_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {rateLabel(rate)}
            </option>
          ))}
        </select>
      </label>
    </footer>
  );
}
