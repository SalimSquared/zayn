import { useCallback, useRef, useState, useMemo } from "react";
import { transcribeVoiceAudio } from "../api/client";
import type { ActiveSurface } from "../assistant/actionTypes";
import type { VoiceTranscript } from "./voiceTypes";

export type VoiceV2State = "idle" | "recording" | "transcribing" | "error";

export function useVoiceV2Cartesia(activeSurface: ActiveSurface) {
  const [state, setState] = useState<VoiceV2State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<VoiceTranscript | null>(null);
  const [diagnostics, setDiagnostics] = useState<{
    blobSize?: number;
    mimeType?: string;
    duration?: number;
    provider?: string;
    model?: string;
    endpoint?: string;
  } | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }, []);

  const start = useCallback(async () => {
    setState("idle");
    setError(null);
    setTranscript(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: recorder.mimeType });
        const duration = Date.now() - startTimeRef.current;
        
        setDiagnostics({
          blobSize: audioBlob.size,
          mimeType: recorder.mimeType,
          duration,
        });

        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
        
        if (audioBlob.size < 100) {
          setState("error");
          setError("Audio recording was too short.");
          return;
        }

        setState("transcribing");
        try {
          const res = await transcribeVoiceAudio(audioBlob, {
            source: "wake_command", // Using existing source for compatibility
            surface: activeSurface,
            mimeType: recorder.mimeType,
          });

          if (res.status === "completed" || res.status === "ok") {
            setDiagnostics(prev => ({
              ...prev,
              provider: res.provider_label ?? res.provider,
              model: res.model,
              endpoint: res.endpoint,
            }));
            setTranscript({
              id: `v2_${Date.now()}`,
              text: res.text,
              rawText: res.text,
              editedText: res.text,
              confidence: res.confidence ?? null,
              durationMs: res.duration_ms ?? 0,
              createdAt: new Date().toISOString(),
              provider: res.provider_label ?? res.provider,
              source: "wake_command",
              surface: activeSurface,
              status: "ready",
            });
            setState("idle");
          } else {
            throw new Error(res.user_message || "Transcription failed.");
          }
        } catch (err) {
          setState("error");
          setError(err instanceof Error ? err.message : String(err));
        }
      };

      recorder.start();
      startTimeRef.current = Date.now();
      setState("recording");
    } catch (err) {
      console.error("Failed to start voice capture", err);
      setState("error");
      setError("Microphone access denied or unavailable.");
    }
  }, [activeSurface]);

  const reset = useCallback(() => {
    setState("idle");
    setError(null);
    setTranscript(null);
  }, []);

  return useMemo(() => ({
    state,
    error,
    transcript,
    diagnostics,
    start,
    stop,
    reset,
    isRecording: state === "recording",
    isTranscribing: state === "transcribing",
  }), [state, error, transcript, diagnostics, start, stop, reset]);
}
