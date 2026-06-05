# Zayn openWakeWord First-Run Setup (V7G)

## Overview

To enable real on-device wake detection, Zayn uses the `openWakeWord` engine running in a local Python background worker. This setup is 100% local and private.

## Required Model Assets

Zayn needs three `.onnx` files to be placed in its App Support directory:

1.  **`melspectrogram.onnx`**: Handles audio feature extraction.
2.  **`embedding_model.onnx`**: Generates audio embeddings for comparison.
3.  **A Wake Model** (e.g., `hey_jarvis.onnx` or `hey_zayn.onnx`): The specific pattern to listen for.

## Setup Steps

1.  **Select Provider**: Go to `Settings > Voice Presence` and choose `openWakeWord Local`.
2.  **Select Microphone**: Choose the specific microphone for the background worker. This can be different from the browser mic used for push-to-talk.
3.  **Upload Models**: Use the "Upload" buttons in Settings to import the required ONNX files. Zayn will store these in `~/Library/Application Support/com.zayn/data/voice/wake/openwakeword/`.
4.  **Calibrate**: Click "Start Test" in the Calibration box.
    *   Stay quiet to observe the background noise floor.
    *   Say your wake phrase clearly several times.
    *   Observe the "Max score" reached.
5.  **Tune Threshold**: Adjust the "Sensitivity Threshold" slider.
    *   Set it above the background noise peaks.
    *   Set it below your average spoken phrase peaks.
    *   Click "Save Threshold".
6.  **Verify**: Enable "In-App Hey Zayn" and say the phrase. Zayn should wake, greet you, and start listening for a command.

## Privacy & Safety

*   **Local Only**: All scoring happens on your CPU. No audio is streamed for wake detection.
*   **Transcript Preview**: Even after a successful wake, Zayn shows a transcript for your review before executing any command.
*   **Explicit Activation**: Cloud transcription only begins *after* a local wake event is confirmed.
