# Zayn Settings Information Architecture (SIMP-0)

## Top-Level Sections

1. **General**: App behavior, storage paths, Obsidian vault location.
2. **Voice**: Primary interaction settings (PTT, Speech, basic Wake status).
3. **Models**: LLM provider (Claude/OpenAI/Gemini), API keys, and model selection.
4. **Knowledge & Notes**: Obsidian export, Projects, Personal Context.
5. **Integrations**: Apple Calendar/Reminders, OCR (Mistral), Document Parsing (Docling).
6. **Privacy & Permissions**: Action safety rules, data storage preferences.
7. **Advanced Diagnostics**: Raw logs, internal statuses, manual overrides.

---

## Section Detail: Voice (Simple View)

This view should be clean and status-oriented.

- **Status Bar**: "Voice is ready" / "Setup required" / "Microphone error".
- **Microphone**: Select device, Grant permission button.
- **Transcription**: "OpenAI ready" (with key field).
- **Speech Output**: "Azure ready" (with key/region fields).
- **Spoken Feedback**: Toggle (On/Off). "Zayn will speak short acknowledgements after commands."
- **Hey Zayn**: "Setup Required" / "Active".
    - *Setup Button*: Launches the "Hey Zayn Setup Wizard".
- **Interaction Helpers**:
    - [Test Microphone]
    - [Test Transcription]
    - [Test Speech Output]
    - [Speak Last Result]
    - [Reset Voice State]
- **Advanced Link**: "Advanced Voice Diagnostics & Tuning" (expands the advanced view).

---

## Section Detail: Voice (Advanced Diagnostics)

Hidden by default behind a `<details>` or toggle.

- **Provider Enums**: Change from Azure to Chatterbox or None.
- **Wake Engine Provider**: Select openWakeWord vs Porcupine.
- **openWakeWord Internals**:
    - Runtime Model file status (melspectrogram, embedding).
    - Wake Model upload/change.
    - Sensitivity Threshold slider.
    - Calibration Test (moving bar and max score).
- **Conversation Mode**:
    - Enable/Disable toggle.
    - Default turn behavior (Single vs Multi).
    - Max turns per session.
    - Follow-up timeout (ms).
    - Idle timeout (ms).
- **Hands-Free Mode**:
    - Enable/Disable.
    - Countdown duration (ms).
- **Automation**:
    - Start at Login.
    - Background Wake / Menu Bar presence.
- **Raw Data**:
    - Full action history table.
    - Diagnostics log download.

---

## Strategy for Implementation

### 1. Unified Setting Model
We will unify `spoken_progress_enabled`, `spoken_acknowledgements_enabled`, and other similar flags into one logical `settings.voice_presence.spoken_feedback_enabled` flag.

### 2. Status Honest
The "Ready" status should be computed from:
`is_provider_configured && is_permission_granted && is_backend_worker_running`.

### 3. Progressive Disclosure
Instead of one long form, the settings will use clear headers and help text that only reveals technical details when the user clicks "Advanced" or "Configure".
