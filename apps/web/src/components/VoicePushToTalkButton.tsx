import { useEffect, useMemo, useRef, useState } from "react";
import { getSettings, getVoiceStatus, transcribeVoiceAudio } from "../api/client";
import { messageOf } from "../format";
import type { ActiveSurface, ContextSnapshot } from "../assistant/actionTypes";
import type { VoiceStatusResponse, VoiceTranscript } from "../voice/voiceTypes";
import { usePushToTalkRecorder } from "../voice/usePushToTalkRecorder";

const TRANSCRIPTION_TIMEOUT_MS = 45_000;
const STILL_TRANSCRIBING_MS = 20_000;

interface VoicePushToTalkButtonProps {
  activeSurface: ActiveSurface;
  contextSnapshot: ContextSnapshot;
  onTranscriptSubmit: (transcript: string) => void;
  onOpenVoiceSettings?: () => void;
  onLifecycleStatus?: (status: {
    stage: "idle" | "requesting_mic_permission" | "listening" | "transcribing" | "transcript_preview" | "sending" | "routing" | "complete" | "error";
    message: string;
    transcriptPreview?: string;
  }) => void;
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

function buildContextSnapshotSummary(snapshot: ContextSnapshot): Record<string, unknown> {
  return {
    activeSurface: snapshot.activeSurface,
    activeDocumentTitle: snapshot.activeDocumentTitle,
    activeProjectTitle: snapshot.activeProjectTitle,
    activeQuestion: snapshot.activeQuestion,
    activeSourceTitle: snapshot.activeSourceTitle,
    selectedPassageText: snapshot.selectedPassageText?.slice(0, 500) ?? null,
    activeSegmentText: snapshot.activeSegmentText?.slice(0, 500) ?? null,
  };
}

export function VoicePushToTalkButton({
  activeSurface,
  contextSnapshot,
  onTranscriptSubmit,
  onOpenVoiceSettings,
  onLifecycleStatus,
}: VoicePushToTalkButtonProps) {
  const [preferredDeviceId, setPreferredDeviceId] = useState<string | undefined>(undefined);

  useEffect(() => {
    getSettings().then(s => {
      setPreferredDeviceId(s.voice_presence?.preferred_input_device_id || undefined);
    }).catch(console.error);
  }, []);
  const recorder = usePushToTalkRecorder({ deviceId: preferredDeviceId });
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
  const abortControllerRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const stillTranscribingRef = useRef<number | null>(null);

  function clearTranscriptionTimers() {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (stillTranscribingRef.current !== null) {
      window.clearTimeout(stillTranscribingRef.current);
      stillTranscribingRef.current = null;
    }
  }

  function abortTranscription() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    clearTranscriptionTimers();
  }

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

  useEffect(() => () => {
    abortTranscription();
  }, []);

