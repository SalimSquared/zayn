# Zayn Cartesia Migration Audit (CART-0)

## A. Executive Summary
This audit outlines the strategic migration of Zayn's voice layer to **Cartesia**, a high-performance voice AI platform. Cartesia's **Sonic** (TTS) and **Ink** (STT) models are designed for ultra-low latency and natural conversational interactions, making them an ideal fit for Zayn's "Assistant-first" OS vision.

The migration will be performed incrementally to ensure the recently stabilized Core V1 voice loop (push-to-talk, transcript review, and spoken feedback) remains robust throughout the transition. Azure Speech and OpenAI Transcription will remain available as fallbacks and benchmark references.

---

## B. Current Zayn Voice Provider Map

### 1. Push-to-Talk STT (Transcription)
-   **Frontend**: `useWakeCommandCapture` handles recording. `api/client.ts` (`transcribeVoiceAudio`) sends audio to the backend.
-   **Backend Route**: `/voice/transcribe` (in `engine/api/routes/voice.py`).
-   **Service Layer**: `engine/voice/transcription.py` dispatches to providers.
-   **Current Provider**: `engine/voice/openai_provider.py` (OpenAI Whisper).
-   **Settings**: Stored in `voice_input` section of `local_settings.json`.

### 2. Speech Output TTS (Sonic Replacement)
-   **Frontend**: `useVoicePresenceSpeech` handles playback.
-   **Trigger**: Real command results in `CompanionShell` call `wakePresence.speakActionResult`.
-   **Backend Route**: `/tts/segments` or `/tts/messages` (in `engine/api/routes/tts.py`).
-   **Service Layer**: `engine/tts/service.py` handles chunking, caching, and provider selection.
-   **Current Provider**: `engine/tts/azure_speech_service.py` (Azure Ollie).
-   **Caching**: `engine/storage/audio_store.py` manages local `.wav` / `.mp3` files.

---

## C. Cartesia Capability Map

| Feature | Cartesia Sonic (TTS) | Cartesia Ink (STT) |
| :--- | :--- | :--- |
| **Model** | `sonic-3.5` (Recommended) | `ink-2` (Recommended) |
| **Latency** | Sub-100ms (Sonic-Turbo for ~40ms) | Low-latency streaming |
| **Endpoints** | `/tts/bytes` (REST), `/tts/websocket` | `/stt/v1/transcribe` (REST), `/stt/v2/stream` |
| **Audio Format** | `pcm_s16le`, `audio/mpeg` (mp3) | Batch or Real-time stream |
| **Native Features** | Voice cloning, emotion control | Native turn detection (Ink 2) |
| **Pricing** | ~1 credit per character ($0.03/min) | ~1 credit per second ($0.009/min) |

---

## D. Provider Abstraction Plan

To support Cartesia without breaking existing integrations, we will formalize the provider interfaces.

### TTS Provider Interface (Conceptual)
```typescript
type TtsProviderId = "azure_speech" | "cartesia" | "chatterbox" | "none";

interface TtsProvider {
  id: TtsProviderId;
  synthesize(text: string, options: any): Promise<TtsResult>;
  getStatus(): Promise<ProviderStatus>;
}
```

### STT Provider Interface (Conceptual)
```typescript
type SttProviderId = "openai" | "cartesia" | "none";

interface SttProvider {
  id: SttProviderId;
  transcribe(audio: Blob, options: any): Promise<TranscriptionResult>;
}
```

---

## E. Recommended Migration Phases

### **CART-1: Cartesia Sonic TTS Integration**
-   Add `engine/voice/cartesia_tts_service.py`.
-   Add Settings fields: `cartesia_api_key`, `sonic_model`, `voice_id`.
-   Enable "Test Cartesia Speech" in Settings.
-   **Goal**: Allow Zayn to speak via Cartesia when selected.

### **CART-2: Cartesia Ink STT Batch Integration**
-   Add `engine/voice/cartesia_stt_service.py`.
-   Integrate into the existing push-to-talk REST pipeline.
-   **Goal**: Replace OpenAI Whisper with Cartesia Ink for faster transcriptions.

### **CART-3: Cartesia as Default Stack**
-   Update `DEFAULT_SETTINGS` to prefer Cartesia if configured.
-   Simplified UI labels to highlight Cartesia as the primary voice engine.
-   Keep Azure/OpenAI as "Legacy/Fallback" options.

### **CART-4: Real-time Voice Upgrade**
-   Implement WebSocket-based streaming for both Ink and Sonic.
-   Enable "Barge-in" and partial transcripts.
-   **Goal**: Transform the interaction from "Push-to-Talk" to "Always-Ready Natural Conversation."

---

## F. Settings Architecture (Post-Migration)

### Simple Voice View
-   **Ear (Transcription)**: Cartesia Ink (Fast) / OpenAI (Standard).
-   **Voice (Speech Output)**: Cartesia Sonic (Natural) / Azure (Legacy).
-   **Spoken Feedback**: On/Off toggle.

### Advanced Diagnostics
-   Cartesia API Key (backend only).
-   Sonic Voice ID selection (dropdown or ID field).
-   Latency trackers (Azure vs Cartesia).

---

## G. Security & Privacy
-   **Local Brain**: DeepSeek/Zayn reasoning logic remains local; only the speech text/audio is sent to Cartesia for processing.
-   **Key Safety**: API keys are stored in `local_settings.json` and never committed to version control.
-   **Verification**: All transcriptions are still previewed in the `WakeTranscriptPreview` before actions are executed.

---

## H. CART-1 Implementation Checklist (Sonic TTS)
- [ ] Add `cartesia` to `VALID_PROVIDERS` in `engine/tts/service.py`.
- [ ] Implement `engine/voice/cartesia_tts_service.py` using `requests` or `cartesia` SDK.
- [ ] Add `cartesia_api_key`, `tts_model`, and `voice_id` to `engine/settings/local_settings.py`.
- [ ] Update `apps/web/src/types.ts` and `AppSettingsModal.tsx` with new fields.
- [ ] Verify "Test Speech Output" works with Cartesia.
- [ ] Verify real command results speak via Cartesia when selected.
