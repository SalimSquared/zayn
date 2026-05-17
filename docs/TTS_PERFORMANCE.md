# TTS Performance Notes

Zayn now uses **Azure Speech** as the default live-reading TTS provider with:

```
en-GB-OllieMultilingualNeural
```

Chatterbox remains available as an experimental local premium voice path, but
diagnostics showed it is too slow to be the default live reader on Apple
Silicon.

## Diagnostics

Each `POST /tts/segments/{document_id}/{segment_id}` response includes the
existing fields plus a `timings` object:

```json
{
  "cached": false,
  "duration_ms": 6500,
  "timings": {
    "provider": "azure_speech",
    "voice": "en-GB-OllieMultilingualNeural",
    "configured_device": "cloud",
    "resolved_device": "azure",
    "model_class": "AzureSpeech",
    "language": "en",
    "text_chars": 142,
    "model_load_ms": 41000,
    "generation_ms": 28000,
    "save_ms": 120,
    "total_ms": 72000,
    "audio_duration_ms": 6500,
    "real_time_factor": 11.08
  }
}
```

`GET /tts/status` reports:

- selected provider and voice
- Azure key/region/SDK readiness
- configured and resolved device
- whether English and Arabic models are loaded
- loaded model devices
- voice profile readiness
- App Support data directory and expected reference paths

Use **Settings -> TTS Diagnostics** to inspect and copy the latest timing record.
The same timings are still present in backend responses and logs.

The diagnostics panel also includes:

- `GET /tts/status` visibility for provider/device/model/profile readiness
- a short benchmark button that speaks a fixed phrase through the Zayn voice
- a copyable text block that can be pasted into ChatGPT for analysis

## Azure Ollie Setup

Open **Settings -> Zayn Voice / Text-to-Speech** and enter:

- Azure Speech key
- Azure Speech resource region, for example `eastus` or `eastus2`
- Azure voice, default `en-GB-OllieMultilingualNeural`

The key is stored only in the local Zayn settings file under:

```
~/Library/Application Support/com.zayn/data/settings/zayn_settings.json
```

It is masked when settings are returned to the frontend and must not be
committed.

## Device Selection

For Chatterbox only, set the optional environment variable:

```bash
ZAYN_TTS_DEVICE=auto|cpu|mps|cuda
```

Chatterbox default is `auto`:

1. CUDA if available
2. Apple Silicon MPS if available
3. CPU

If model loading fails on MPS or CUDA, Zayn falls back to CPU and logs the
fallback. PyTorch MPS memory controls such as
`PYTORCH_MPS_HIGH_WATERMARK_RATIO` and `PYTORCH_MPS_LOW_WATERMARK_RATIO` affect
allocation behavior; they are not general speed switches.

## Reading the Numbers

- High `model_load_ms`: first use is paying the model startup cost. Keeping the
  model warm should help subsequent segments.
- High `generation_ms`: synthesis itself is slow for the selected device/model.
- High `real_time_factor`: generation is much slower than the produced audio.
  For example, `11.0` means it took about 11 seconds to produce 1 second of
  audio.
- `cached: true`: playback should be fast because no synthesis ran.

## Why Single Sentences Can Feel Slow

Chatterbox has fixed overhead per generation. Recent diagnostics showed a
148-character segment taking about 116 seconds total with a real-time factor
around 12.6 even on MPS. Sentence-level playback is precise, but Chatterbox is
not viable as Zayn's default live reader.

## TTS Modes

### Zayn Premium Voice

This is the default live-reading mode: Azure Speech with
`en-GB-OllieMultilingualNeural`. It is a consistent multilingual assistant voice
for English and Arabic and should be much faster for uncached segments.

### Experimental Local Chatterbox

This is the local reference voice profile. It uses the Zayn voice profile and
English/Arabic reference clips. It may sound excellent, but it is slow and is
best treated as experimental or as a future prepared-audio option.

### Fast Reading Voice

Other fast providers are planned, not active yet. Candidates include macOS
system voices, Fish, Inworld, OpenAI TTS, Kokoro, or Piper.

### Prepared Audio Mode

This is planned, not active yet. It should generate a page, chapter, or document
ahead of time so playback does not pause between new chunks. Prepared audio
should use larger chunks where appropriate:

- paragraph
- parser block
- roughly 500-900 character chunks

Each prepared chunk should be cached, progress should be visible, and playback
should become instant once preparation is complete.

## Arabic and Mixed Text

Azure Ollie is multilingual, so Zayn currently sends the clean segment text
directly to Azure and lets the voice handle English, Arabic, or mixed text.
If mixed Arabic/English needs more control later, Zayn can use SSML with
`<lang xml:lang="ar-SA">...</lang>` spans while keeping the same Ollie voice.

## Future Prepared Audio Mode

The likely product shape is:

- Live Mode: generate the active segment and preload the next few.
- Prepare Audio Mode: generate a page, chapter, or document ahead of time.

Prepared audio should use larger chunks where appropriate:

- paragraph
- parser block
- roughly 500-900 character chunks

Each prepared chunk should be cached, progress should be visible, and playback
should become instant once preparation is complete.

## Next Steps After Measuring

1. Test Azure Ollie with English.
2. Test Azure Ollie with Arabic.
3. Test mixed English/Arabic segments.
4. Consider SSML language spans if mixed-language quality needs improvement.
5. Add prepared audio jobs for pages/chapters/documents.
6. Later, explore push-to-talk/Jarvis mode separately from document reading.
