"""Azure Speech provider for Zayn live reading TTS."""

from __future__ import annotations

import importlib.util
import logging
import time
import wave
from pathlib import Path
from typing import Any

from engine.storage import audio_store
from engine.tts.chatterbox_service import TTSGenerationError, detect_language

logger = logging.getLogger("zayn.tts")

PROVIDER_ID = "azure_speech"
PROVIDER_LABEL = "Zayn Voice - Azure Ollie"
DEFAULT_VOICE = "en-GB-OllieMultilingualNeural"
DEFAULT_REGION = "eastus"
DEFAULT_OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3"


def _now_ms() -> float:
    return time.perf_counter() * 1000


def _settings_block(settings: dict[str, Any]) -> dict[str, Any]:
    tts = settings.get("tts", {})
    azure = tts.get("azure_speech", {})
    return {
        "api_key": (azure.get("api_key") or "").strip(),
        "region": (azure.get("region") or DEFAULT_REGION).strip(),
        "voice": (azure.get("voice") or DEFAULT_VOICE).strip(),
        "output_format": (
            azure.get("output_format") or DEFAULT_OUTPUT_FORMAT
        ).strip(),
    }


def is_sdk_available() -> bool:
    try:
        return (
            importlib.util.find_spec("azure.cognitiveservices.speech")
            is not None
        )
    except ModuleNotFoundError:
        return False


def status(settings: dict[str, Any]) -> dict[str, Any]:
    azure = _settings_block(settings)
    return {
        "provider": PROVIDER_ID,
        "label": PROVIDER_LABEL,
        "configured": bool(azure["api_key"] and azure["region"]),
        "api_key_configured": bool(azure["api_key"]),
        "region": azure["region"],
        "voice": azure["voice"],
        "output_format": azure["output_format"],
        "sdk_available": is_sdk_available(),
    }


def _require_config(settings: dict[str, Any]) -> dict[str, Any]:
    azure = _settings_block(settings)
    if not azure["api_key"]:
        raise TTSGenerationError(
            "Azure Speech is selected but no API key is configured. "
            "Open Settings -> Zayn Voice and add your Azure Speech key."
        )
    if not azure["region"]:
        raise TTSGenerationError(
            "Azure Speech is selected but no region is configured. "
            "Open Settings -> Zayn Voice and enter your Azure Speech region "
            "(for example eastus or eastus2)."
        )
    return azure


def _speech_output_format(speechsdk: Any, output_format: str) -> Any:
    formats = speechsdk.SpeechSynthesisOutputFormat
    fmt = output_format.lower()
    
    def get_attr(name: str):
        # Case-insensitive lookup for SDK resilience
        for attr in dir(formats):
            if attr.lower() == name.lower():
                return getattr(formats, attr)
        return None

    if "mp3" in fmt:
        # Try preferred then fallbacks
        for name in [
            "Audio24Khz48KBitRateMonoMp3",
            "Audio24Khz96KBitRateMonoMp3",
            "Audio16Khz32KBitRateMonoMp3",
            "Audio48Khz96KBitRateMonoMp3"
        ]:
            val = get_attr(name)
            if val is not None:
                return val
        
        # Final fallback: try to find ANYTHING mp3 mono
        for attr in dir(formats):
            a_low = attr.lower()
            if "mp3" in a_low and "mono" in a_low:
                return getattr(formats, attr)
                
    if "riff-24khz-16bit-mono-pcm" in fmt:
        val = get_attr("Riff24Khz16BitMonoPcm")
        if val is not None:
            return val
        
    if "riff-16khz-16bit-mono-pcm" in fmt:
        val = get_attr("Riff16Khz16BitMonoPcm")
        if val is not None:
            return val
        
    # If still nothing, or explicitly requested WAV, fall back to safest standard RIFF
    return formats.Riff24Khz16BitMonoPcm


