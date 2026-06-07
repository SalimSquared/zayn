import { useState, useRef, useCallback, useEffect, useMemo } from "react";

const SPEECH_THRESHOLD = 0.005; // Lowered RMS threshold for speech
const SILENCE_MS_ENDPOINT = 1800; // 1.8s of silence to endpoint
const MAX_DURATION_MS = 60000; // 60s max command
const INITIAL_SILENCE_TIMEOUT_MS = 15000; // Cancel if no speech within 15s

function chooseMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/wav",
  ];
  if (typeof window === "undefined" || !window.MediaRecorder) return "";
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? "";
}

export interface WakeCommandCaptureOptions {
  deviceId?: string;
  silenceMsEndpoint?: number;
  maxDurationMs?: number;
  initialSilenceTimeoutMs?: number;
  onSpeechStarted?: () => void;
  onEndpointed?: () => void;
  onTimeout?: () => void;
}

export function useWakeCommandCapture(options?: WakeCommandCaptureOptions) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [hasSpeech, setHasSpeech] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string>("");

  const stateRef = useRef({
    hasSpeech: false,
    silenceStart: 0,
    startTime: 0,
  });

  const animFrameRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const initTimerRef = useRef<number | null>(null);
  const isStoppingRef = useRef(false);
  const silenceMsEndpoint = options?.silenceMsEndpoint ?? SILENCE_MS_ENDPOINT;
  const maxDurationMs = options?.maxDurationMs ?? MAX_DURATION_MS;
  const initialSilenceTimeoutMs = options?.initialSilenceTimeoutMs ?? INITIAL_SILENCE_TIMEOUT_MS;

  const clearTimers = useCallback(() => {
    if (maxTimerRef.current !== null) window.clearTimeout(maxTimerRef.current);
    if (initTimerRef.current !== null) window.clearTimeout(initTimerRef.current);
    if (animFrameRef.current !== null) window.cancelAnimationFrame(animFrameRef.current);
    maxTimerRef.current = null;
    initTimerRef.current = null;
    animFrameRef.current = null;
  }, []);

  const cleanup = useCallback(() => {
    clearTimers();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioCtxRef.current?.state !== "closed") {
      audioCtxRef.current?.close().catch(() => {});
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
    recorderRef.current = null;
    isStoppingRef.current = false;
    setIsCapturing(false);
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      // Full cleanup on unmount
      if (maxTimerRef.current !== null) window.clearTimeout(maxTimerRef.current);
      if (initTimerRef.current !== null) window.clearTimeout(initTimerRef.current);
      if (animFrameRef.current !== null) window.cancelAnimationFrame(animFrameRef.current);
      
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (audioCtxRef.current?.state !== "closed") {
        audioCtxRef.current?.close().catch(() => {});
      }
    };
  }, []);

  const stopCapture = useCallback(() => {
    if (isStoppingRef.current || !recorderRef.current) return;
    isStoppingRef.current = true;
    
    try {
      if (recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    } catch (e) {
      console.error("Failed to stop MediaRecorder", e);
    }
    
    // The onstop event will handle cleanup and setting the audioBlob
  }, []);

  // Separate effect for device ID changes
  useEffect(() => {
    if (isCapturing) {
       stopCapture();
    }
  }, [options?.deviceId, isCapturing, stopCapture]);

  const cancelCapture = useCallback(() => {
    chunksRef.current = [];
    stopCapture();
  }, [stopCapture]);

  const processAudio = useCallback(() => {
    if (!analyserRef.current || isStoppingRef.current) return;

    const dataArray = new Float32Array(analyserRef.current.fftSize);
    analyserRef.current.getFloatTimeDomainData(dataArray);

    // Calculate RMS
    let sumSquares = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sumSquares += dataArray[i] * dataArray[i];
    }
    const rms = Math.sqrt(sumSquares / dataArray.length);

    const now = Date.now();
    const st = stateRef.current;

    if (rms > SPEECH_THRESHOLD) {
      if (!st.hasSpeech) {
        st.hasSpeech = true;
        setHasSpeech(true);
        if (initTimerRef.current !== null) {
          window.clearTimeout(initTimerRef.current);
          initTimerRef.current = null;
        }
        optionsRef.current?.onSpeechStarted?.();
      }
      st.silenceStart = 0;
    } else if (st.hasSpeech) {
      if (st.silenceStart === 0) {
        st.silenceStart = now;
      } else if (now - st.silenceStart > silenceMsEndpoint) {
        // Endpoint reached
        isStoppingRef.current = true;
        optionsRef.current?.onEndpointed?.();
        stopCapture();
        return;
      }
    }

    animFrameRef.current = window.requestAnimationFrame(processAudio);
  }, [silenceMsEndpoint, stopCapture]);

  const startCapture = useCallback(async (initialSilenceTimeoutMsOverride?: number) => {
    cleanup();
    setError(null);
    setAudioBlob(null);
    setHasSpeech(false);
    stateRef.current = { hasSpeech: false, silenceStart: 0, startTime: Date.now() };
    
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

      streamRef.current = stream;
      
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeType = chooseMimeType();
      mimeTypeRef.current = mimeType;
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current || "audio/webm" });
          setAudioBlob(blob);
        }
        cleanup();
      };

      recorder.start(100); // 100ms chunks
      setIsCapturing(true);

      // Start timers
      maxTimerRef.current = window.setTimeout(() => {
        optionsRef.current?.onEndpointed?.();
        stopCapture();
      }, maxDurationMs);

      const appliedSilenceTimeout = initialSilenceTimeoutMsOverride ?? initialSilenceTimeoutMs;
      initTimerRef.current = window.setTimeout(() => {
        optionsRef.current?.onTimeout?.();
        cancelCapture();
      }, appliedSilenceTimeout);

      // Start processing loop
      animFrameRef.current = window.requestAnimationFrame(processAudio);

    } catch (err) {
      console.error("Failed to start command capture", err);
      setError(err instanceof Error ? err.message : String(err));
      cleanup();
    }
  }, [cleanup, processAudio, stopCapture, cancelCapture, maxDurationMs, initialSilenceTimeoutMs]);

  const mimeType = mimeTypeRef.current;

  return useMemo(() => ({
    startCapture,
    stopCapture,
    cancelCapture,
    isCapturing,
    hasSpeech,
    audioBlob,
    error,
    mimeType
  }), [startCapture, stopCapture, cancelCapture, isCapturing, hasSpeech, audioBlob, error, mimeType]);
}
