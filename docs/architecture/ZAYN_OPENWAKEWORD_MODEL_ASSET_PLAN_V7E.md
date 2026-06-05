# Zayn openWakeWord Model Asset Plan V7E

## Required Model Assets

For a real local openWakeWord worker, Zayn needs the following local model set:

1.  **Runtime Feature Models:**
    *   `melspectrogram.onnx`: Required for audio processing.
    *   `embedding_model.onnx`: Required for generating audio embeddings.

2.  **Wake-Word Models:**
    *   Target: `hey_zayn.onnx` (Custom trained/exported).
    *   Prototype: `hey_jarvis.onnx` (Pretrained, clearly labeled in UI).

## Model Acquisition

*   **Runtime Models:** These can be obtained from the `openWakeWord` repository or release assets. Specifically, they are typically found in `openwakeword/resources/models/`.
*   **Prototype Model:** Pretrained models like `hey_jarvis` are available in the `openWakeWord` model zoo.
*   **Target Model:** A custom "Hey Zayn" model needs to be trained using the openWakeWord training pipeline or exported from a compatible KWS trainer.

## Audio Format

*   **Sample Rate:** 16,000 Hz (16 kHz).
*   **Channels:** Mono (1 channel).
*   **Format:** 16-bit PCM (standard for most VAD/KWS models).
*   **Frame Size:** openWakeWord typically expects 1280 samples (80ms) per frame for inference.

## Integration Strategy

*   **App Support Path:** Models will be stored in `~/Library/Application Support/com.zayn/data/voice/wake/openwakeword/`.
*   **Honest Labeling:** The UI will clearly distinguish between a prototype phrase (e.g., "Hey Jarvis") and the target phrase ("Hey Zayn").
*   **Manual Trigger:** Zayn will not auto-download these assets. The user must explicitly trigger an import or download through the Settings UI.
*   **In-App Only:** Detection loop runs only while the app is active and enabled.

## Prototype Wake Phrase

Until a high-quality "Hey Zayn" model is ready, Zayn will use **"Hey Jarvis"** as the primary prototype wake phrase, labeled as such in the UI.

## Audio Backend

*   `sounddevice` will be used to capture the local microphone stream at 16 kHz mono.
*   It will use the system default microphone unless mapping to the browser-selected device ID is completed.