  useEffect(() => {
    if (!audioBlob || state !== "ready") return;
    let attemptActive = true;
    const controller = new AbortController();
    abortTranscription();
    abortControllerRef.current = controller;
    setState("transcribing");
    setStatusMessage(voiceStatus?.provider_label ? `Transcribing with ${voiceStatus.provider_label}...` : "Transcribing...");
    stillTranscribingRef.current = window.setTimeout(() => {
      if (attemptActive && !controller.signal.aborted) {
        setStatusMessage("Still transcribing...");
      }
    }, STILL_TRANSCRIBING_MS);
    timeoutRef.current = window.setTimeout(() => {
      if (attemptActive && !controller.signal.aborted) {
        controller.abort();
        setTranscript(null);
        setStatusMessage("Transcription timed out. Try again.");
        setState("failed");
      }
    }, TRANSCRIPTION_TIMEOUT_MS);
    transcribeVoiceAudio(audioBlob, {
      source: "companion_push_to_talk",
      surface: activeSurface,
      durationMs: elapsedMs,
      mimeType,
      contextSnapshotSummary: buildContextSnapshotSummary(contextSnapshot),
    }, { signal: controller.signal })
      .then((response) => {
        if (!attemptActive || controller.signal.aborted) return;
        if (!["ok", "completed"].includes(response.status)) {
          setTranscript(null);
          setStatusMessage(response.user_message || "No transcription provider is configured yet.");
          setState("unavailable");
          return;
        }
        if (!response.text.trim()) {
          setTranscript(null);
          setStatusMessage(response.user_message || "I could not hear enough audio. Try again.");
          setState("failed");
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
          provider: response.provider_label ?? response.provider,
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
        if (attemptActive && !controller.signal.aborted) {
          setTranscript(null);
          setStatusMessage(messageOf(error));
          setState("failed");
        }
      })
      .finally(() => {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (attemptActive) {
          clearTranscriptionTimers();
        }
      });
    return () => {
      attemptActive = false;
      if (abortControllerRef.current === controller) {
        controller.abort();
        abortControllerRef.current = null;
      }
      clearTranscriptionTimers();
    };
  }, [audioBlob]);

  const providerLabel = useMemo(() => {
    if (isLoadingStatus) return "Voice: checking...";
    if (!voiceStatus) return statusMessage ? `Voice: ${statusMessage}` : "Voice unavailable";
    return voiceStatus.configured
      ? `Voice: ${voiceStatus.provider_label} ready`
      : voiceStatus.provider === "openai"
        ? "Voice: add OpenAI key"
        : "No transcription provider configured";
  }, [isLoadingStatus, statusMessage, voiceStatus]);

  function resetForRetry() {
    abortTranscription();
    setTranscript(null);
    setEditedText("");
    setStatusMessage(voiceStatus?.user_message ?? null);
    reset();
  }

  function beginRecording() {
    abortTranscription();
    setTranscript(null);
    setEditedText("");
    setStatusMessage(null);
    onLifecycleStatus?.({ stage: "listening", message: "Listening..." });
    void startRecording();
  }

  function cancelTranscription() {
    abortTranscription();
    setTranscript(null);
    setEditedText("");
    setStatusMessage("Transcription cancelled.");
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
    onLifecycleStatus?.({
      stage: "sending",
      message: "Transcript sent. Routing through Ask Zayn...",
      transcriptPreview: clean.slice(0, 180),
    });
    onTranscriptSubmit(clean);
    setStatusMessage("Sent. Routing through Ask Zayn...");
    window.setTimeout(() => {
      setTranscript(null);
      setEditedText("");
      reset();
      onLifecycleStatus?.({
        stage: "routing",
        message: "Ask Zayn is routing this command. Check the result card below.",
        transcriptPreview: clean.slice(0, 180),
      });
    }, 1200);
  }

  const isRecording = state === "recording";
  const isTranscribing = state === "transcribing";
  const isBusy = ["requesting_permission", "stopping", "transcribing", "submitting"].includes(state);
  const hasTranscript = Boolean(transcript);
  const transcriptionReady = voiceStatus?.supports_transcription === true;
  const isExpanded = isRecording || isTranscribing || hasTranscript || state === "failed" || Boolean(error);

  return (
    <div className={`voice-ptt${isExpanded ? " voice-ptt-expanded" : " voice-ptt-compact"}`} aria-label="Push-to-talk voice input">
      <div className="voice-ptt-head">
        <div>
          {isExpanded && <span className="voice-ptt-kicker">Voice</span>}
          <strong>{providerLabel}</strong>
        </div>
        <span className={`voice-ptt-status voice-ptt-status-${state}`}>
          {isRecording ? formatElapsed(elapsedMs) : state.replace(/_/g, " ")}
        </span>
      </div>

      {isExpanded && <p className="voice-ptt-help">
        Zayn shows the transcript before it acts. After Send, the lifecycle/result card stays visible below.
      </p>}

      {!hasTranscript && (
        <div className="voice-ptt-controls">
          <button
            type="button"
            className={`voice-ptt-talk${isRecording ? " recording" : ""}`}
            onClick={isRecording ? stopRecording : beginRecording}
            disabled={isBusy || (state === "unavailable" && !supported) || (!isRecording && voiceStatus !== null && !transcriptionReady)}
          >
            {isRecording ? "Stop" : state === "requesting_permission" ? "Allow mic..." : "Talk"}
          </button>
          {isRecording && (
            <button type="button" className="voice-ptt-secondary" onClick={cancelRecording}>
              Cancel
            </button>
          )}
          {isTranscribing && (
            <button type="button" className="voice-ptt-secondary" onClick={cancelTranscription}>
              Cancel
            </button>
          )}
          {state === "failed" && (
            <button type="button" className="voice-ptt-secondary" onClick={resetForRetry}>
              Retry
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
          <label htmlFor="voice-transcript-edit">Heard</label>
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
