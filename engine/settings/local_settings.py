"""Local settings manager for Zayn.

Loads from environment variables (first priority) and a local JSON file (second priority).
Environment variables override local settings.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict

from engine.paths import DATA_DIR, REPO_ROOT

SETTINGS_DIR = DATA_DIR / "settings"
SETTINGS_PATH = SETTINGS_DIR / "zayn_settings.json"

# Support dotenv if available
try:
    import dotenv
    dotenv.load_dotenv(dotenv_path=REPO_ROOT / ".env.local")
except ImportError:
    pass

DEFAULT_SETTINGS = {
    "llm": {
        "provider": "anthropic",
        "base_url": "https://api.anthropic.com/v1",
        "model": "",
        "api_key": ""
    },
    "docling": {
        "python_path": ""
    },
    "mistral_ocr": {
        "api_key": "",
        "enabled": False,
        "model": "mistral-ocr-latest"
    },
    "knowledge_weaving": {
        "enabled": False,
        "deepseek_api_key": "",
        "deepseek_base_url": "https://api.deepseek.com/v1",
        "deepseek_model": "deepseek-chat",
        "temperature": 0.2,
        "max_context_chars": 24000,
        "auto_global_notes": False,
        "require_preview": True
    },
    "model_roles": {
        "serious_reasoning": {
            "provider": "deepseek",
            "model": "deepseek-reasoner",
        },
        "fast_routing": {
            "provider": "deepseek",
            "model": "deepseek-chat",
        },
        "extraction": {
            "provider": "deepseek",
            "model": "deepseek-chat",
        },
        "summarization": {
            "provider": "deepseek",
            "model": "deepseek-chat",
        },
        "project_synthesis": {
            "provider": "deepseek",
            "model": "deepseek-reasoner",
        },
        "document_explanation": {
            "provider": "deepseek",
            "model": "deepseek-reasoner",
        },
    },
    "learning_profiles": {
        "default_learning_profile": "deep_learning",
        "deep_learning_path": "",
        "academic_study_path": ""
    },
    "personal_context": {
        "enabled": True,
        "working_with_salim_path": ""
    },
    "apple_integrations": {
        "include_calendar_in_briefing": True,
        "include_reminders_in_briefing": True
    },
    "tts": {
        "provider": "azure_speech",
        "azure_speech": {
            "api_key": "",
            "region": "eastus",
            "voice": "en-GB-OllieMultilingualNeural",
            "output_format": "audio-24khz-48kbitrate-mono-mp3"
        },
        "cartesia": {
            "api_key": "",
            "model_id": "sonic-3.5",
            "voice_id": "7cf0e2b1-8daf-4fe4-89ad-f6039398f359",
            "pronunciation_dict_id": "pdict_wkVSuGo4hB75AcAukRhcJj",
            "output_format": "wav",
            "encoding": "pcm_s16le",
            "sample_rate": 44100,
            "speed": 1.0,
            "volume": 1.0,
            "api_version": "2026-03-01"
        },
        "chatterbox": {
            "enabled": True
        }
    },
    "voice_input": {
        "voice_transcription_provider": "cartesia",
        "openai_transcription_api_key": "",
        "openai_transcription_model": "gpt-4o-transcribe",
        "openai_transcription_prompt_enabled": True,
        "cartesia": {
            "api_key": "",
            "model_id": "ink-whisper",
            "language": "en"
        },
        "voice_transcription_language": "",
        "voice_transcription_max_duration_seconds": 90,
        "voice_transcription_store_audio": False,
        "voice_transcription_show_provider_badge": True
    },
    "voice_presence": {
        "enabled": False,
        "mode": "push_to_talk",
        "wake_provider": "manual_test",
        "preferred_input_device_id": "",
        "preferred_input_device_label": "",
        "wake_phrase": "Hey Zayn",
        "greeting_style": "casual",
        "spoken_acknowledgements_enabled": True,
        "spoken_progress_enabled": True,
        "spoken_feedback_enabled": True,
        "followup_listening_enabled": True,
        "transcript_preview_required": True,
        "store_audio": False,
        "store_transcript_previews": True,
        "store_full_voice_transcripts": False,
        "local_wake_detection_enabled": False,
        "global_wake": {
            "enabled": False,
            "pause_when_speaking": True,
            "keep_app_alive_in_menu_bar": False,
            "show_menu_bar_status": True,
            "start_at_login": {
                "enabled": False,
                "launch_mode": "menu_bar_only",
                "requires_explicit_global_wake_for_listening": True
            },
            "no_command_buffering": True
        },
        "conversation_mode": {
            "enabled": True,
            "default_mode": "single_turn",
            "keep_listening_after_result": False,
            "max_turns_per_session": 8,
            "idle_timeout_ms": 20000,
            "followup_timeout_ms": 6000,
            "require_transcript_preview": True,
            "hands_free_read_only_enabled": False,
            "hands_free_review_countdown_ms": 3000,
            "hands_free_allowed_safety": ["read_only"],
            "allow_read_only_auto_response": False,
            "allow_voice_confirmations_for_writes": False,
            "allow_external_actions_hands_free": False,
            "allow_settings_changes_hands_free": False,
            "turn_taking_enabled": True,
            "followup_listen_after_speaking_ms": 500,
            "followup_idle_timeout_ms": 10000,
            "thinking_silence_ms": 600,
            "pause_words_enabled": True,
            "interruption_controls_enabled": True,
            "barge_in_mode": "stop_button_only",
            "allow_true_barge_in": False,
            "memory": {
                "keep_session_context_enabled": True,
                "max_remembered_turns": 8,
                "clear_context_at_session_end": True,
                "persistent_memory_enabled": False
            },
            "study_mode": {
                "enabled": True,
                "default_difficulty": "normal",
                "questions_per_session": 5,
                "speak_questions": True
            }
        },
        "porcupine": {
            "access_key": "",
            "keyword_model_path": "",
            "keyword_model_label": "",
            "sensitivity": 0.5
        },
        "openwakeword": {
            "model_path": "",
            "model_label": "",
            "threshold": 0.5,
            "cooldown_ms": 2000,
            "selected_input_device_id": "",
            "selected_input_device_label": "",
            "selected_input_device_index": -1
        }
    },
    "exports": {
        "markdown_export_dir": "data/exports/markdown",
        "obsidian_vault_path": "/Users/salim/Zayn Vault",
        "obsidian_root_folder": "",
        "write_to_obsidian": True,
        "overwrite_existing": False,
        "mirror_internal_to_obsidian": False,
        "mirror_conversations": False,
        "mirror_workspace_memory": False,
        "mirror_activity": False,
        "mirror_tasks": False,
        "mirror_learning_traces": False,
        "mirror_weaving_queue": False
    }
}

def load_settings_file() -> Dict[str, Any]:
    """Load settings from the JSON file, or return empty dict if missing/invalid."""
    if not SETTINGS_PATH.exists():
        return {}
    try:
        data = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, UnicodeDecodeError):
        return {}

def save_settings_file(settings: Dict[str, Any]) -> None:
    """Save settings to the JSON file."""
    SETTINGS_DIR.mkdir(parents=True, exist_ok=True)
    SETTINGS_PATH.write_text(json.dumps(settings, indent=2, ensure_ascii=False), encoding="utf-8")

def get_settings() -> Dict[str, Any]:
    """Get the active settings, merging defaults, JSON file, and env vars."""
    active = json.loads(json.dumps(DEFAULT_SETTINGS))  # deep copy defaults
    
    # 1. File settings
    file_settings = load_settings_file()
    for section in ["llm", "docling", "mistral_ocr", "knowledge_weaving", "model_roles", "learning_profiles", "personal_context", "apple_integrations", "tts", "voice_input", "voice_presence", "exports"]:
        if section in file_settings and isinstance(file_settings[section], dict):
            for k, v in file_settings[section].items():
                if (
                    isinstance(v, dict)
                    and isinstance(active[section].get(k), dict)
                ):
                    active[section][k].update(v)
                elif k in active[section]:
                    active[section][k] = v
                    
    # 2. Environment variables override file settings
    env_overrides = {
        "llm": {
            "provider": os.environ.get("ZAYN_LLM_PROVIDER"),
            "base_url": os.environ.get("ZAYN_LLM_BASE_URL"),
            "model": os.environ.get("ZAYN_LLM_MODEL"),
            "api_key": os.environ.get("ZAYN_LLM_API_KEY"),
        },
        "docling": {
            "python_path": os.environ.get("ZAYN_DOCLING_PYTHON")
        },
        "mistral_ocr": {
            "api_key": os.environ.get("ZAYN_MISTRAL_API_KEY") or os.environ.get("MISTRAL_API_KEY"),
            "enabled": os.environ.get("ZAYN_MISTRAL_OCR_ENABLED"),
            "model": os.environ.get("ZAYN_MISTRAL_OCR_MODEL"),
        },
        "knowledge_weaving": {
            "enabled": os.environ.get("ZAYN_KNOWLEDGE_WEAVING_ENABLED"),
            "deepseek_api_key": os.environ.get("ZAYN_DEEPSEEK_API_KEY") or os.environ.get("DEEPSEEK_API_KEY"),
            "deepseek_base_url": os.environ.get("ZAYN_DEEPSEEK_BASE_URL"),
            "deepseek_model": os.environ.get("ZAYN_DEEPSEEK_MODEL"),
        },
        "model_roles": {
            "serious_reasoning": {
                "provider": os.environ.get("ZAYN_SERIOUS_REASONING_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_PRO_MODEL") or os.environ.get("ZAYN_SERIOUS_REASONING_MODEL"),
            },
            "project_synthesis": {
                "provider": os.environ.get("ZAYN_PROJECT_SYNTHESIS_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_PRO_MODEL") or os.environ.get("ZAYN_PROJECT_SYNTHESIS_MODEL"),
            },
            "document_explanation": {
                "provider": os.environ.get("ZAYN_DOCUMENT_EXPLANATION_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_PRO_MODEL") or os.environ.get("ZAYN_DOCUMENT_EXPLANATION_MODEL"),
            },
            "fast_routing": {
                "provider": os.environ.get("ZAYN_FAST_ROUTING_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_FLASH_MODEL") or os.environ.get("ZAYN_FAST_ROUTING_MODEL"),
            },
            "extraction": {
                "provider": os.environ.get("ZAYN_EXTRACTION_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_FLASH_MODEL") or os.environ.get("ZAYN_EXTRACTION_MODEL"),
            },
            "summarization": {
                "provider": os.environ.get("ZAYN_SUMMARIZATION_PROVIDER"),
                "model": os.environ.get("ZAYN_DEEPSEEK_FLASH_MODEL") or os.environ.get("ZAYN_SUMMARIZATION_MODEL"),
            },
        },
        "learning_profiles": {
            "default_learning_profile": os.environ.get("ZAYN_DEFAULT_LEARNING_PROFILE"),
            "deep_learning_path": os.environ.get("ZAYN_DEEP_LEARNING_PROFILE_PATH"),
            "academic_study_path": os.environ.get("ZAYN_ACADEMIC_STUDY_PROFILE_PATH"),
        },
        "personal_context": {
            "enabled": os.environ.get("ZAYN_PERSONAL_CONTEXT_ENABLED"),
            "working_with_salim_path": os.environ.get("ZAYN_WORKING_WITH_SALIM_PATH"),
        },
        "apple_integrations": {
            "include_calendar_in_briefing": os.environ.get("ZAYN_INCLUDE_APPLE_CALENDAR_IN_BRIEFING"),
            "include_reminders_in_briefing": os.environ.get("ZAYN_INCLUDE_APPLE_REMINDERS_IN_BRIEFING"),
        },
        "tts": {
            "provider": os.environ.get("ZAYN_TTS_PROVIDER"),
        },
        "tts.azure_speech": {
            "api_key": os.environ.get("ZAYN_AZURE_SPEECH_KEY"),
            "region": os.environ.get("ZAYN_AZURE_SPEECH_REGION"),
            "voice": os.environ.get("ZAYN_AZURE_SPEECH_VOICE"),
        },
        "tts.cartesia": {
            "api_key": os.environ.get("ZAYN_CARTESIA_API_KEY"),
            "model_id": os.environ.get("ZAYN_CARTESIA_MODEL_ID"),
            "voice_id": os.environ.get("ZAYN_CARTESIA_VOICE_ID"),
            "pronunciation_dict_id": os.environ.get("ZAYN_CARTESIA_PRONUNCIATION_DICT_ID"),
            "output_format": os.environ.get("ZAYN_CARTESIA_OUTPUT_FORMAT"),
            "encoding": os.environ.get("ZAYN_CARTESIA_ENCODING"),
            "sample_rate": os.environ.get("ZAYN_CARTESIA_SAMPLE_RATE"),
            "speed": os.environ.get("ZAYN_CARTESIA_SPEED"),
            "volume": os.environ.get("ZAYN_CARTESIA_VOLUME"),
            "api_version": os.environ.get("ZAYN_CARTESIA_API_VERSION"),
        },
        "voice_input.cartesia": {
            "api_key": os.environ.get("ZAYN_CARTESIA_STT_API_KEY") or os.environ.get("ZAYN_CARTESIA_API_KEY"),
            "model_id": os.environ.get("ZAYN_CARTESIA_STT_MODEL_ID"),
            "language": os.environ.get("ZAYN_CARTESIA_STT_LANGUAGE"),
        },
        "voice_input": {
            "voice_transcription_provider": os.environ.get("ZAYN_VOICE_TRANSCRIPTION_PROVIDER"),
            "openai_transcription_api_key": os.environ.get("ZAYN_OPENAI_TRANSCRIPTION_API_KEY") or os.environ.get("OPENAI_TRANSCRIPTION_API_KEY") or os.environ.get("OPENAI_API_KEY"),
            "openai_transcription_model": os.environ.get("ZAYN_OPENAI_TRANSCRIPTION_MODEL"),
            "openai_transcription_prompt_enabled": os.environ.get("ZAYN_OPENAI_TRANSCRIPTION_PROMPT_ENABLED"),
            "voice_transcription_language": os.environ.get("ZAYN_VOICE_TRANSCRIPTION_LANGUAGE"),
            "voice_transcription_max_duration_seconds": os.environ.get("ZAYN_VOICE_TRANSCRIPTION_MAX_DURATION_SECONDS"),
            "voice_transcription_store_audio": os.environ.get("ZAYN_VOICE_TRANSCRIPTION_STORE_AUDIO"),
            "voice_transcription_show_provider_badge": os.environ.get("ZAYN_VOICE_TRANSCRIPTION_SHOW_PROVIDER_BADGE"),
        },
        "voice_presence": {
            "enabled": os.environ.get("ZAYN_VOICE_PRESENCE_ENABLED"),
            "mode": os.environ.get("ZAYN_VOICE_PRESENCE_MODE"),
            "wake_provider": os.environ.get("ZAYN_WAKE_PROVIDER"),
            "preferred_input_device_id": os.environ.get("ZAYN_VOICE_PRESENCE_DEVICE_ID"),
            "preferred_input_device_label": os.environ.get("ZAYN_VOICE_PRESENCE_DEVICE_LABEL"),
            "wake_phrase": os.environ.get("ZAYN_VOICE_PRESENCE_WAKE_PHRASE"),
            "greeting_style": os.environ.get("ZAYN_VOICE_PRESENCE_GREETING_STYLE"),
            "spoken_acknowledgements_enabled": os.environ.get("ZAYN_VOICE_PRESENCE_SPOKEN_ACKS"),
            "spoken_progress_enabled": os.environ.get("ZAYN_VOICE_PRESENCE_SPOKEN_PROGRESS"),
            "spoken_feedback_enabled": os.environ.get("ZAYN_VOICE_PRESENCE_SPOKEN_FEEDBACK"),
            "followup_listening_enabled": os.environ.get("ZAYN_VOICE_PRESENCE_FOLLOWUP_LISTENING"),
            "transcript_preview_required": os.environ.get("ZAYN_VOICE_PRESENCE_TRANSCRIPT_PREVIEW_REQUIRED"),
            "store_audio": os.environ.get("ZAYN_VOICE_PRESENCE_STORE_AUDIO"),
            "store_transcript_previews": os.environ.get("ZAYN_VOICE_PRESENCE_STORE_TRANSCRIPT_PREVIEWS"),
            "store_full_voice_transcripts": os.environ.get("ZAYN_VOICE_PRESENCE_STORE_FULL_TRANSCRIPTS"),
            "local_wake_detection_enabled": os.environ.get("ZAYN_VOICE_PRESENCE_LOCAL_WAKE_ENABLED"),
        },
        "voice_presence.global_wake": {
            "enabled": os.environ.get("ZAYN_VOICE_PRESENCE_GLOBAL_WAKE_ENABLED"),
            "keep_app_alive_in_menu_bar": os.environ.get("ZAYN_VOICE_PRESENCE_KEEP_APP_ALIVE"),
        },
        "voice_presence.conversation_mode": {
            "enabled": os.environ.get("ZAYN_CONVERSATION_MODE_ENABLED"),
            "default_mode": os.environ.get("ZAYN_CONVERSATION_MODE_DEFAULT"),
            "keep_listening_after_result": os.environ.get("ZAYN_CONVERSATION_KEEP_LISTENING"),
            "max_turns_per_session": os.environ.get("ZAYN_CONVERSATION_MAX_TURNS"),
            "idle_timeout_ms": os.environ.get("ZAYN_CONVERSATION_IDLE_TIMEOUT_MS"),
            "followup_timeout_ms": os.environ.get("ZAYN_CONVERSATION_FOLLOWUP_TIMEOUT_MS"),
            "require_transcript_preview": os.environ.get("ZAYN_CONVERSATION_REQUIRE_TRANSCRIPT_PREVIEW"),
            "hands_free_read_only_enabled": os.environ.get("ZAYN_CONVERSATION_HANDS_FREE_READ_ONLY"),
            "hands_free_review_countdown_ms": os.environ.get("ZAYN_CONVERSATION_HANDS_FREE_COUNTDOWN_MS"),
            "allow_read_only_auto_response": os.environ.get("ZAYN_CONVERSATION_READ_ONLY_AUTO_RESPONSE"),
            "allow_voice_confirmations_for_writes": os.environ.get("ZAYN_CONVERSATION_VOICE_WRITE_CONFIRMATIONS"),
            "allow_external_actions_hands_free": os.environ.get("ZAYN_CONVERSATION_EXTERNAL_HANDS_FREE"),
            "allow_settings_changes_hands_free": os.environ.get("ZAYN_CONVERSATION_SETTINGS_HANDS_FREE"),
            "turn_taking_enabled": os.environ.get("ZAYN_CONVERSATION_TURN_TAKING_ENABLED"),
            "followup_listen_after_speaking_ms": os.environ.get("ZAYN_CONVERSATION_FOLLOWUP_DELAY_MS"),
            "followup_idle_timeout_ms": os.environ.get("ZAYN_CONVERSATION_FOLLOWUP_IDLE_TIMEOUT_MS"),
            "thinking_silence_ms": os.environ.get("ZAYN_CONVERSATION_THINKING_SILENCE_MS"),
            "pause_words_enabled": os.environ.get("ZAYN_CONVERSATION_PAUSE_WORDS_ENABLED"),
            "interruption_controls_enabled": os.environ.get("ZAYN_CONVERSATION_INTERRUPTION_CONTROLS_ENABLED"),
            "barge_in_mode": os.environ.get("ZAYN_CONVERSATION_BARGE_IN_MODE"),
            "allow_true_barge_in": os.environ.get("ZAYN_CONVERSATION_ALLOW_TRUE_BARGE_IN"),
        },
        "voice_presence.porcupine": {
            "access_key": os.environ.get("ZAYN_PORCUPINE_ACCESS_KEY"),
            "keyword_model_path": os.environ.get("ZAYN_PORCUPINE_MODEL_PATH"),
            "sensitivity": os.environ.get("ZAYN_PORCUPINE_SENSITIVITY"),
        },
        "voice_presence.openwakeword": {
            "model_path": os.environ.get("ZAYN_OPENWAKEWORD_MODEL_PATH"),
            "threshold": os.environ.get("ZAYN_OPENWAKEWORD_THRESHOLD"),
            "cooldown_ms": os.environ.get("ZAYN_OPENWAKEWORD_COOLDOWN_MS"),
            "selected_input_device_id": os.environ.get("ZAYN_OPENWAKEWORD_DEVICE_ID"),
            "selected_input_device_index": os.environ.get("ZAYN_OPENWAKEWORD_DEVICE_INDEX"),
        }
    }
    
    for section, overrides in env_overrides.items():
        if "." in section:
            outer, inner = section.split(".", 1)
            for k, v in overrides.items():
                if v is not None:
                    if inner == "conversation_mode" and k in {"enabled", "keep_listening_after_result", "require_transcript_preview", "hands_free_read_only_enabled", "allow_read_only_auto_response", "allow_voice_confirmations_for_writes", "allow_external_actions_hands_free", "allow_settings_changes_hands_free", "turn_taking_enabled", "pause_words_enabled", "interruption_controls_enabled", "allow_true_barge_in"}:
                        active[outer][inner][k] = v.strip().lower() not in {"0", "false", "no", "off"}
                    elif inner == "conversation_mode" and k in {"max_turns_per_session", "idle_timeout_ms", "followup_timeout_ms", "hands_free_review_countdown_ms", "followup_listen_after_speaking_ms", "followup_idle_timeout_ms", "thinking_silence_ms"}:
                        try:
                            active[outer][inner][k] = int(v)
                        except ValueError:
                            pass
                    else:
                        active[outer][inner][k] = v
            continue
        if section == "model_roles":
            for role, role_overrides in overrides.items():
                for key, value in role_overrides.items():
                    if value is not None:
                        active[section].setdefault(role, {})
                        active[section][role][key] = value
            continue
        for k, v in overrides.items():
            if v is not None:
                if (
                    (section == "personal_context" and k == "enabled")
                    or (section == "mistral_ocr" and k == "enabled")
                    or (section == "knowledge_weaving" and k in {"enabled", "auto_global_notes", "require_preview"})
                    or (section == "voice_input" and k in {"openai_transcription_prompt_enabled", "voice_transcription_store_audio", "voice_transcription_show_provider_badge"})
                    or (section == "voice_presence" and k in {"enabled", "spoken_acknowledgements_enabled", "spoken_progress_enabled", "spoken_feedback_enabled", "followup_listening_enabled", "transcript_preview_required", "store_audio", "store_transcript_previews", "store_full_voice_transcripts", "local_wake_detection_enabled"})
                    or (section == "voice_presence.global_wake" and k in {"enabled", "pause_when_speaking", "keep_app_alive_in_menu_bar", "show_menu_bar_status"})
                    or (section == "voice_presence.global_wake.start_at_login" and k == "enabled")
                    or section == "apple_integrations"
                ):
                    active[section][k] = v.strip().lower() not in {"0", "false", "no", "off"}
                elif section == "voice_input" and k == "voice_transcription_max_duration_seconds":
                    try:
                        active[section][k] = int(v)
                    except ValueError:
                        pass
                else:
                    active[section][k] = v

    voice_presence = active.get("voice_presence", {})

    # GW-2/3/4/5/7 safety locks
    global_wake = voice_presence.setdefault("global_wake", {})
    global_wake["no_command_buffering"] = True
    
    # Migrate bool start_at_login to dict if needed
    start_at_login_raw = global_wake.get("start_at_login")
    if isinstance(start_at_login_raw, bool):
        global_wake["start_at_login"] = {
            "enabled": start_at_login_raw,
            "launch_mode": "menu_bar_only"
        }
    
    start_at_login = global_wake.setdefault("start_at_login", {})
    if not isinstance(start_at_login, dict):
        start_at_login = {"enabled": False, "launch_mode": "menu_bar_only"}
        global_wake["start_at_login"] = start_at_login
        
    start_at_login["requires_explicit_global_wake_for_listening"] = True
    if start_at_login.get("launch_mode") not in {"menu_bar_only", "restore_window"}:
        start_at_login["launch_mode"] = "menu_bar_only"

    # Conversation safety locks: CM-1 adds session behavior, not permission bypass.
    voice_presence["transcript_preview_required"] = True
    conversation = voice_presence.setdefault("conversation_mode", {})
    conversation["require_transcript_preview"] = True
    conversation["allow_read_only_auto_response"] = False
    conversation["allow_voice_confirmations_for_writes"] = False
    conversation["allow_external_actions_hands_free"] = False
    conversation["allow_settings_changes_hands_free"] = False
    conversation["allow_true_barge_in"] = False
    conversation["hands_free_allowed_safety"] = ["read_only"]
    if conversation.get("default_mode") not in {"single_turn", "conversation"}:
        conversation["default_mode"] = "single_turn"
    if conversation.get("barge_in_mode") not in {"off", "stop_button_only", "planned"}:
        conversation["barge_in_mode"] = "stop_button_only"
    try:
        conversation["max_turns_per_session"] = min(20, max(1, int(conversation.get("max_turns_per_session", 8))))
    except (TypeError, ValueError):
        conversation["max_turns_per_session"] = 8
    try:
        conversation["idle_timeout_ms"] = min(120000, max(5000, int(conversation.get("idle_timeout_ms", 20000))))
    except (TypeError, ValueError):
        conversation["idle_timeout_ms"] = 20000
    try:
        conversation["followup_timeout_ms"] = min(30000, max(3000, int(conversation.get("followup_timeout_ms", 6000))))
    except (TypeError, ValueError):
        conversation["followup_timeout_ms"] = 6000
    try:
        conversation["hands_free_review_countdown_ms"] = min(10000, max(1000, int(conversation.get("hands_free_review_countdown_ms", 3000))))
    except (TypeError, ValueError):
        conversation["hands_free_review_countdown_ms"] = 3000
    try:
        conversation["followup_listen_after_speaking_ms"] = min(5000, max(0, int(conversation.get("followup_listen_after_speaking_ms", 500))))
    except (TypeError, ValueError):
        conversation["followup_listen_after_speaking_ms"] = 500
    try:
        conversation["followup_idle_timeout_ms"] = min(30000, max(3000, int(conversation.get("followup_idle_timeout_ms", 10000))))
    except (TypeError, ValueError):
        conversation["followup_idle_timeout_ms"] = 10000
    try:
        conversation["thinking_silence_ms"] = min(5000, max(0, int(conversation.get("thinking_silence_ms", 600))))
    except (TypeError, ValueError):
        conversation["thinking_silence_ms"] = 600

    # Ensure TTS provider is valid
    tts = active.setdefault("tts", {})
    if tts.get("provider") not in {"azure_speech", "cartesia", "chatterbox", "none"}:
        tts["provider"] = "azure_speech"

    # Default model_id if missing for Cartesia
    cartesia = tts.setdefault("cartesia", {})
    if not cartesia.get("model_id"):
        cartesia["model_id"] = "sonic-3.5"
    if not cartesia.get("voice_id"):
        cartesia["voice_id"] = "7cf0e2b1-8daf-4fe4-89ad-f6039398f359"
    if not cartesia.get("output_format"):
        cartesia["output_format"] = "wav"
    if not cartesia.get("encoding"):
        cartesia["encoding"] = "pcm_s16le"
    if not cartesia.get("sample_rate"):
        cartesia["sample_rate"] = 44100
    if cartesia.get("speed") is None:
        cartesia["speed"] = 1.0
    if cartesia.get("volume") is None:
        cartesia["volume"] = 1.0
    if not cartesia.get("api_version"):
        cartesia["api_version"] = "2026-03-01"
    if not cartesia.get("pronunciation_dict_id"):
        cartesia["pronunciation_dict_id"] = "pdict_wkVSuGo4hB75AcAukRhcJj"

    # Force MP3 for Azure if legacy WAV is detected or missing
    azure = tts.setdefault("azure_speech", {})
    if azure.get("output_format") in {None, "", "riff-24khz-16bit-mono-pcm"}:
        azure["output_format"] = "audio-24khz-48kbitrate-mono-mp3"

    # Ensure voice input provider is valid
    voice_input = active.setdefault("voice_input", {})
    if voice_input.get("voice_transcription_provider") not in {"none", "openai", "cartesia", "groq_future", "local_whisper_future", "custom_endpoint_future"}:
        voice_input["voice_transcription_provider"] = "none"

    # Default model_id if missing for Cartesia STT
    cartesia_stt = voice_input.setdefault("cartesia", {})
    if not cartesia_stt.get("model_id"):
        cartesia_stt["model_id"] = "ink-whisper"
    if not cartesia_stt.get("language"):
        cartesia_stt["language"] = "en"

    # Migration: Force Cartesia as the primary active provider
    # Legacy providers (OpenAI/Azure) are detached from the active path
    if tts.get("provider") != "cartesia":
        tts["provider"] = "cartesia"
    if voice_input.get("voice_transcription_provider") != "cartesia":
        voice_input["voice_transcription_provider"] = "cartesia"

    return active

def get_public_settings() -> Dict[str, Any]:
    """Return settings with sensitive fields (API key) masked."""
    settings = get_settings()
    llm = settings.get("llm", {})
    api_key = llm.get("api_key", "")
    
    # Mask API key, add boolean flag
    llm["api_key_configured"] = bool(api_key and api_key.strip())
    if "api_key" in llm:
        del llm["api_key"]

    mistral = settings.get("mistral_ocr", {})
    mistral_key = mistral.get("api_key", "")
    mistral["api_key_configured"] = bool(mistral_key and mistral_key.strip())
    if "api_key" in mistral:
        del mistral["api_key"]

    weaving = settings.get("knowledge_weaving", {})
    deepseek_key = weaving.get("deepseek_api_key", "")
    weaving["deepseek_api_key_configured"] = bool(deepseek_key and deepseek_key.strip())
    if "deepseek_api_key" in weaving:
        del weaving["deepseek_api_key"]

    tts = settings.get("tts", {})
    azure = tts.get("azure_speech", {})
    azure_key = azure.get("api_key", "")
    azure["api_key_configured"] = bool(azure_key and azure_key.strip())
    if "api_key" in azure:
        del azure["api_key"]

    # Mask Cartesia keys with shared status support
    tts = settings.get("tts", {})
    cartesia_tts = tts.get("cartesia", {})
    voice_input = settings.get("voice_input", {})
    cartesia_stt = voice_input.get("cartesia", {})
    
    tts_key = cartesia_tts.get("api_key", "").strip()
    stt_key = cartesia_stt.get("api_key", "").strip()
    shared_cartesia_configured = bool(tts_key or stt_key)
    
    cartesia_tts["api_key_configured"] = shared_cartesia_configured
    cartesia_stt["api_key_configured"] = shared_cartesia_configured
    
    if "api_key" in cartesia_tts:
        del cartesia_tts["api_key"]
    if "api_key" in cartesia_stt:
        del cartesia_stt["api_key"]

    # Mask OpenAI key
    openai_key = voice_input.get("openai_transcription_api_key", "")
    voice_input["openai_transcription_api_key_configured"] = bool(openai_key and openai_key.strip())
    if "openai_transcription_api_key" in voice_input:
        del voice_input["openai_transcription_api_key"]
        
    voice_presence = settings.get("voice_presence", {})
    porcupine = voice_presence.get("porcupine", {})
    porcupine_key = porcupine.get("access_key", "")
    porcupine["access_key_configured"] = bool(porcupine_key and porcupine_key.strip())
    if "access_key" in porcupine:
        del porcupine["access_key"]

    return settings
