# Zayn Azure Speech AttributeError Fix (RC-1F)

## Overview
This phase fixes an `AttributeError` introduced in RC-1E when forcing MP3 output. The error prevented speech output diagnostics from playing any audio in the installed application.

## Root Cause Analysis
The investigation revealed that the Azure Speech SDK's `SpeechSynthesisOutputFormat` enum uses different casing than what was hardcoded in RC-1E:
- **Code (RC-1E)**: `Audio24Khz48KbitrateMonoMp3`
- **SDK (Actual)**: `Audio24Khz48KBitRateMonoMp3` (Note the capital **B** and **R** in `BitRate`).

Additionally, different versions of the `azure-cognitiveservices-speech` package may expose slightly different attribute names, making a hardcoded reference fragile.

## Fixes Applied

### 1. Robust Output Format Resolver
Implemented `_speech_output_format` as a resilient, case-insensitive resolver in `engine/tts/azure_speech_service.py`. It now:
- Safely introspects the installed SDK's `SpeechSynthesisOutputFormat` enum.
- Performs a case-insensitive search for preferred formats.
- Supports a sequence of MP3 fallbacks:
    1. `Audio24Khz48KBitRateMonoMp3` (Preferred)
    2. `Audio24Khz96KBitRateMonoMp3`
    3. `Audio16Khz32KBitRateMonoMp3`
    4. `Audio48Khz96KBitRateMonoMp3`
- If no preferred match is found, it attempts to find any Mono MP3 format available in the SDK.
- Throws a descriptive `AttributeError` only if absolutely no MP3 format can be resolved.

### 2. Improved Error Classification
Updated the catch-all exception block in the Azure provider to specifically handle `AttributeError`. 
- **Old Message**: Generic "Check key, region, voice, and network" (Misleading).
- **New Message**: "Azure Speech SDK compatibility error: Zayn requested an output format or SDK feature that is not available in your installed Azure Speech SDK version."
- Included sanitized details from the exception to aid further developer diagnostics.

### 3. MP3 Enforcement for Diagnostics
Re-verified that the benchmark (test) path strictly requests MP3 via the new resolver, ensuring the Tauri WebView receives a universally playable codec.

## Status & Recommendations
**RC-1F Status**: The Azure format selection is now robust and version-resilient.

**Recommendation**: Salim should perform a targeted manual retest (RC-1F) using the reinstalled application.

### Manual Retest Checklist
- [ ] **A. Push-to-talk**: Confirm transcription still works.
- [ ] **B. Speech Diagnostics**: Press "Test speech output" in Settings.
- [ ] **C. Expected Result**: Audio plays clearly through the system output as **audio/mpeg**.
- [ ] **D. Error Honesty**: If an error occurs, confirm it no longer incorrectly blames the network or credentials if the issue is an `AttributeError`.
