# Zayn Wake Engine V7 Selection Note

## Provider Candidates Evaluated

1.  **Porcupine Web (@picovoice/porcupine-web)**
    *   **Pros:** Mature, WebAssembly-based, highly accurate, works entirely in-browser/webview.
    *   **Cons:** Requires Picovoice AccessKey (free tier available), requires custom `.ppn` model files for specific phrases like "Hey Zayn".
    *   **License:** Apache-2.0.
    *   **Size:** ~14MB unpacked.
    *   **Verdict:** Best candidate for initial in-app prototype.

2.  **openWakeWord**
    *   **Pros:** Fully open-source, no API keys, ONNX-based.
    *   **Cons:** Heavier integration for web (requires ONNX runtime-web), model files can be large.
    *   **Verdict:** Deferred. Better suited for the long-term "Zayn Open" path.

3.  **sherpa-onnx**
    *   **Pros:** Extremely powerful, handles wake, STT, and TTS.
    *   **Cons:** Very complex integration, large binary size.
    *   *Verdict:** Deferred. Overkill for a first wake-word prototype.

## Selection

**Porcupine Web** is selected for the Phase V-7 implementation due to its proven performance in Tauri-like environments and straightforward Web Worker architecture.

## Implementation Strategy

*   Zayn will provide a `PorcupineWakeProvider` implementing the `WakeProvider` interface.
*   The provider will remain `unavailable` until the user configures an AccessKey and uploads a "Hey Zayn" `.ppn` model file.
*   A backend store will be added to securely hold the AccessKey and model file under `data/settings/voice/wake/`.
*   Manual wake remains the primary debug and fallback path.