def _audio_duration_ms(path: Path) -> int | None:
    if not path.suffix.lower() == ".wav":
        return None
    try:
        with wave.open(str(path), "rb") as wav_file:
            frames = wav_file.getnframes()
            rate = wav_file.getframerate()
            if rate:
                return round(frames / rate * 1000)
    except Exception:
        return None
    return None


def _metadata(
    *,
    filename: str,
    output_path: Path,
    language: str,
    voice: str,
    text: str,
) -> dict[str, Any]:
    return {
        "voice_profile": "zayn",
        "tts_provider": PROVIDER_ID,
        "voice": voice,
        "language": language,
        "filename": filename,
        "audio_path": audio_store.repo_relative(output_path),
        "duration_ms": None,
        "timings": {
            "provider": PROVIDER_ID,
            "voice": voice,
            "configured_device": "cloud",
            "resolved_device": "azure",
            "model_class": "AzureSpeech",
            "language": language,
            "text_chars": len(text),
            "model_load_ms": 0.0,
            "generation_ms": 0.0,
            "save_ms": 0.0,
            "total_ms": 0.0,
            "audio_duration_ms": None,
            "real_time_factor": None,
        },
    }


def _complete_duration(result: dict[str, Any], output_path: Path) -> None:
    duration_ms = _audio_duration_ms(output_path)
    result["duration_ms"] = duration_ms
    result["timings"]["audio_duration_ms"] = duration_ms
    if duration_ms:
        result["timings"]["real_time_factor"] = round(
            result["timings"]["total_ms"] / duration_ms, 2)


def _raise_cancelled(result: Any) -> None:
    details = getattr(result, "cancellation_details", None)
    reason = getattr(details, "reason", None) if details else None
    error = getattr(details, "error_details", None) if details else None
    
    message = "Azure Speech synthesis was canceled."
    if error:
        error_str = str(error)
        if "USP error: timeout" in error_str or "timed out" in error_str.lower():
            message = "Azure Speech timed out before returning audio. Check key, region, voice, and network."
        elif "operation is not supported" in error_str.lower():
            message = "Azure Speech failed: The operation is not supported by the current system environment or SDK version. Check dependencies."
        else:
            message = error_str
    elif reason:
        message = f"Synthesis canceled: {reason}"
        
    raise TTSGenerationError(f"Azure Speech failed. {message}")


def _synthesize_to_file(text: str, output_path: Path, settings: dict[str, Any],
                        result: dict[str, Any]) -> None:
    azure = _require_config(settings)
    try:
        import azure.cognitiveservices.speech as speechsdk
    except Exception as exc:  # noqa: BLE001
        raise TTSGenerationError(
            "Azure Speech SDK is not installed. Install dependencies with "
            "python3.11 -m pip install -r requirements.txt."
        ) from exc

    try:
        speech_config = speechsdk.SpeechConfig(
            subscription=azure["api_key"], region=azure["region"])
        speech_config.speech_synthesis_voice_name = azure["voice"]
        speech_config.set_speech_synthesis_output_format(
            _speech_output_format(speechsdk, azure["output_format"]))
        speech_config.set_property(speechsdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "15000")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        audio_config = speechsdk.audio.AudioOutputConfig(filename=str(output_path))
        synthesizer = speechsdk.SpeechSynthesizer(
            speech_config=speech_config, audio_config=audio_config)

        generation_started = _now_ms()
        synthesis_result = synthesizer.speak_text_async(text).get()
        result["timings"]["generation_ms"] = round(
            _now_ms() - generation_started, 2)

        if synthesis_result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
            _raise_cancelled(synthesis_result)
    except (TTSGenerationError, AttributeError) as exc:
        if isinstance(exc, AttributeError):
            logger.exception("Azure SDK Attribute Error")
            raise TTSGenerationError(
                "Azure Speech SDK compatibility error: Zayn requested an output format or "
                "SDK feature that is not available in your installed Azure Speech SDK version. "
                f"Detail: {str(exc)}"
            ) from exc
        raise
    except Exception as exc:  # noqa: BLE001
        logger.exception("Azure Speech generation failed")
        raise TTSGenerationError(
            f"Azure Speech failed ({type(exc).__name__}). Check the key, "
            "region, voice name, and network connection."
        ) from exc


