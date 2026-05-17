# engine/tts/

Text-to-speech for Zayn.

Zayn's default live-reading voice is now **Azure Speech** using
`en-GB-OllieMultilingualNeural`. Chatterbox remains available as an
experimental local premium voice path and for the local Voice Lab.

## Default provider — Azure Speech / Ollie

Configure Azure locally in **Settings -> Zayn Voice / Text-to-Speech**:

- Azure Speech key
- Azure region, for example `eastus` or `eastus2`
- Voice: `en-GB-OllieMultilingualNeural`

The key is stored only in the local settings file under the App Support data
directory and is masked when sent to the frontend. Zayn synthesizes to a local
WAV file, serves it to the existing playback UI, and caches generated audio.

Environment overrides are also supported:

```
ZAYN_TTS_PROVIDER=azure_speech
ZAYN_AZURE_SPEECH_KEY=...
ZAYN_AZURE_SPEECH_REGION=eastus
ZAYN_AZURE_SPEECH_VOICE=en-GB-OllieMultilingualNeural
```

Chatterbox can be selected with:

```
ZAYN_TTS_PROVIDER=chatterbox
```

## Voice prompting — ethics and permitted use

> **Use voice prompts only with voices you are allowed to use.**
>
> The Voice Lab and any voice profile in `data/voice_prompts/` may be used **only**
> with voices that you:
>
> - own,
> - recorded yourself,
> - have explicit permission to use, or
> - are properly licensed for local voice prompting.
>
> Do **not** use this tooling to imitate or clone the voice of public figures,
> commercial audiobook narrators, celebrities, content creators, scholars, or any
> other recognizable person without their explicit permission. This Voice Lab
> exists to audition *your own* legitimately sourced narrator voices, nothing more.

## Files

### `service.py`

Provider selection for segment TTS and benchmarks. It routes to Azure by
default, or to Chatterbox when selected in settings.

### `azure_speech_service.py`

Azure Speech synthesis provider. It writes RIFF/WAV audio to the local cache,
records provider/voice/timing diagnostics, and returns clean errors for missing
key, missing region, SDK issues, or Azure synthesis failures.

### `chatterbox_service.py`

The experimental local **segment TTS service**. Given one
document segment's text it routes by language, loads the right Chatterbox model
(lazily, cached for the process), generates Zayn audio, and caches the WAV in
`data/audio_cache/segments/`. It generates **one segment at a time** — never a
whole document. The FastAPI route `POST /tts/segments/{document_id}/{segment_id}`
(see `engine/api/routes/tts.py`) is the entry point.

### `voice_profile.py`

Initializes and reports the built-in `zayn` profile. In production the writable
profile directory is:

```
~/Library/Application Support/com.zayn/data/voice_prompts/profiles/zayn/
```

In development it is usually:

```
data/voice_prompts/profiles/zayn/
```

If the runtime `profile.json` is missing, Zayn creates it with safe defaults.
If local reference WAVs exist in the repo profile folder, Zayn copies them into
the runtime profile folder. Reference clips are local/user-provided data and are
git-ignored.

Check setup status with:

```
GET /voice/profiles/zayn/status
```

Check TTS model/device/timing status with:

```
GET /tts/status
```

Segment generation responses include a `timings` object with cache/device/model
load/generation/save timings. See `docs/TTS_PERFORMANCE.md`.

### `chatterbox_spike.py`

Phase 0 viability spike. Proves Chatterbox can generate one local English audio
file on this machine. Run from the repo root:

```
python3.11 engine/tts/chatterbox_spike.py
```

### `chatterbox_voice_lab.py`

The **Voice Lab** — auditions named bilingual narrator profiles. It takes a
profile's reference clip(s) and generates English / Arabic / mixed audition
samples plus a self-contained HTML listening report.

> **Arabic-script TTS must use `ChatterboxMultilingualTTS` with
> `language_id="ar"`. The regular English `ChatterboxTTS` path is only for
> English/Latin-script text.**
>
> Chatterbox ships two separate models. The English `ChatterboxTTS` tokenizer
> only knows English/Latin graphemes — sending Arabic script through it
> produces random/noisy output. The Voice Lab routes by language: English and
> Latin-script chunks go through `ChatterboxTTS`; Arabic-script chunks go
> through `chatterbox.mtl_tts.ChatterboxMultilingualTTS` with `language_id="ar"`.

Profiles live in `data/voice_prompts/profiles/<id>/`. The first profile is
`zayn`.

Place reference clips here (the Voice Lab will tell you if they are missing):

```
data/voice_prompts/profiles/zayn/zayn_en_reference.wav   # clean 10-15s English narration
data/voice_prompts/profiles/zayn/zayn_ar_reference.wav   # clean 8-15s Arabic reading
```

For the installed macOS app, place them here instead:

```
~/Library/Application Support/com.zayn/data/voice_prompts/profiles/zayn/zayn_en_reference.wav
~/Library/Application Support/com.zayn/data/voice_prompts/profiles/zayn/zayn_ar_reference.wav
```

WAV is preferred. MP3 and M4A are also accepted via `audio_prompt_path` if a WAV
is not present.

Generate everything and render the listening report:

```
python3.11 engine/tts/chatterbox_voice_lab.py --profile zayn --language all --render-report --open-report
```

Single-language audition:

```
python3.11 engine/tts/chatterbox_voice_lab.py --profile zayn --language en
python3.11 engine/tts/chatterbox_voice_lab.py --profile zayn --language ar
python3.11 engine/tts/chatterbox_voice_lab.py --profile zayn --language mixed
```

Arabic diagnostics (`--diagnose-arabic`) generate a matrix of Arabic test
clips into `data/audio_cache/voice_lab/<profile_id>/diagnostics/` to help tune
the Arabic path:

```
python3.11 engine/tts/chatterbox_voice_lab.py --profile zayn --diagnose-arabic --render-report --open-report
```

Generated audio and reports are written to
`data/audio_cache/voice_lab/<profile_id>/` and are git-ignored.

## Per-language generation defaults

English and Arabic need different `cfg_weight` values, so each profile stores
**per-language defaults** under `defaults` in `profile.json`
(`defaults.english`, `defaults.arabic`, `defaults.mixed`). The Voice Lab uses:

- English samples → `defaults.english`
- Arabic samples → `defaults.arabic`
- Mixed mode → `defaults.mixed` English-chunk values for English chunks,
  Arabic-chunk values for the Arabic chunk

`--exaggeration` / `--cfg-weight` on the command line override these for the
whole run.

### Zayn profile — locked defaults

| Sample | `cfg_weight` | `exaggeration` |
| --- | --- | --- |
| English | `0.5` | `0.5` |
| Arabic | `0.0` | `0.5` |
| Mixed — English chunks | `0.5` | `0.5` |
| Mixed — Arabic chunk | `0.0` | `0.5` |

The Arabic default `cfg_weight=0.0` was selected from the `--diagnose-arabic`
matrix: **diagnostic B** — `ChatterboxMultilingualTTS` + `language_id="ar"` +
Zayn Arabic reference + `cfg_weight=0.0` — was the best Arabic configuration.
The other diagnostics had issues. Arabic-script TTS must always use
`ChatterboxMultilingualTTS` with `language_id="ar"`; the English `ChatterboxTTS`
path is only for English/Latin-script text.
