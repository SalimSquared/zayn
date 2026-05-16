"""
Phase 0 Chatterbox TTS viability spike.

Goal: prove that Chatterbox can generate one local English audio file on this Mac.

This script is intentionally isolated. It does not touch documents, segments,
the database, the API, or any other KalamReader subsystem.

Run from repo root:
    python3.11 engine/tts/chatterbox_spike.py
"""

import sys
import traceback
from pathlib import Path

# Resolve output path relative to this file's location, not the working directory.
# This file lives at engine/tts/chatterbox_spike.py.
# parents[0] = engine/tts/
# parents[1] = engine/
# parents[2] = repo root (kalam-reader/)
OUTPUT_PATH = Path(__file__).parents[2] / "data" / "audio_cache" / "chatterbox_spike_output.wav"

TEXT = (
    "The cell membrane acts as a selective barrier, controlling what enters and exits the cell. "
    "Proteins embedded in the membrane carry out active transport against concentration gradients. "
    "Without this mechanism, cells could not maintain the ionic balance required for life."
)

print(f"Spike starting.")
print(f"Output path: {OUTPUT_PATH}")
print(f"Text length: {len(TEXT)} characters")
print()

try:
    print("Importing chatterbox...")
    from chatterbox.tts import ChatterboxTTS
    print("Importing torchaudio...")
    import torchaudio
    print("Imports OK.")
    print()

    print("Loading model on CPU (may download weights on first run — this can take several minutes)...")
    model = ChatterboxTTS.from_pretrained(device="cpu")
    print("Model loaded.")
    print()

    print("Generating audio...")
    wav = model.generate(TEXT)
    print("Generation complete.")
    print()

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    torchaudio.save(str(OUTPUT_PATH), wav, model.sr)
    print(f"Audio saved to: {OUTPUT_PATH}")

except Exception as exc:
    print()
    print(f"EXCEPTION TYPE: {type(exc).__name__}")
    print(f"EXCEPTION MESSAGE: {exc}")
    print()
    print("FULL TRACEBACK:")
    traceback.print_exc(file=sys.stdout)
    print()
    print("SPIKE FAILED — stop and report")
    sys.exit(1)
