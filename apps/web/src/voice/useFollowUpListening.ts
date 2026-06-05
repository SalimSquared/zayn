import { useState, useCallback } from "react";
import { useWakeCommandCapture } from "./useWakeCommandCapture";
import type { LastVoiceResultContext } from "./voicePresenceTypes";

export interface FollowUpListeningOptions {
  deviceId?: string;
  onSpeechStarted?: () => void;
  onEndpointed?: () => void;
  onTimeout?: () => void;
}

export function useFollowUpListening(options?: FollowUpListeningOptions) {
  const [context, setContext] = useState<LastVoiceResultContext | null>(null);
  
  const capture = useWakeCommandCapture({
    deviceId: options?.deviceId,
    onSpeechStarted: options?.onSpeechStarted,
    onEndpointed: options?.onEndpointed,
    onTimeout: options?.onTimeout,
  });

  const startFollowUpListening = useCallback((newContext: LastVoiceResultContext) => {
    setContext(newContext);
    capture.startCapture();
  }, [capture]);

  const stopFollowUpListening = useCallback(() => {
    capture.stopCapture();
  }, [capture]);

  const cancelFollowUp = useCallback(() => {
    capture.cancelCapture();
    setContext(null);
  }, [capture]);

  return {
    ...capture,
    context,
    startFollowUpListening,
    stopFollowUpListening,
    cancelFollowUp,
    isFollowUpListening: capture.isCapturing,
  };
}
