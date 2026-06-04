import type { ActiveSurface } from "../assistant/actionTypes";

export type VoiceState =
  | "idle"
  | "requesting_permission"
  | "ready"
  | "recording"
  | "stopping"
  | "transcribing"
  | "transcript_ready"
  | "transcript_editing"
  | "submitting"
  | "completed"
  | "failed"
  | "unavailable";

export type VoiceInputSource =
  | "companion_push_to_talk"
  | "future_home_voice"
  | "future_global_hotkey"
  | "future_wake_word";

export type VoicePermissionStatus =
  | "unknown"
  | "granted"
  | "denied"
  | "unavailable";

export interface VoiceSafety {
  explicit_user_initiated: boolean;
  background_listening: boolean;
  transcript_preview_required: boolean;
  auto_execute: boolean;
  wake_word_enabled?: boolean;
  clap_enabled?: boolean;
}

export interface VoiceStatusResponse {
  status: "ready" | "unavailable" | "error";
  provider: string;
  provider_label: string;
  configured: boolean;
  supports_transcription: boolean;
  user_message: string;
  safety: VoiceSafety;
  retention?: {
    audio_saved_permanently: boolean;
    transcript_treated_like_typed_command: boolean;
  };
}

export interface VoiceTranscriptionResponse {
  status: "ok" | "unavailable" | "error";
  text: string;
  provider: string;
  confidence?: number | null;
  duration_ms?: number | null;
  source?: VoiceInputSource | string;
  surface?: ActiveSurface | string;
  user_message?: string | null;
}

export interface VoiceTranscript {
  id: string;
  text: string;
  rawText: string;
  editedText: string;
  confidence?: number | null;
  durationMs?: number | null;
  createdAt: string;
  provider: string;
  source: VoiceInputSource;
  surface: ActiveSurface;
  contextSnapshotSummary?: string | null;
  status: "ready" | "edited" | "submitted" | "discarded";
}

export const VOICE_SAFETY: VoiceSafety = {
  explicit_user_initiated: true,
  background_listening: false,
  transcript_preview_required: true,
  auto_execute: false,
  wake_word_enabled: false,
  clap_enabled: false,
};

