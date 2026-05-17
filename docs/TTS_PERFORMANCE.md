# TTS Performance Notes

Zayn currently generates Chatterbox audio segment by segment. This is excellent
for local-first playback and caching, but it can feel slow when every short
sentence is generated live.

## Diagnostics

Each `POST /tts/segments/{document_id}/{segment_id}` response includes the
existing fields plus a `timings` object:

```json
{
  "cached": false,
  "duration_ms": 6500,
  "timings": {
    "configured_device": "auto",
    "resolved_device": "mps",
    "model_class": "ChatterboxTTS",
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

- configured and resolved device
- whether English and Arabic models are loaded
- loaded model devices
- voice profile readiness
- App Support data directory and expected reference paths

Use **Settings -> TTS Diagnostics** to inspect and copy the latest timing record.
The same timings are still present in backend responses and logs.

The diagnostics panel also includes:

- `GET /tts/status` visibility for device/model/profile readiness
- a short benchmark button that speaks a fixed phrase through the Zayn voice
- a copyable text block that can be pasted into ChatGPT for analysis

## Device Selection

Set the optional environment variable:

```bash
ZAYN_TTS_DEVICE=auto|cpu|mps|cuda
```

Default is `auto`:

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

Chatterbox has fixed overhead per generation. Very small chunks can spend too
much time on setup and scheduling relative to the amount of audio produced.
Sentence-level playback is precise, but it is not always the fastest way to
prepare audiobook-like listening.

## TTS Modes

### Zayn Premium Voice

This is the current Chatterbox reference voice. It uses the Zayn voice profile
and English/Arabic reference clips. It has the best personalized quality, but it
can be slow for live, uncached reading. It is best suited to prepared audio and
high-quality narration.

### Fast Reading Voice

This is planned, not active yet. It should use a faster local/system/default
voice for live reading when immediacy matters more than the cloned Zayn voice.
Possible candidates include macOS system voices, a faster local TTS engine, or
optional cloud/streaming TTS if the user explicitly chooses that later.

### Prepared Audio Mode

This is planned, not active yet. It should generate a page, chapter, or document
ahead of time so playback does not pause between new chunks. Prepared audio
should use larger chunks where appropriate:

- paragraph
- parser block
- roughly 500-900 character chunks

Each prepared chunk should be cached, progress should be visible, and playback
should become instant once preparation is complete.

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

1. Compare CPU vs MPS with `ZAYN_TTS_DEVICE=cpu` and `ZAYN_TTS_DEVICE=mps`.
2. Confirm the model stays warm after first generation.
3. Test larger text chunks to reduce per-call overhead.
4. Add prepared audio jobs for pages/chapters/documents.
5. Consider an optional faster fallback voice for live preview mode.
