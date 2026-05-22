// Segment-level playback for Zayn, with light preloading.
//
// A small controller around one HTMLAudioElement. It requests Zayn TTS for one
// segment at a time, plays it, auto-advances when audio ends, and — while a
// segment plays — quietly prepares the next 1-2 segments so they start fast.
// Plain React state + refs, no store.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateSegmentTts, getProgress, saveProgress } from "./api/client";
import { messageOf } from "./format";
import type { Segment, SegmentTtsResponse, TtsDiagnosticEntry } from "./types";

export const PLAYBACK_RATES = [0.85, 1, 1.15, 1.25, 1.5] as const;

/** How many upcoming segments to prepare while the current one plays. */
const PRELOAD_AHEAD = 2;

export type NextSegmentStatus = "none" | "preloading" | "ready";

/** Cache keys include the document id so segment ids never collide across
 *  documents (segment ids like "p1_b1_s1" are only unique within a document). */
const cacheKey = (documentId: string, segmentId: string): string =>
  `${documentId}::${segmentId}`;

export interface PlaybackController {
  activeSegmentId: string | null;
  activeIndex: number;
  totalSegments: number;
  isPlaying: boolean;
  isGeneratingAudio: boolean;
  isPaused: boolean;
  hasFinished: boolean;
  nextSegmentStatus: NextSegmentStatus;
  playbackRate: number;
  playbackError: string | null;
  latestTtsDiagnostic: TtsDiagnosticEntry | null;
  ttsDiagnosticsHistory: TtsDiagnosticEntry[];
  /** Select a segment: jump-and-play while listening, select-only when idle. */
  selectSegment: (segmentId: string) => void;
  /** Play / pause / resume / start-from-first depending on current state. */
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
  pause: () => void;
  changeRate: (rate: number) => void;
  dismissError: () => void;
}

