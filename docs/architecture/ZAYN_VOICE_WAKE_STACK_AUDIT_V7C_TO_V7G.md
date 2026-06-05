# Zayn Voice Wake Stack Audit V7C To V7G

## 1. Executive Summary

Overall result: **WARNING**.

The V7C to V7G wake stack is materially present in the repository, recent git
history matches the claimed milestones, focused tests pass, the frontend builds,
and the app installs through the normal script. The architecture preserves the
right safety posture: Manual Test remains available, Porcupine remains optional,
openWakeWord is local/provider-based, wake detection does not send ambient audio
to cloud services, and wake/follow-up transcripts still require preview before
entering the action pipeline.

The audit found no committed user `.onnx` or `.ppn` wake models, no committed
`local_settings.json`, and no literal API keys in source. Generated dependency
artifacts under `apps/web/src-tauri/resources/python` and Tauri `target` include
package test `.onnx` files from installed Python dependencies, but these are not
tracked source wake models.

The main risks are implementation quality and verification depth, not broad
safety direction:

- **WARNING:** The real openWakeWord scoring loop is not exercised by automated
  tests. Current tests cover readiness/status paths and mocked device metadata.
- **WARNING:** `openwakeword_provider.py` passes
  `inference_framework="onnxruntime"` to `openwakeword.Model` at
  `engine/voice/wake/openwakeword_provider.py:293`; the installed library code
  expects `"onnx"` or `"tflite"`. Live worker start may fail when real models
  are present.
- **WARNING:** The nested audio callback assigns `cooldown_end` at
  `engine/voice/wake/openwakeword_provider.py:352` without declaring it
  `nonlocal`, while reading it at line 334. A real detection may raise
  `UnboundLocalError`.
- **WARNING:** `engine/storage/wake_model_store.py` lacks SHA-256 metadata,
  explicit phrase/prototype metadata, upload size limits, and robust
  lookup/delete filename normalization.
- **WARNING:** `engine/api/sidecar_main.py` does not register the
  `voice_wake_router`, while `engine/api/main.py` does. Current Tauri backend
  launches `engine.api.main`, but this is packaging drift.

Manual live wake detection with real model files was **NOT VERIFIED**.

## 2. Git / Commit Verification

Status: **PASS**

Starting `git status --short`: clean.

Created pre-audit patch:

`zayn_before_audit_voice_wake_v7c_to_v7g.patch`

Expected commits verified in `git log --oneline -40`:

- **PASS:** `60a99a0 Add open local wake provider path`
- **PASS:** `c74e1b6 Add openWakeWord model assets and local worker`
- **PASS:** `df55964 Add wake calibration and mic mapping`
- **PASS:** `84de1cc Polish wake setup and reliability flow`
- **PASS:** `3ec05ca Add voice-driven research actions`
- **PASS:** `0bd91fc Add voice presence settings and mic selection`
- **PASS:** `c1a803b Add in-app Hey Zayn wake prototype`
- **PASS:** `e68fc12 Add wake command capture and transcript preview`
- **PASS:** `33fe1d9 Add voice action event stream and short acknowledgements`
- **PASS:** `0c3efd5 Add spoken results and follow-up listening`
- **PASS:** `82c54ac Add configurable local wake provider prototype`

## 3. Files and Architecture Inventory

Status: **PASS**

All requested audit files exist.

Wake docs:

- **PASS:** `docs/architecture/ZAYN_WAKE_PROVIDER_PIVOT_V7C.md`
- **PASS:** `docs/architecture/ZAYN_OPENWAKEWORD_V7D_SPIKE.md`
- **PASS:** `docs/architecture/ZAYN_OPENWAKEWORD_MODEL_ASSET_PLAN_V7E.md`
- **PASS:** `docs/architecture/ZAYN_OPENWAKEWORD_FIRST_RUN_SETUP_V7G.md`

Backend wake:

