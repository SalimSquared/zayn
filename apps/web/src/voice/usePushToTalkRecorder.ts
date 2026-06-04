import { useCallback, useEffect, useRef, useState } from "react";
import type { VoicePermissionStatus, VoiceState } from "./voiceTypes";

function chooseMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/wav",
  ];
  const mediaRecorder = window.MediaRecorder;
  if (!mediaRecorder) return "";
  return candidates.find((mimeType) => mediaRecorder.isTypeSupported(mimeType)) ?? "";
}

function errorMessageFor(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Microphone access was denied. Enable it in macOS Settings to use push-to-talk.";
    }
    if (error.name === "NotFoundError") {
      return "No microphone was found.";
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return "Push-to-talk could not start.";
}

export interface UsePushToTalkRecorderOptions {
  deviceId?: string;
}

export function usePushToTalkRecorder(options?: UsePushToTalkRecorderOptions) {
  const [state, setState] = useState<VoiceState>("idle");
  const [permissionStatus, setPermissionStatus] =
    useState<VoicePermissionStatus>("unknown");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const cancelRef = useRef(false);

  const supported = typeof navigator !== "undefined"
    && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof window !== "undefined"
    && Boolean(window.MediaRecorder);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimer();
    cleanupStream();
    recorderRef.current = null;
    chunksRef.current = [];
    startedAtRef.current = null;
    cancelRef.current = false;
    setAudioBlob(null);
    setElapsedMs(0);
    setError(null);
    setState(supported ? "idle" : "unavailable");
  }, [cleanupStream, clearTimer, supported]);

  useEffect(() => {
    if (!supported) {
      setPermissionStatus("unavailable");
      setState("unavailable");
    }
  }, [supported]);

  useEffect(() => () => {
    clearTimer();
    cleanupStream();
  }, [cleanupStream, clearTimer]);

  const startRecording = useCallback(async () => {
    if (!supported) {
      setPermissionStatus("unavailable");
      setState("unavailable");
      setError("This build does not expose browser microphone recording.");
      return;
    }
    if (state === "recording" || state === "requesting_permission") return;

    setError(null);
    setAudioBlob(null);
    setElapsedMs(0);
    setState("requesting_permission");
    try {
      const constraints: MediaStreamConstraints = {
        audio: options?.deviceId ? { deviceId: { exact: options.deviceId } } : true,
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        if (options?.deviceId) {
          console.warn("Requested device unavailable, falling back to default", err);
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw err;
        }
      }
      const selectedMime = chooseMimeType();
      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelRef.current = false;
      startedAtRef.current = Date.now();
      setMimeType(recorder.mimeType || selectedMime || "audio/webm");

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setError("Recording failed. Try again.");
        setState("failed");
      };
      recorder.onstop = () => {
        clearTimer();
        cleanupStream();
        if (cancelRef.current) {
          setAudioBlob(null);
          setState("idle");
          return;
        }
        const finalMime = recorder.mimeType || selectedMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size <= 0) {
          setAudioBlob(null);
          setError("I could not hear enough audio. Try again.");
          setState("failed");
          return;
        }
        setMimeType(finalMime);
        setAudioBlob(blob);
        setState("ready");
      };

      recorder.start();
      setPermissionStatus("granted");
      setState("recording");
      timerRef.current = window.setInterval(() => {
        if (startedAtRef.current !== null) {
          setElapsedMs(Date.now() - startedAtRef.current);
        }
      }, 150);
    } catch (err) {
      cleanupStream();
      const message = errorMessageFor(err);
      setError(message);
      setPermissionStatus(message.includes("denied") ? "denied" : "unavailable");
      setState("failed");
    }
  }, [cleanupStream, clearTimer, state, supported]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    setState("stopping");
    recorder.stop();
  }, []);

  const cancelRecording = useCallback(() => {
    cancelRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      reset();
    }
  }, [reset]);

  return {
    state,
    supported,
    permissionStatus,
    elapsedMs,
    audioBlob,
    mimeType,
    error,
    setState,
    setError,
    reset,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}

