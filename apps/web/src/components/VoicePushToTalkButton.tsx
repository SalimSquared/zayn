import { useEffect, useMemo, useState } from "react";
import { getVoiceStatus, transcribeVoiceAudio } from "../api/client";
import { messageOf } from "../format";
import type { ActiveSurface } from "../assistant/actionTypes";
import type { VoiceStatusResponse, VoiceTranscript } from "../voice/voiceTypes";
import { usePushToTalkRecorder } from "../voice/usePushToTalkRecorder";

interface VoicePushToTalkButtonProps {
  activeSurface: ActiveSurface;
  onTranscriptSubmit: (transcript: string) => void;
  onOpenVoiceSettings?: () => void;
}

function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

function surfaceSummary(surface: ActiveSurface): string {
  if (surface === "reader") return "Reader context";
  if (surface === "projects") return "Project context";
  if (surface === "tasks") return "Task context";
  if (surface === "notes") return "Notes context";
  return "Current Zayn context";
}

export function VoicePushToTalkButton({
  activeSurface,
  onTranscriptSubmit,
  onOpenVoiceSettings,
}: VoicePushToTalkButtonProps) {
  const recorder = usePushToTalkRecorder();
  const {
    audioBlob,
    elapsedMs,
    error,
    mimeType,
    reset,
    setState,
    startRecording,
    stopRecording,
    cancelRecording,
    state,
    supported,
  } = recorder;
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatusResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<VoiceTranscript | null>(null);
  const [editedText, setEditedText] = useState("");
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingStatus(true);
    getVoiceStatus()
      .then((status) => {
        if (!cancelled) {
          setVoiceStatus(status);
          setStatusMessage(status.user_message ?? null);
        }
      })
      .catch((error) => {
        if (!cancelled) setStatusMessage(messageOf(error));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!audioBlob || state !== "ready") return;
    let cancelled = false;
    setState("transcribing");
    setStatusMessage("Transcribing...");
    transcribeVoiceAudio(audioBlob, {
      source: "companion_push_to_talk",
      surface: activeSurface,
      durationMs: elapsedMs,
      mimeType,
    })
      .then((response) => {
        if (cancelled) return;
        if (response.status !== "ok" || !response.text.trim()) {
          setTranscript(null);
          setStatusMessage(response.user_message || "No transcription provider is configured yet.");
          setState("unavailable");
          return;
        }
        const nextTranscript: VoiceTranscript = {
          id: `voice_${Date.now()}`,
          text: response.text,
          rawText: response.text,
          editedText: response.text,
          confidence: response.confidence ?? null,
          durationMs: response.duration_ms ?? elapsedMs,
          createdAt: new Date().toISOString(),
          provider: response.provider,
          source: "companion_push_to_talk",
          surface: activeSurface,
          contextSnapshotSummary: surfaceSummary(activeSurface),
          status: "ready",
        };
        setTranscript(nextTranscript);
        setEditedText(nextTranscript.text);
        setStatusMessage(null);
        setState("transcript_ready");
      })
      .catch((error) => {
        if (!cancelled) {
          setTranscript(null);
          setStatusMessage(messageOf(error));
          setState("failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSurface, audioBlob, elapsedMs, mimeType, setState, state]);

  const providerLabel = useMemo(() => {
    if (isLoadingStatus) return "Checking voice input...";
    if (!voiceStatus) return statusMessage ?? "Voice input status unavailable.";
    return voiceStatus.configured
      ? `Provider: ${voiceStatus.provider_label}`
      : "Transcription provider not configured";
  }, [isLoadingStatus, statusMessage, voiceStatus]);

  function resetForRetry() {
    setTranscript(null);
    setEditedText("");
    setStatusMessage(voiceStatus?.user_message ?? null);
    reset();
  }

  function sendTranscript() {
    const clean = editedText.trim();
    if (!clean) {
      setStatusMessage("Transcript was empty.");
      return;
    }
    setTranscript((current) => current ? { ...current, editedText: clean, status: "submitted" } : current);
    setState("submitting");
    onTranscriptSubmit(clean);
    setStatusMessage("Sent as a normal Ask Zayn command.");
    window.setTimeout(() => {
      setTranscript(null);
      setEditedText("");
      reset();
    }, 350);
  }

  const isRecording = state === "recording";
  const isBusy = ["requesting_permission", "stopping", "transcribing", "submitting"].includes(state);
  const hasTranscript = Boolean(transcript);

  return (
    <div className="voice-ptt" aria-label="Push-to-talk voice input">
      <div className="voice-ptt-head">
        <div>
          <span className="voice-ptt-kicker">Voice input</span>
          <strong>{providerLabel}</strong>
        </div>
        <span className={`voice-ptt-status voice-ptt-status-${state}`}>
          {isRecording ? formatElapsed(elapsedMs) : state.replace(/_/g, " ")}
        </span>
      </div>

      <p className="voice-ptt-help">
        Press Talk to record. Zayn shows the transcript before it acts.
      </p>

      {!hasTranscript && (
        <div className="voice-ptt-controls">
          <button
            type="button"
            className={`voice-ptt-talk${isRecording ? " recording" : ""}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isBusy || state === "unavailable" && !supported}
          >
            {isRecording ? "Stop" : state === "requesting_permission" ? "Allow mic..." : "Talk"}
          </button>
          {isRecording && (
            <button type="button" className="voice-ptt-secondary" onClick={cancelRecording}>
              Cancel
            </button>
          )}
          {!isRecording && statusMessage && onOpenVoiceSettings && (
            <button type="button" className="voice-ptt-secondary" onClick={onOpenVoiceSettings}>
              Voice settings
            </button>
          )}
        </div>
      )}

      {error && <div className="voice-ptt-error">{error}</div>}
      {statusMessage && !hasTranscript && <div className="voice-ptt-note">{statusMessage}</div>}

      {hasTranscript && (
        <div className="voice-transcript-card">
          <label htmlFor="voice-transcript-edit">Transcript preview</label>
          <textarea
            id="voice-transcript-edit"
            value={editedText}
            onChange={(event) => {
              setEditedText(event.target.value);
              setState("transcript_editing");
            }}
            rows={3}
          />
          <small>This will run as a normal Ask Zayn command.</small>
          <div className="voice-transcript-actions">
            <button type="button" onClick={sendTranscript} disabled={!editedText.trim()}>
              Send to Zayn
            </button>
            <button type="button" className="voice-ptt-secondary" onClick={resetForRetry}>
              Retry
            </button>
            <button type="button" className="voice-ptt-secondary" onClick={resetForRetry}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
