// Segment-level playback for KalamReader.
//
// A small, self-contained controller around a single HTMLAudioElement: it
// requests Zayn TTS for one segment at a time, plays it, and auto-advances to
// the next segment when the audio ends. Plain React state + refs — no store.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateSegmentTts } from "./api/client";
import { messageOf } from "./format";
import type { Segment } from "./types";

export const PLAYBACK_RATES = [0.85, 1, 1.15, 1.25, 1.5] as const;

export interface PlaybackController {
  activeSegmentId: string | null;
  activeIndex: number;
  totalSegments: number;
  isPlaying: boolean;
  isGeneratingAudio: boolean;
  isPaused: boolean;
  hasFinished: boolean;
  playbackRate: number;
  playbackError: string | null;
  /** Select a segment: jump-and-play while listening, select-only when idle. */
  selectSegment: (segmentId: string) => void;
  /** Play / pause / resume / start-from-first depending on current state. */
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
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
  const [autoAdvanceEnabled] = useState(true);

  // Refs mirror the latest values so the (once-attached) audio event handlers
  // and the stable callbacks always see current data.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);
  const segmentsRef = useRef(segments);
  const documentIdRef = useRef(documentId);
  const rateRef = useRef(playbackRate);
  const activeIdRef = useRef<string | null>(activeSegmentId);
  const autoAdvanceRef = useRef(autoAdvanceEnabled);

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

  // Request audio for one segment and play it. A request token guards against
  // races when the user skips quickly: a superseded request is dropped.
  const playSegment = useCallback(async (segmentId: string) => {
    const docId = documentIdRef.current;
    if (!docId) return;
    const requestId = ++requestIdRef.current;

    setActiveSegmentId(segmentId);
    setHasFinished(false);
    setPlaybackError(null);
    setIsGeneratingAudio(true);
    setIsPlaying(false);

    const audio = getAudio();
    audio.pause();

    try {
      const response = await generateSegmentTts(docId, segmentId);
      if (requestId !== requestIdRef.current) return;
      if (response.cached) {
        console.info(
          `[KalamReader] segment ${segmentId}: audio loaded from cache.`,
        );
      }
      audio.src = response.audio_url;
      audio.playbackRate = rateRef.current;
      setLoadedSegmentId(segmentId);
      setIsGeneratingAudio(false);
      await audio.play();
      if (requestId !== requestIdRef.current) return;
      setIsPlaying(true);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setIsGeneratingAudio(false);
      setIsPlaying(false);
      setPlaybackError(messageOf(error));
    }
  }, []);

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
      setPlaybackError("KalamReader could not play this audio segment.");
    }
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
    };
  }, [playSegment]);

  // Reset playback whenever the open document changes.
  useEffect(() => {
    requestIdRef.current += 1;
    audioRef.current?.pause();
    setActiveSegmentId(null);
    setLoadedSegmentId(null);
    setIsPlaying(false);
    setIsGeneratingAudio(false);
    setHasFinished(false);
    setPlaybackError(null);
  }, [documentId]);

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
        .then(() => setIsPlaying(true))
        .catch((error) => setPlaybackError(messageOf(error)));
      return;
    }
    // Otherwise generate and play (the active segment, or the first one).
    void playSegment(activeIdRef.current ?? segs[0].id);
  }, [isPlaying, isGeneratingAudio, loadedSegmentId, hasFinished, playSegment]);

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
    playbackRate,
    playbackError,
    selectSegment,
    togglePlay,
    next,
    previous,
    changeRate,
    dismissError,
  };
}