- **PASS:** `engine/voice/wake/openwakeword_provider.py`
- **PASS:** `engine/voice/wake/__init__.py`
- **PASS:** `engine/storage/wake_model_store.py`
- **PASS:** `engine/api/routes/voice_wake.py`
- **PASS:** `engine/settings/local_settings.py`

Frontend wake:

- **PASS:** `apps/web/src/voice/openWakeWordProvider.ts`
- **PASS:** `apps/web/src/voice/wakeProviderFactory.ts`
- **PASS:** `apps/web/src/voice/useWakeWordPresence.ts`
- **PASS:** `apps/web/src/voice/voiceSetupStatus.ts`
- **PASS:** `apps/web/src/api/client.ts`
- **PASS:** `apps/web/src/types.ts`
- **PASS:** `apps/web/src/components/AppSettingsModal.tsx`
- **PASS:** `apps/web/src/components/CompanionShell.tsx`
- **PASS:** `apps/web/src/components/CompanionPanel.tsx`
- **PASS:** `apps/web/src/components/CompanionOrb.tsx`
- **PASS:** `apps/web/src/styles.css`

Voice loop and research files are present. All requested test files are present.

## 4. Backend Wake API Audit

Status: **WARNING**

Observed API surface in `engine/api/routes/voice_wake.py`:

- **PASS:** Wake status endpoint exists: `GET /voice/wake/status`.
- **PASS:** openWakeWord status endpoint exists:
  `GET /voice/wake/openwakeword/status`.
- **PASS:** openWakeWord devices endpoint exists:
  `GET /voice/wake/openwakeword/devices`.
- **PASS:** start/stop/pause/resume endpoints exist.
- **PASS:** calibration start/reset endpoints exist.
- **PASS:** model list/upload/delete endpoints exist for openWakeWord runtime
  and wake models.
- **PASS:** normal wake status does not return Picovoice AccessKey.
- **PASS:** normal model list/status responses return metadata, not raw model
  bytes.
- **PASS:** invalid extension is rejected by `wake_model_store.save_model`.
- **WARNING:** No explicit upload size limit is visible in
  `upload_oww_runtime_model` or `upload_oww_wake_model`
  (`engine/api/routes/voice_wake.py:229-279`).
- **WARNING:** `/voice/wake/porcupine-credentials` intentionally returns the
  Picovoice AccessKey for the local Porcupine Web provider. This is not exposed
  in general status, but it is still an endpoint that returns a secret to the
  local frontend.
- **WARNING:** `engine/api/sidecar_main.py` does not include
  `voice_wake_router` (`engine/api/sidecar_main.py:54-65`). Current Tauri code
  launches `engine.api.main` (`apps/web/src-tauri/src/backend.rs:138-140`), and
  `engine/api/main.py` does include the router (`engine/api/main.py:55-59`).
  Treat this as drift in the alternate sidecar entrypoint.

## 5. openWakeWord Worker Audit

Status: **WARNING**

Good architecture:

- **PASS:** Dependency checks exist.
- **PASS:** Runtime model missing and wake model missing are distinct.
- **PASS:** Status is safe when dependencies or models are missing.
- **PASS:** Worker uses a background thread and a stop event.
- **PASS:** `stop()` is idempotent in the tested/status path.
- **PASS:** `pause()` / `resume()` exist.
- **PASS:** Audio capture uses local `sounddevice.InputStream`.
- **PASS:** Scoring loop uses local `openwakeword.Model`.
- **PASS:** No raw audio write is visible in the worker.
- **PASS:** No cloud call is visible in the worker.
- **PASS:** Threshold and cooldown are configurable through settings.

Risks:

- **WARNING:** The real worker loop is not covered by tests. The V7E/V7F tests
  mock dependency and model readiness but do not run `openwakeword.Model`,
  `sounddevice.InputStream`, or a prediction callback.
- **WARNING:** `openwakeword.Model(..., inference_framework="onnxruntime")` at
  `engine/voice/wake/openwakeword_provider.py:293` appears incompatible with
  the installed package, whose source expects `inference_framework="onnx"` or
  `"tflite"`.
