import { useEffect, useRef, useState } from "react";

interface VoicePlaybackResultProps {
  audioUrl: string;
  provider: string | null;
  durationMs: number | null;
  cached: boolean;
  charCount: number;
}

export function VoicePlaybackResult({
  audioUrl,
  provider,
  durationMs,
  cached,
  charCount,
}: VoicePlaybackResultProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    function handleEnded() {
      setIsPlaying(false);
    }
    function handlePause() {
      setIsPlaying(false);
    }
    function handlePlay() {
      setIsPlaying(true);
      setError(null);
    }
    function handleError() {
      setIsPlaying(false);
      setError("Failed to load or play audio.");
    }

    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("error", handleError);
    };
  }, [audioUrl]);

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(() => {
        setError("Failed to play audio.");
      });
    }
  }

  const durationStr = durationMs 
    ? `${(durationMs / 1000).toFixed(1)}s` 
    : "Unknown duration";

  return (
    <div className="voice-playback-result">
      <div className="voice-playback-head">
        <strong>Ready to play</strong>
        <span className="voice-playback-meta">
          {provider ?? "Microsoft TTS"} · {durationStr}
        </span>
      </div>
      
      {error ? (
        <p className="voice-playback-error">{error}</p>
      ) : (
        <div className="voice-playback-controls">
          <button 
            type="button" 
            className="home-primary-action"
            onClick={togglePlay}
          >
            {isPlaying ? "Pause" : "Play audio"}
          </button>
          <audio ref={audioRef} src={audioUrl} preload="auto" hidden />
        </div>
      )}
      
      <div className="voice-playback-foot">
        <small>Generated from {charCount} characters of selected passage.</small>
        {cached && <small className="chip chip-soft">Cached</small>}
      </div>
    </div>
  );
}