export function usePlayback(
  documentId: string | null,
  segments: Segment[],
): PlaybackController {
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [loadedSegmentId, setLoadedSegmentId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [hasFinished, setHasFinished] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [latestTtsDiagnostic, setLatestTtsDiagnostic] =
    useState<TtsDiagnosticEntry | null>(null);
  const [ttsDiagnosticsHistory, setTtsDiagnosticsHistory] = useState<
    TtsDiagnosticEntry[]
  >([]);
  const [nextSegmentStatus, setNextSegmentStatus] =
    useState<NextSegmentStatus>("none");
  const [autoAdvanceEnabled] = useState(true);

  // Refs mirror the latest values so the (once-attached) audio handlers and
  // the stable callbacks always see current data.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);
  const segmentsRef = useRef(segments);
  const documentIdRef = useRef(documentId);
  const rateRef = useRef(playbackRate);
  const activeIdRef = useRef<string | null>(activeSegmentId);
  const autoAdvanceRef = useRef(autoAdvanceEnabled);

  // Preload state lives in refs (lookups must not trigger re-renders):
  //  - preloadCache: completed TTS responses, keyed by document::segment
  //  - inflight: in-flight TTS promises, keyed the same way (de-dupes requests)
  //  - immediateNextId: the segment id that is "next" for what is playing now
  const preloadCacheRef = useRef<Map<string, SegmentTtsResponse>>(new Map());
  const inflightRef = useRef<Map<string, Promise<SegmentTtsResponse>>>(
    new Map(),
  );
  const immediateNextIdRef = useRef<string | null>(null);

  segmentsRef.current = segments;
  documentIdRef.current = documentId;
  rateRef.current = playbackRate;
  activeIdRef.current = activeSegmentId;
  autoAdvanceRef.current = autoAdvanceEnabled;

  function getAudio(): HTMLAudioElement {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    return audioRef.current;
  }

  const recordTtsDiagnostic = useCallback((entry: TtsDiagnosticEntry) => {
    setLatestTtsDiagnostic(entry);
    setTtsDiagnosticsHistory((current) => [entry, ...current].slice(0, 5));
  }, []);

  // Get TTS for a segment, reusing a completed or in-flight request so the
  // same segment is never POSTed twice at once.
  const obtainSegmentAudio = useCallback(
    (docId: string, segmentId: string): Promise<SegmentTtsResponse> => {
      const key = cacheKey(docId, segmentId);
      const cached = preloadCacheRef.current.get(key);
      if (cached) {
        return Promise.resolve({
          ...cached,
          cached: true,
          timings: cached.timings
            ? {
                ...cached.timings,
                model_load_ms: 0,
                generation_ms: 0,
                save_ms: 0,
                total_ms: 0,
                real_time_factor: null,
              }
            : cached.timings,
        });
      }
      const existing = inflightRef.current.get(key);
      if (existing) return existing;
      const promise = generateSegmentTts(docId, segmentId);
      inflightRef.current.set(key, promise);
      promise
        .then((response) => preloadCacheRef.current.set(key, response))
        .catch(() => {
          /* leave uncached — it will generate on demand if reached */
        })
        .finally(() => inflightRef.current.delete(key));
      return promise;
    },
    [],
  );

  // Quietly prepare one upcoming segment in the background.
  const preloadSegment = useCallback(
    (docId: string, segmentId: string) => {
      const key = cacheKey(docId, segmentId);
      if (preloadCacheRef.current.has(key)) {
        if (segmentId === immediateNextIdRef.current) {
          setNextSegmentStatus("ready");
        }
        return;
      }
      if (inflightRef.current.has(key)) return; // already preparing
      void obtainSegmentAudio(docId, segmentId)
        .then((response) => {
          if (response.timings) {
            recordTtsDiagnostic({
              timestamp: new Date().toISOString(),
              source: "playback",
              document_id: docId,
              segment_id: segmentId,
              cached: response.cached,
              duration_ms: response.duration_ms,
              timings: response.timings,
            });
          }
          console.info(`[Zayn] preloaded segment ${segmentId}.`);
          if (segmentId === immediateNextIdRef.current) {
            setNextSegmentStatus("ready");
          }
        })
        .catch(() => {
          if (segmentId === immediateNextIdRef.current) {
            setNextSegmentStatus("none");
          }
        });
    },
    [obtainSegmentAudio, recordTtsDiagnostic],
  );

  // Load progress when document changes
  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    
    getProgress(documentId).then(progress => {
      if (cancelled) return;
      if (progress.active_segment_id) {
        setActiveSegmentId(progress.active_segment_id);
      }
      if (progress.playback_rate && PLAYBACK_RATES.includes(progress.playback_rate as any)) {
        setPlaybackRate(progress.playback_rate);
        if (audioRef.current) {
          audioRef.current.playbackRate = progress.playback_rate;
        }
      }
    }).catch(err => {
      console.warn("[Zayn] Failed to load reading progress", err);
    });
    
    return () => { cancelled = true; };
  }, [documentId]);

  // Save progress when active segment or rate changes
  useEffect(() => {
    if (!documentId) return;
    const currentRate = rateRef.current;
    const currentActiveId = activeIdRef.current;
    
    const timer = setTimeout(() => {
      saveProgress(documentId, {
        active_segment_id: currentActiveId,
        playback_rate: currentRate,
      }).catch(err => console.warn("[Zayn] Failed to save progress", err));
    }, 1000); // Debounce saves
    
    return () => clearTimeout(timer);
  }, [documentId, activeSegmentId, playbackRate]);

  // After a segment starts playing, prepare the next PRELOAD_AHEAD segments.
  const schedulePreload = useCallback(
    (playingSegmentId: string) => {
      const docId = documentIdRef.current;
      const segs = segmentsRef.current;
      if (!docId) return;
      const index = segs.findIndex((s) => s.id === playingSegmentId);
      if (index < 0) return;

      const nextSegment = segs[index + 1];
      immediateNextIdRef.current = nextSegment ? nextSegment.id : null;
      if (!nextSegment) {
        setNextSegmentStatus("none");
        return;
      }
      const nextReady = preloadCacheRef.current.has(
        cacheKey(docId, nextSegment.id),
      );
      setNextSegmentStatus(nextReady ? "ready" : "preloading");

      for (let offset = 1; offset <= PRELOAD_AHEAD; offset += 1) {
        const upcoming = segs[index + offset];
        if (upcoming) preloadSegment(docId, upcoming.id);
      }
    },
    [preloadSegment],
  );

  // Request audio for one segment and play it. A request token guards against
  // races when the user skips quickly: a superseded request is dropped.
  const playSegment = useCallback(
    async (segmentId: string) => {
      const docId = documentIdRef.current;
      if (!docId) return;
      const requestId = ++requestIdRef.current;

      setActiveSegmentId(segmentId);
      setHasFinished(false);
      setPlaybackError(null);
      setNextSegmentStatus("none");
      setIsGeneratingAudio(true);
      setIsPlaying(false);

      const audio = getAudio();
      audio.pause();

      try {
        const response = await obtainSegmentAudio(docId, segmentId);
        if (requestId !== requestIdRef.current) return;
        if (response.timings) {
          console.info(`[Zayn] segment ${segmentId} TTS timings`, response.timings);
          recordTtsDiagnostic({
            timestamp: new Date().toISOString(),
            source: "playback",
            document_id: docId,
            segment_id: segmentId,
            cached: response.cached,
            duration_ms: response.duration_ms,
            timings: response.timings,
          });
        }
        if (response.cached) {
          console.info(
            `[Zayn] segment ${segmentId}: backend cache hit.`,
          );
        }
        audio.src = response.audio_url;
        audio.playbackRate = rateRef.current;
        setLoadedSegmentId(segmentId);
        setIsGeneratingAudio(false);
        await audio.play();
        if (requestId !== requestIdRef.current) return;
        setIsPlaying(true);
        schedulePreload(segmentId);
      } catch (error) {
        if (requestId !== requestIdRef.current) return;
        setIsGeneratingAudio(false);
        setIsPlaying(false);
        setPlaybackError(messageOf(error));
      }
    },
    [obtainSegmentAudio, recordTtsDiagnostic, schedulePreload],
  );

  // Attach audio event handlers once.
  useEffect(() => {
    const audio = getAudio();
    function handleEnded() {
      setIsPlaying(false);
      if (!autoAdvanceRef.current) return;
      const segs = segmentsRef.current;
      const index = segs.findIndex((s) => s.id === activeIdRef.current);
      if (index >= 0 && index + 1 < segs.length) {
        void playSegment(segs[index + 1].id);
      } else {
        setHasFinished(true);
      }
    }
    function handleError() {
      if (!audio.currentSrc) return;
      setIsPlaying(false);
      setIsGeneratingAudio(false);
      setPlaybackError("Zayn could not play this audio segment.");
    }
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
    };
  }, [playSegment]);

  // Reset playback (and drop preload caches) whenever the segment set changes —
  // i.e. a new document is opened, or filters are re-applied to the current one.
  useEffect(() => {
    requestIdRef.current += 1;
    audioRef.current?.pause();
    preloadCacheRef.current.clear();
    inflightRef.current.clear();
    immediateNextIdRef.current = null;
    setActiveSegmentId(null);
    setLoadedSegmentId(null);
    setIsPlaying(false);
    setIsGeneratingAudio(false);
    setHasFinished(false);
    setPlaybackError(null);
    setNextSegmentStatus("none");
  }, [segments]);

  // Stop audio if the app unmounts.
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const togglePlay = useCallback(() => {
    const segs = segmentsRef.current;
    if (segs.length === 0 || isGeneratingAudio) return;
    const audio = getAudio();

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    // Resume if audio for the active segment is already loaded and paused.
    if (
      loadedSegmentId !== null &&
      loadedSegmentId === activeIdRef.current &&
      !hasFinished
    ) {
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
          if (activeIdRef.current) schedulePreload(activeIdRef.current);
        })
        .catch((error) => setPlaybackError(messageOf(error)));
      return;
    }
    // Otherwise generate and play (the active segment, or the first one).
    void playSegment(activeIdRef.current ?? segs[0].id);
  }, [
    isPlaying,
    isGeneratingAudio,
    loadedSegmentId,
    hasFinished,
    playSegment,
    schedulePreload,
  ]);

  const next = useCallback(() => {
    const segs = segmentsRef.current;
    if (segs.length === 0 || isGeneratingAudio) return;
    const index = segs.findIndex((s) => s.id === activeIdRef.current);
    const targetIndex = index + 1; // index === -1 -> start at 0
    if (targetIndex < segs.length) {
      void playSegment(segs[targetIndex].id);
    } else {
      getAudio().pause();
      setIsPlaying(false);
      setHasFinished(true);
    }
  }, [isGeneratingAudio, playSegment]);

  const previous = useCallback(() => {
    const segs = segmentsRef.current;
    if (segs.length === 0 || isGeneratingAudio) return;
    const index = segs.findIndex((s) => s.id === activeIdRef.current);
    const targetIndex = index <= 0 ? 0 : index - 1;
    void playSegment(segs[targetIndex].id);
  }, [isGeneratingAudio, playSegment]);

  const pause = useCallback(() => {
    requestIdRef.current += 1;
    audioRef.current?.pause();
    setIsPlaying(false);
    setIsGeneratingAudio(false);
  }, []);

  const selectSegment = useCallback(
    (segmentId: string) => {
      // While listening, clicking a segment jumps there and plays it.
      if (isPlaying) {
        void playSegment(segmentId);
        return;
      }
      // While idle, clicking only selects (Play will then generate it).
      requestIdRef.current += 1;
      audioRef.current?.pause();
      setActiveSegmentId(segmentId);
      setIsPlaying(false);
      setIsGeneratingAudio(false);
      setHasFinished(false);
      setPlaybackError(null);
      setNextSegmentStatus("none");
    },
    [isPlaying, playSegment],
  );

  const changeRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const dismissError = useCallback(() => setPlaybackError(null), []);

  const activeIndex = useMemo(
    () => segments.findIndex((s) => s.id === activeSegmentId),
    [segments, activeSegmentId],
  );

  const isPaused =
    loadedSegmentId !== null &&
    loadedSegmentId === activeSegmentId &&
    !isPlaying &&
    !isGeneratingAudio &&
    !hasFinished;

  return {
    activeSegmentId,
    activeIndex,
    totalSegments: segments.length,
    isPlaying,
    isGeneratingAudio,
    isPaused,
    hasFinished,
    nextSegmentStatus,
    playbackRate,
    playbackError,
    latestTtsDiagnostic,
    ttsDiagnosticsHistory,
    selectSegment,
    togglePlay,
    next,
    previous,
    pause,
    changeRate,
    dismissError,
  };
}