def generate_segment_audio(
    *,
    document_id: str,
    segment_id: str,
    text: str,
    settings: dict[str, Any],
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Segment has no text to speak.")
    azure = _settings_block(settings)
    language = detect_language(text)
    total_started = _now_ms()
    filename = audio_store.segment_cache_filename(
        document_id=document_id,
        segment_id=segment_id,
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=azure["voice"],
        language=language,
        cfg_weight=0.0,
        exaggeration=0.0,
        output_format=azure["output_format"],
    )
    output_path = audio_store.segment_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=language,
        voice=azure["voice"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        _complete_duration(result, output_path)
        return result

    _synthesize_to_file(text, output_path, settings, result)
    
    # Verify content format
    try:
        with open(output_path, "rb") as f:
            header = f.read(12)
            if "mp3" in azure["output_format"].lower():
                # MP3 can start with ID3 or frame sync
                if not (header.startswith(b"ID3") or (len(header) > 1 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)):
                    logger.warning("Azure returned non-MP3 data for MP3 request. Header: %s", header.hex())
            elif "riff" in azure["output_format"].lower():
                if not header.startswith(b"RIFF"):
                    logger.warning("Azure returned non-WAV data for WAV request. Header: %s", header.hex())
    except Exception:
        pass

    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    _complete_duration(result, output_path)
    return result


def generate_benchmark_audio(
    *,
    text: str,
    language: str | None,
    settings: dict[str, Any],
    voice: str | None = None,
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Benchmark text cannot be empty.")
    azure = _settings_block(settings)
    if voice:
        azure["voice"] = voice
        
    # FORCE MP3 for diagnostics regardless of settings
    azure["output_format"] = DEFAULT_OUTPUT_FORMAT
    
    route = language or detect_language(text)
    total_started = _now_ms()
    filename = audio_store.benchmark_cache_filename(
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=azure["voice"],
        language=route,
        cfg_weight=0.0,
        exaggeration=0.0,
        output_format=azure["output_format"],
    )
    output_path = audio_store.benchmark_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=route,
        voice=azure["voice"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        _complete_duration(result, output_path)
        return result

    benchmark_settings = {
        **settings,
        "tts": {
            **settings.get("tts", {}),
            "azure_speech": {
                **settings.get("tts", {}).get("azure_speech", {}),
                "voice": azure["voice"],
            },
        },
    }
    _synthesize_to_file(text, output_path, benchmark_settings, result)
    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    _complete_duration(result, output_path)
    return result


def generate_message_audio(
    *,
    conversation_id: str,
    message_id: str,
    text: str,
    settings: dict[str, Any],
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Assistant message has no text to speak.")
    azure = _settings_block(settings)
    language = detect_language(text)
    total_started = _now_ms()
    filename = audio_store.message_cache_filename(
        conversation_id=conversation_id,
        message_id=message_id,
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=azure["voice"],
        language=language,
        cfg_weight=0.0,
        exaggeration=0.0,
        output_format=azure["output_format"],
    )
    output_path = audio_store.message_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=language,
        voice=azure["voice"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        _complete_duration(result, output_path)
        return result

    _synthesize_to_file(text, output_path, settings, result)
    
    # Verify content format
    try:
        with open(output_path, "rb") as f:
            header = f.read(12)
            if "mp3" in azure["output_format"].lower():
                # MP3 can start with ID3 or frame sync
                if not (header.startswith(b"ID3") or (len(header) > 1 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)):
                    logger.warning("Azure returned non-MP3 data for MP3 request. Header: %s", header.hex())
            elif "riff" in azure["output_format"].lower():
                if not header.startswith(b"RIFF"):
                    logger.warning("Azure returned non-WAV data for WAV request. Header: %s", header.hex())
    except Exception:
        pass

    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    _complete_duration(result, output_path)
    return result
