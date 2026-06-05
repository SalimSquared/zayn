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
};
