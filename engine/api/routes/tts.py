"""Segment TTS routes: generate cached Zayn audio and serve it.

  POST /tts/segments/{document_id}/{segment_id}   generate (or reuse) audio
  GET  /audio/segments/{audio_filename}           serve a cached WAV

Audio is generated one segment at a time — never a whole document.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from engine.api.settings import settings
from engine.storage import audio_store, document_store
from engine.tts.service import (
    MissingVoiceReferenceError,
    TTSGenerationError,
    generate_benchmark_audio,
    generate_segment_audio,
    tts_status,
)
from engine.tts.voice_profile import zayn_profile_status

logger = logging.getLogger("zayn.tts")

router = APIRouter(tags=["tts"])

API_BASE = f"http://{settings.HOST}:{settings.PORT}"


class TtsBenchmarkRequest(BaseModel):
    text: str = "The morning was quiet, and Zayn began to read."
    language: str = "en"
    provider: str | None = None
    voice: str | None = None
    voice_profile: str = "zayn"


def _find_segment(document_id: str, segment_id: str) -> dict:
    """Look up a segment from a document's saved extracted JSON."""
    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(
            status_code=404, detail=f"Document not found: {document_id}")

    json_path = document_store.resolve_repo_path(entry["extracted_json_path"])
    if not json_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Extracted JSON missing for document: {document_id}")

    try:
        parsed = document_store.load_extracted_json(json_path)
    except Exception as exc:  # noqa: BLE001 - report cleanly, log the detail
        logger.exception("Failed to read extracted JSON for %s", document_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to read the extracted document JSON.") from exc

    for segment in parsed.get("segments", []):
        if segment.get("id") == segment_id:
            return segment
    raise HTTPException(
        status_code=404,
        detail=f"Segment not found in {document_id}: {segment_id}")


def _tts_error(exc: TTSGenerationError) -> HTTPException:
    message = str(exc)
    status_code = 400 if (
        message.startswith("Azure Speech is selected")
        or message.startswith("Unsupported TTS provider")
    ) else 500
    return HTTPException(status_code=status_code, detail=message)


@router.post("/tts/segments/{document_id}/{segment_id}")
def generate_segment_tts(document_id: str, segment_id: str) -> dict:
    """Generate (or reuse cached) Zayn audio for a single document segment."""
    segment = _find_segment(document_id, segment_id)

    # Speak the filtered clean TTS text only. A skipped segment, or one whose
    # clean text is empty after filtering, is not playable.
    skipped_or_empty = "Segment is skipped or has no clean TTS text after filters."
    if segment.get("is_skipped"):
        raise HTTPException(status_code=400, detail=skipped_or_empty)
    text = (segment.get("clean_tts_text") or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail=skipped_or_empty)

    try:
        result = generate_segment_audio(document_id, segment_id, text)
    except MissingVoiceReferenceError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TTSGenerationError as exc:
        raise _tts_error(exc) from exc

    return {
        "status": "ok",
        "document_id": document_id,
        "segment_id": segment_id,
        "voice_profile": result["voice_profile"],
        "tts_provider": result.get("tts_provider", "chatterbox"),
        "voice": result.get("voice", result["voice_profile"]),
        "language": result["language"],
        "cached": result["cached"],
        "audio_path": result["audio_path"],
        "audio_url": f"{API_BASE}/audio/segments/{result['filename']}",
        "duration_ms": result["duration_ms"],
        "timings": result["timings"],
    }


@router.get("/tts/status")
def get_tts_status() -> dict:
    """Return TTS device/model/voice-profile diagnostics."""
    return tts_status()


@router.post("/tts/benchmark")
def run_tts_benchmark(payload: TtsBenchmarkRequest) -> dict:
    """Generate a short diagnostic clip without needing an open document."""
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Benchmark text is empty.")
    if payload.voice_profile != "zayn":
        raise HTTPException(
            status_code=400, detail="Only the Zayn voice profile is supported.")
    if payload.language not in {"en", "ar"}:
        raise HTTPException(
            status_code=400, detail="Benchmark language must be 'en' or 'ar'.")

    if payload.provider is not None and payload.provider not in {
        "azure_speech", "chatterbox"
    }:
        raise HTTPException(
            status_code=400,
            detail="Benchmark provider must be 'azure_speech' or 'chatterbox'.")

    try:
        result = generate_benchmark_audio(
            text,
            payload.language,
            provider=payload.provider,
            voice=payload.voice,
        )
    except MissingVoiceReferenceError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TTSGenerationError as exc:
        raise _tts_error(exc) from exc

    return {
        "status": "ok",
        "voice_profile": result["voice_profile"],
        "tts_provider": result.get("tts_provider", "chatterbox"),
        "voice": result.get("voice", result["voice_profile"]),
        "language": result["language"],
        "cached": result["cached"],
        "audio_path": result["audio_path"],
        "audio_url": f"{API_BASE}/audio/benchmarks/{result['filename']}",
        "duration_ms": result["duration_ms"],
        "timings": result["timings"],
    }


@router.get("/voice/profiles/zayn/status")
def get_zayn_voice_profile_status() -> dict:
    """Return whether the built-in Zayn voice profile is ready for TTS."""
    return zayn_profile_status()


@router.get("/audio/segments/{audio_filename}")
def get_segment_audio(audio_filename: str) -> FileResponse:
    """Serve a cached segment WAV from data/audio_cache/segments/ only."""
    path = audio_store.resolve_segment_file(audio_filename)
    if path is None:
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(
        path, media_type="audio/wav", filename=audio_filename)


@router.get("/audio/benchmarks/{audio_filename}")
def get_benchmark_audio(audio_filename: str) -> FileResponse:
    """Serve a cached benchmark WAV from data/audio_cache/benchmarks/ only."""
    path = audio_store.resolve_benchmark_file(audio_filename)
    if path is None:
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(
        path, media_type="audio/wav", filename=audio_filename)