- **WARNING:** `cooldown_end` is assigned inside `audio_callback` at
  `engine/voice/wake/openwakeword_provider.py:352` but read at line 334. Because
  it is assigned in the nested function, Python treats it as local unless
  declared `nonlocal`; real detection may fail.
- **WARNING:** `_CALIBRATION_MODE` is included in status but was not observed
  being set to `True` in `start(config)` when `calibration_mode` is requested.
  Calibration UI may not reliably reflect active calibration.
- **NOT VERIFIED:** Real wake detection with actual runtime/wake models and a
  microphone was not manually tested in this audit.

Conclusion: the worker is directionally real and local, but the live detection
path needs a focused fix/test pass before being trusted.

## 6. Model Asset Store Audit

Status: **WARNING**

Observed:

- **PASS:** App Support conceptual paths exist:
  `DATA_DIR / "voice" / "wake" / "openwakeword" / "runtime"` and
  `... / "wake_models"`.
- **PASS:** `.ppn` and `.onnx` extensions are enforced.
- **PASS:** Save path sanitizes filenames by allowing alphanumeric,
  `.`, `_`, and `-`.
- **PASS:** Stored model list returns filename, size, updated time, and category.
- **PASS:** Normal list/status APIs return metadata, not raw bytes.

Risks:

- **WARNING:** No SHA-256 is calculated or returned.
- **WARNING:** No phrase label/prototype metadata is stored with the model file.
  UI derives label from filename/settings.
- **WARNING:** No explicit max file size limit is enforced.
- **WARNING:** `get_model_path` and `delete_model` do not normalize/sanitize
  filenames the same way `save_model` does
  (`engine/storage/wake_model_store.py:48-60`, `87-92`). Route path parameters
  reduce slash traversal risk, but settings/env-sourced filenames and future
  callers should be hardened with basename/resolve checks.
- **WARNING:** `shutil` is imported but unused.

## 7. Dependency / Packaging Audit

Status: **PASS**

`requirements.txt` includes:

- `onnxruntime>=1.20,<2`
- `openwakeword>=0.6,<0.7`
- `sounddevice>=0.5,<0.6`

Bundled Python:

- Python 3.11.8
- executable: `apps/web/src-tauri/resources/python/bin/python3`
- platform: macOS arm64

Bundled import checks:

- **PASS:** `numpy OK 1.26.4`
- **PASS:** `onnxruntime OK 1.26.0`
- **PASS:** `openwakeword OK unknown`
- **PASS:** `sounddevice OK 0.5.5`

Bundled Python directory size:

- `1.5G apps/web/src-tauri/resources/python`

Warnings:

- **WARNING:** Broad filesystem search finds many `.onnx` files under generated
  Python dependency directories and Tauri build output. They are package test
  assets, not tracked wake models, but the bundle is now large and should be
  reviewed later for pruning if app size matters.

## 8. Settings / First-Run Setup UI Audit

Status: **PASS with WARNING**

Observed in `AppSettingsModal.tsx`:

- **PASS:** Voice Setup section exists for `openwakeword_local`.
- **PASS:** Provider selection includes Manual Test, openWakeWord Local,
  Porcupine Web, and sherpa-onnx future.
- **PASS:** Browser microphone selection remains present.
- **PASS:** Backend worker microphone dropdown exists using openWakeWord device
  metadata.
- **PASS:** Runtime model upload control exists.
- **PASS:** Wake model upload control exists.
- **PASS:** Calibration/test button exists.
- **PASS:** Calibration UI shows current score, max score, detection count, and
  threshold line.
- **PASS:** Threshold slider exists.
- **PASS:** Recommended threshold logic exists after max score exceeds 0.3.
- **PASS:** Manual wake fallback remains visible.
- **PASS:** Porcupine remains optional and explicitly requires Picovoice setup.
- **PASS:** UI says no audio leaves the machine for wake detection.

Warning:

