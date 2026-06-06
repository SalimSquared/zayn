# Zayn Voice Action Force MP3 TTS Diagnostic Path (RC-1E)

## Overview
This phase addresses a persistent manual QA failure where the speech output test continued to return `audio/wav`, which is unsupported by some versions of the Tauri WebView. Despite previous attempts, the installed application was still receiving WAV bytes for its diagnostics.

## Root Cause Analysis
- **Stale Settings Persistence**: The application's `local_settings.json` in the user's Application Support folder likely contained a hardcoded `output_format` of `riff-24khz-16bit-mono-pcm` from earlier phases.
- **Provider Passthrough**: The Azure provider was respecting this saved setting during the benchmark test, even though the default constant was updated to MP3.
- **Missing Migration**: The system lacked a "forced migration" to coerce legacy WAV settings into high-compatibility MP3.

## Fixes Applied

### 1. Forced Settings Migration
- Updated `engine/settings/local_settings.py` to explicitly detect legacy WAV output formats (`riff-24khz-16bit-mono-pcm`) and coerce them to `audio-24khz-48kbitrate-mono-mp3` during the settings load/merge cycle. This ensures every installed instance automatically upgrades to the correct codec.

### 2. Forced Benchmark Format
- Updated `engine/tts/azure_speech_service.py` to **strictly force** `DEFAULT_OUTPUT_FORMAT` (MP3) for the benchmark path, regardless of the user's saved settings. This guarantees that the diagnostic "Test speech output" always uses the most compatible codec.

### 3. File Extension Sync
- Updated `engine/storage/audio_store.py` to dynamically use `.mp3` or `.wav` extensions based on the codec. This ensures the backend's serving routes can correctly identify the MIME type from the file suffix.

### 4. Playback Content Verification
- Implemented **Content Sniffing** in the backend. Zayn now inspects the first 12 bytes of generated audio. If MP3 was requested but the magic bytes do not match (e.g., it starts with `RIFF`), a warning is logged.
- Enhanced the frontend error message in `AppSettingsModal.tsx` to explicitly report when `audio/wav` is received despite the MP3 requirement, making any future codec mismatches immediately obvious.

## Status & Recommendations
**RC-1E Status**: The TTS diagnostic path is now structurally locked to MP3.

**Recommendation**: Salim should perform a final manual retest (RC-1E) using the reinstalled application.

### Manual Retest Checklist
- [ ] **A. Push-to-talk**: Confirm transcription still works.
- [ ] **B. Speech Diagnostics**: Press "Test speech output" in Settings. 
- [ ] **C. Verify MP3**: If it fails, confirm the error message now mentions **"MIME: audio/mpeg"**.
- [ ] **D. Expected Result**: Audio plays clearly through the system output.
- [ ] **E. Safety**: Re-confirm "Yes do it" does not bypass confirmation.
