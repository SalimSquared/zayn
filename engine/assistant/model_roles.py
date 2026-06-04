"""Model role status for Zayn's brain layer.

This module reports which configured provider/model should be used for each
assistant role. It does not execute model calls and never exposes API keys.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from engine.assistant.providers import PROVIDERS
from engine.settings.local_settings import get_settings


@dataclass(frozen=True)
class RoleSpec:
    id: str
    display_label: str
    preferred_label: str
    use_cases: str
    fallback_available: bool


ROLE_SPECS: tuple[RoleSpec, ...] = (
    RoleSpec(
        "serious_reasoning",
        "Serious Reasoning",
        "DeepSeek Pro",
        "Complex explanations, planning, source comparison, and careful synthesis.",
        True,
    ),
    RoleSpec(
        "fast_routing",
        "Fast Helper",
        "DeepSeek Flash",
        "Command refinement, quick routing, and lightweight transformations.",
        True,
    ),
    RoleSpec(
        "extraction",
        "Extraction",
        "DeepSeek Flash",
        "Short structured extraction, cleanup, and simple payload preparation.",
        True,
    ),
    RoleSpec(
        "summarization",
        "Summarization",
        "DeepSeek Flash",
        "Short summaries by default; complex synthesis can move to Pro.",
        True,
    ),
    RoleSpec(
        "project_synthesis",
        "Project Synthesis",
        "DeepSeek Pro",
        "Project state, source synthesis, and research-level reasoning.",
        True,
    ),
    RoleSpec(
        "document_explanation",
        "Document Explanation",
        "DeepSeek Pro",
        "Grounded explanations of selected passages and document context.",
        True,
    ),
    RoleSpec(
        "fallback_deterministic",
        "Deterministic Fallback",
        "Local deterministic routing",
        "Safe command routing when no model is configured or needed.",
        True,
    ),
)


def _deepseek_key(settings: dict[str, Any]) -> str:
    llm = settings.get("llm", {})
    weaving = settings.get("knowledge_weaving", {})
    if (llm.get("provider") or "").lower() == "deepseek" and llm.get("api_key"):
        return str(llm["api_key"]).strip()
    return str(weaving.get("deepseek_api_key") or "").strip()


def _role_provider_model(settings: dict[str, Any], role: str) -> tuple[str, str]:
    role_settings = settings.get("model_roles", {}).get(role, {})
    provider = (role_settings.get("provider") or "deepseek").lower()
    model = (role_settings.get("model") or "").strip()
    if model:
        return provider, model

    if role in {"serious_reasoning", "project_synthesis", "document_explanation"}:
        return provider, "deepseek-reasoner"
    return provider, "deepseek-chat"


def _role_status(settings: dict[str, Any], spec: RoleSpec) -> dict[str, Any]:
    if spec.id == "fallback_deterministic":
        return {
            "role": spec.id,
            "display_label": spec.display_label,
            "preferred_label": spec.preferred_label,
            "provider": "deterministic",
            "provider_label": "Local deterministic routing",
            "model": "",
            "configured": True,
            "requires_api_key": False,
            "status": "fallback",
            "user_message": "Deterministic routing is always available for safe actions.",
            "fallback_available": True,
            "use_cases": spec.use_cases,
        }

    provider, model = _role_provider_model(settings, spec.id)
    provider_spec = PROVIDERS.get(provider)
    requires_key = provider != "deterministic"
    if provider == "deepseek":
        api_key = _deepseek_key(settings)
    else:
        llm = settings.get("llm", {})
        api_key = str(llm.get("api_key") or "").strip() if (llm.get("provider") or "").lower() == provider else ""

    configured = bool(provider_spec and model and (api_key or not requires_key))
    if not provider_spec:
        status = "unavailable"
        message = f"{spec.display_label} provider '{provider}' is not supported."
    elif requires_key and not api_key:
        status = "missing_key"
        message = f"{spec.preferred_label} needs a DeepSeek API key in Settings."
    elif not model:
        status = "error"
        message = f"{spec.display_label} needs a model name."
    else:
        status = "configured"
        message = f"{spec.display_label} is ready through {spec.preferred_label}."

    return {
        "role": spec.id,
        "display_label": spec.display_label,
        "preferred_label": spec.preferred_label,
        "provider": provider,
        "provider_label": provider_spec.display_name if provider_spec else provider,
        "model": model,
        "configured": configured,
        "requires_api_key": requires_key,
        "status": status,
        "user_message": message,
        "fallback_available": spec.fallback_available,
        "use_cases": spec.use_cases,
    }


def model_roles_status() -> dict[str, Any]:
    settings = get_settings()
    roles = [_role_status(settings, spec) for spec in ROLE_SPECS]
    serious = next((role for role in roles if role["role"] == "serious_reasoning"), None)
    fast = next((role for role in roles if role["role"] == "fast_routing"), None)
    return {
        "status": "ok",
        "roles": roles,
        "summary": {
            "serious_reasoning_configured": bool(serious and serious["configured"]),
            "fast_routing_configured": bool(fast and fast["configured"]),
            "deterministic_fallback": True,
        },
    }