- **WARNING:** The disabled app-level wake phrase field still displays
  `"Hey Zayn"` even when the loaded openWakeWord model may be a prototype such
  as `hey_jarvis`. Some setup logic marks non-Zayn model labels as warning, but
  phrase-label honesty should be tightened across all status/listening copy.

Full wake flow test: **NOT VERIFIED**.

## 9. Companion / Voice Presence UI Audit

Status: **PASS with NOT VERIFIED items**

Observed:

- **PASS:** Companion status labels show setup needed when setup is not ready.
- **PASS:** Manual wake mode copy exists.
- **PASS:** Voice event stream remains wired.
- **PASS:** Wake transcript preview is shown in Companion before command submit.
- **PASS:** No legacy WorkspacePanel was reintroduced by this stack.

Not verified:

- **NOT VERIFIED:** Real openWakeWord “listening locally” status with models and
  live detection was not manually exercised.
- **NOT VERIFIED:** Visual timing of “detected”/“listening” status during a real
  wake event.

## 10. Privacy and Secret Safety Audit

Status: **PASS with WARNING**

Commands run:

- `git ls-files | grep -Ei '(\\.onnx|\\.ppn|local_settings\\.json|App Support|voice/wake|\\.env|key|secret)'`
- targeted greps for `Picovoice`, `AccessKey`, `api_key`, `secret`,
  `password`, and `local_settings`
- `find . -name "*.onnx" -o -name "*.ppn" -o -name "local_settings.json" -o -name ".env"`

Results:

- **PASS:** No tracked user `.onnx` model files.
- **PASS:** No tracked `.ppn` files.
- **PASS:** No tracked `local_settings.json`.
- **PASS:** No tracked `.env`.
- **PASS:** No literal API keys found in source in the sampled searches.
- **PASS:** General wake status masks Picovoice credentials.
- **WARNING:** Generated dependency/build directories contain many `.onnx`
  package test assets. They are not tracked source wake models, but they are
  present in generated app/python folders.

## 11. Permission / Action Safety Audit

Status: **PASS**

Observed:

- **PASS:** Wake detection leads to greeting and command capture, not direct
  execution.
- **PASS:** Wake and follow-up audio create `WakeTranscriptPreview` cards.
- **PASS:** User must click “Send to Zayn” before transcript enters Ask Zayn.
- **PASS:** Push-to-talk also stops at `transcript_ready`.
- **PASS:** Task creation remains confirmation-required through
  `actionExecution.ts`.
- **PASS:** Obsidian writes remain preview/apply by registry/router copy and
  command controller behavior.
- **PASS:** Project memory writes remain review/confirmation oriented.
- **PASS:** Future/forbidden external actions remain blocked in the registry
  and execution policy.

## 12. V-8 Voice Research Regression Audit

Status: **PASS**

Verified by code inspection and `tests/test_voice_research_actions.py`.

Current routes/actions still exist for:

- project summarize
- trace term
- relevant local sources
- compare sources
- find tensions
- create synthesis preview
- save last result / preview path
- external web future/unavailable behavior

`tests/test_voice_research_actions.py` passed.

## 13. Test and Build Results

Status: **PASS**

Commands run:

- **PASS:** `python3.11 -m py_compile engine/voice/wake/openwakeword_provider.py engine/api/routes/voice_wake.py engine/settings/local_settings.py engine/storage/wake_model_store.py`
- **PASS:** `python3.11 tests/test_voice_presence_settings.py`
- **PASS:** `python3.11 tests/test_wake_provider_settings_api.py`
- **PASS:** `python3.11 tests/test_openwakeword_wake_provider.py`
- **PASS:** `python3.11 tests/test_openwakeword_worker_v7e.py`
- **PASS:** `python3.11 tests/test_openwakeword_calibration_v7f.py`
- **PASS:** `python3.11 tests/test_openwakeword_first_run_setup_v7g.py`
- **PASS:** `python3.11 tests/test_voice_research_actions.py`
- **PASS:** `cd apps/web && npm run build`

Frontend build warnings:

- Existing Vite warning: `manualWakeProvider.ts` is both dynamically and
  statically imported.
