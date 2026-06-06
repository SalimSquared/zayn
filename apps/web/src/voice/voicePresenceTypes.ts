export type BackgroundWakeStatus = 
  | "off"
  | "active"
  | "paused"
  | "setup_required"
  | "mic_unavailable"
  | "model_missing"
  | "listening_local_only"
  | "waking_showing_window"
  | "error";

export type WakeIgnoredReason =
  | "global_wake_disabled"
  | "wake_paused"
  | "duplicate_cooldown"
  | "zayn_speaking"
  | "command_capture_active"
  | "transcript_preview_open"
  | "conversation_active"
  | "setup_required"
  | "mic_unavailable"
  | "model_missing"
  | "window_focus_pending"
  | "app_quitting";

export interface BackgroundWakeDiagnostics {
  status: BackgroundWakeStatus;
  providerReady: boolean;
  micLabel?: string;
  activeModel?: string;
  activeModelLabel?: string;
  activeModelType?: string;
  lastWakeAt?: string;
  lastIgnoredReason?: WakeIgnoredReason;
  duplicateSuppressionCount: number;
  focusAttemptCount: number;
  focusFailureCount: number;
  pollingActive: boolean;
  workerRunning: boolean;
}

export type VoicePresenceState =
  | "off"
  | "ready"
  | "wake_listening"
  | "wake_detected"
  | "greeting"
  | "speaking"
  | "command_listening"
  | "speech_detected"
  | "endpoint_waiting"
  | "command_captured"
  | "transcribing"
  | "transcript_ready"
  | "result_speaking"
  | "followup_listening"
  | "followup_speech_detected"
  | "followup_endpoint_waiting"
  | "followup_transcribing"
  | "followup_preview"
  | "paused"
  | "sleeping"
  | "error"
  | "unavailable";

export type VoicePresenceEvent =
  | { type: "presence.enabled" }
  | { type: "presence.disabled" }
  | { type: "wake.listening" }
  | { type: "wake.detected"; phrase?: string; confidence?: number }
  | { type: "greeting.started"; phrase: string }
  | { type: "greeting.finished" }
  | { type: "wake.paused_for_tts" }
  | { type: "wake.resumed" }
  | { type: "command.listening.started" }
  | { type: "command.speech.started" }
  | { type: "command.speech.ended" }
  | { type: "command.endpoint.timeout" }
  | { type: "command.capture.started" }
  | { type: "command.capture.stopped" }
  | { type: "command.capture.cancelled" }
  | { type: "command.transcription.started" }
  | { type: "command.transcription.completed" }
  | { type: "command.transcription.failed" }
  | { type: "command.transcript.previewed" }
  | { type: "followup.listening.started" }
  | { type: "followup.speech.started" }
  | { type: "followup.speech.ended" }
  | { type: "followup.timeout" }
  | { type: "followup.transcription.started" }
  | { type: "followup.transcription.completed" }
  | { type: "followup.previewed" }
  | { type: "followup.cancelled" }
  | { type: "followup.submitted" }
  | { type: "presence.error"; message: string }
  | { type: "presence.unavailable"; reason: string };

export type VoiceActionEventType =
  | "voice.wake.listening"
  | "voice.wake.detected"
  | "voice.greeting.started"
  | "voice.greeting.finished"
  | "voice.command.listening"
  | "voice.speech.started"
  | "voice.speech.ended"
  | "voice.transcription.started"
  | "voice.transcription.completed"
  | "voice.transcript.previewed"
  | "voice.command.submitted"
  | "voice.intent.understanding"
  | "voice.action.planning"
  | "voice.action.preview"
  | "voice.confirmation.required"
  | "voice.action.executing"
  | "voice.action.succeeded"
  | "voice.action.failed"
  | "voice.action.cancelled"
  | "voice.action.blocked"
  | "voice.result.speaking.started"
  | "voice.result.speaking.finished"
  | "voice.followup.listening.started"
  | "voice.followup.speech.started"
  | "voice.followup.speech.ended"
  | "voice.followup.timeout"
  | "voice.followup.transcription.started"
  | "voice.followup.transcription.completed"
  | "voice.followup.previewed"
  | "voice.followup.cancelled"
  | "voice.followup.submitted"
  | "voice.conversation.started"
  | "voice.conversation.paused"
  | "voice.conversation.resumed"
  | "voice.conversation.ended"
  | "voice.conversation.followup_listening"
  | "voice.conversation.timeout"
  | "voice.speech.stopped"
  | "voice.speech.interrupted"
  | "voice.turn.control_detected"
  | "voice.research.context_resolving"
  | "voice.research.project_found"
  | "voice.research.sources_loading"
  | "voice.research.sources_selected"
  | "voice.research.searching_local_sources"
  | "voice.research.comparing"
  | "voice.research.finding_tensions"
  | "voice.research.synthesizing"
  | "voice.research.preview_ready"
  | "voice.research.needs_clarification"
  | "voice.research.save_preview_ready"
  | "voice.research.done"
  | "voice.research.failed"
  | "voice.tts.started"
  | "voice.tts.finished"
  | "voice.error"
  | "voice.sleeping";

export type VoiceActionEvent = {
  id: string;
  type: VoiceActionEventType;
  label: string;
  detail?: string;
  level?: "info" | "success" | "warning" | "error";
  at: string;
  source?: "wake" | "push_to_talk" | "typed" | "system";
  planId?: string;
  actionId?: string;
};

export type LastVoiceResultContext = {
  source: "wake_command" | "push_to_talk" | "typed";
  lastTranscriptPreview?: string;
  lastActionId?: string;
  lastPlanId?: string;
  lastResultStatus?: string;
  lastResultTitle?: string;
  lastResultSummary?: string;
  selectedDocumentId?: string | null;
  selectedPassagePreview?: string;
  activeProjectId?: string | null;
  createdAt: string;
};

export type WakeProviderStatus =
  | "idle"
  | "initializing"
  | "listening"
  | "detected"
  | "paused"
  | "stopped"
  | "error"
  | "unavailable";

export type WakeDetectionEvent = {
  phrase: string;
  confidence?: number;
  at: string;
};

export type WakeProviderOptions = {
  deviceId?: string;
  phrase: string;
  onDetected: (event: WakeDetectionEvent) => void;
  onStatus?: (status: WakeProviderStatus) => void;
  onError?: (error: Error) => void;
};

export type WakeProvider = {
  name: string;
  kind: "local_browser" | "local_tauri" | "local_python" | "manual_test";
  start(options: WakeProviderOptions): Promise<void>;
  stop(): Promise<void>;
  pause?(): Promise<void>;
  resume?(): Promise<void>;
  triggerWake?(): void;
};
