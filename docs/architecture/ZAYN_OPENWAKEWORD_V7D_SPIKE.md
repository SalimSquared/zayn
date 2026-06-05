# Zayn openWakeWord V7D Spike

## Summary

V7D tested whether Zayn's bundled Python environment can support a real local
openWakeWord microphone worker on macOS.

Result: dependency installation and local audio enumeration are feasible, but
live wake detection is still blocked by model acquisition. Zayn should not claim
that "Hey Zayn" works until a real wake model and the required openWakeWord
runtime feature models are installed locally.

## Bundled Python

- Executable: `apps/web/src-tauri/resources/python/bin/python3`
- Version: Python 3.11.8
- Platform: macOS arm64
- Existing package state before the temporary spike:
  - `numpy`: installed
  - `onnxruntime`: missing
  - `openwakeword`: missing
  - `sounddevice`: missing
  - `pyaudio`: missing

## Dependency Spike

Wheel download command:

```sh
apps/web/src-tauri/resources/python/bin/python3 -m pip download -d /tmp/zayn_openwakeword_wheels onnxruntime openwakeword sounddevice
```

Downloaded wheel folder size: 52 MB.

Primary wheels:

- `onnxruntime-1.26.0-cp311-cp311-macosx_14_0_arm64.whl`: 17 MB
- `openwakeword-0.6.0-py3-none-any.whl`: 59 KB
- `sounddevice-0.5.5-py3-none-macosx_10_6_x86_64.macosx_10_6_universal2.whl`: 106 KB
- `scipy`, `scikit-learn`, `requests`, and related dependencies were already
  present in the bundled Python environment or available as wheels.

No source builds were triggered during the wheel download.

Temporary install into bundled Python succeeded for:

- `onnxruntime`
- `openwakeword`
- `sounddevice`
- `flatbuffers`

This phase does not add these dependencies to requirements yet. The install is
a local spike result, not a packaging decision.

## Import And Audio Results

Timed import after temporary install:

- `openwakeword` imported successfully in about 2.15 seconds.

CoreAudio device enumeration through `sounddevice` succeeded. Detected input
devices included:

- Salim's Phone Microphone
- MacBook Pro Microphone
- Microsoft Teams Audio
- ZoomAudioDevice

This proves the bundled Python can see local input devices through
`sounddevice` on the test machine.

## Model Strategy

openWakeWord needs more than a user wake-word model. For ONNX inference, it also
expects runtime feature models such as:

- `melspectrogram.onnx`
- `embedding_model.onnx`

The installed package did not include `openwakeword/resources/models` after the
package install. openWakeWord has helper code that can download models from its
GitHub release assets, but Zayn should not auto-download model assets during app
startup or silently commit them.

For Zayn, model files should live under App Support via the existing wake model
store:

`~/Library/Application Support/com.zayn/data/voice/wake/`

Required local model set for a real openWakeWord worker:

- `melspectrogram.onnx`
- `embedding_model.onnx`
- a real wake-word ONNX model for the target phrase

The package has generic pretrained phrases such as `hey_jarvis`, but that is not
the same as "Hey Zayn." A generic prototype phrase must be labeled honestly if
used. A production "Hey Zayn" path needs a trained/exported local model.

## V7D Implementation Result

V7D hardens the setup-ready provider shell:

- reports dependency status
- reports local audio status
- lists safe input-device metadata
- distinguishes runtime feature model readiness from wake model readiness
- adds explicit status, pause, resume, start, and stop routes
- keeps fake wake detection out of the system

Live wake detection is not enabled in this phase because the required local
model set is missing.

## Safety Notes

- No wake audio is sent to cloud services.
- No raw audio is stored by the wake provider.
- No model files are committed.
- No global/background listening is added.
- Manual Test Provider remains the always-available fallback.
- Porcupine remains optional for users with Picovoice setup.
- Transcript preview and permissioned action execution remain unchanged.

## Recommended Next Step

If the user wants actual local wake detection next:

1. Choose a model path:
   - train/export a real "Hey Zayn" openWakeWord ONNX model, or
   - use a clearly labeled prototype phrase such as `hey_jarvis`.
2. Place required ONNX files in App Support through the existing model store.
3. Add the dependency set to packaging only after reviewing app size impact.
4. Implement the real worker loop:
   - 16 kHz mono local microphone stream
   - frame scoring through openWakeWord
   - threshold tuning
   - stop/pause while Zayn speaks or captures commands
   - frontend polling or event subscription for wake detection