- Existing Vite chunk-size warning for large app bundle.

## 14. Installed App Result

Status: **PASS**

Command run:

`bash scripts/build_and_install_zayn.sh`

Result:

- Frontend build passed.
- Python dependencies were satisfied, including openWakeWord stack.
- Tauri release build passed.
- One unrelated Rust dead-code warning: `repo_root` unused.
- `/Applications/Zayn.app` installed successfully.
- Finished at `2026-06-05 17:46:26 WAT`.

Live GUI QA: **NOT VERIFIED** in this audit.

## 15. Manual QA Checklist For Salim

1. Open Settings > Voice Presence.
2. Confirm Voice Setup section appears.
3. Confirm provider selection includes Manual Test, openWakeWord, Porcupine,
   and sherpa-onnx future.
4. Confirm Manual Test Provider still works.
5. Confirm openWakeWord checklist shows missing model files if not uploaded.
6. Upload runtime models and wake model if available.
7. Refresh backend mic list.
8. Select microphone.
9. Start calibration.
10. Say the exact phrase shown by the model/setup UI.
11. Confirm score moves.
12. Save threshold.
13. Test wake flow.
14. Confirm greeting.
15. Confirm command capture.
16. Confirm transcript preview.
17. Confirm action result.
18. Confirm follow-up listening.
19. Confirm no cloud wake.
20. Confirm `git status --short` does not show model files.
21. Confirm V-8 research commands still work.

## 16. Bugs Found

### WARNING: openWakeWord inference framework argument likely wrong

File: `engine/voice/wake/openwakeword_provider.py:293`

The code passes `inference_framework="onnxruntime"`. The installed
openWakeWord source inspected during audit expects `"onnx"` or `"tflite"`.
This likely prevents a real worker from starting with valid ONNX models.

### WARNING: cooldown closure bug in audio callback

File: `engine/voice/wake/openwakeword_provider.py:334-352`

`cooldown_end` is read and assigned inside the nested callback without
`nonlocal cooldown_end`. A real detection path may raise `UnboundLocalError`.

### WARNING: calibration mode flag may not reflect active calibration

File: `engine/voice/wake/openwakeword_provider.py`

`_CALIBRATION_MODE` is returned in status and reset on stop, but audit did not
find it being set to true when calibration starts.

## 17. Risks Found

- **WARNING:** Real wake loop not covered by automated test.
- **WARNING:** Model upload endpoints lack explicit size limits.
- **WARNING:** Model metadata lacks SHA-256, phrase label, and prototype flag.
- **WARNING:** Model lookup/delete should normalize paths more defensively.
- **WARNING:** Alternate `engine.api.sidecar_main` entrypoint lacks
  `voice_wake_router`.
- **WARNING:** Phrase-label honesty is incomplete because the global wake phrase
  still displays `"Hey Zayn"` even when a prototype model may be loaded.
- **NOT VERIFIED:** Real local wake detection with uploaded models.

## 18. Recommended Fix Phase

Recommended next phase: **V-7G-Fix: Wake Setup Audit Fixes**.

Scope:

1. Fix `inference_framework="onnxruntime"` to the correct openWakeWord value.
2. Fix callback cooldown with `nonlocal cooldown_end` or a mutable state object.
3. Set and clear `_CALIBRATION_MODE` reliably.
4. Add a mocked real-loop test that patches `openwakeword.Model` and
   `sounddevice.InputStream` to exercise start, callback prediction, detection,
   cooldown, pause, stop, and duplicate-start behavior.
5. Harden `wake_model_store` with basename/resolve checks, SHA-256 metadata,
   phrase/prototype metadata, and upload size limits.
6. Register `voice_wake_router` in `sidecar_main.py` or document that
   `sidecar_main.py` is obsolete.
7. Make UI phrase copy use model metadata when in openWakeWord mode.

After that, proceed to **V-7H: Train or Import Real “Hey Zayn” Wake Model** if
model acquisition remains the only blocker.

