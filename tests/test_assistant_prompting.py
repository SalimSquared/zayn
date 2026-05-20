"""Validation for Zayn assistant learning-mode prompts.

Run from the repo root:

    python3.11 tests/test_assistant_prompting.py
"""

from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.assistant.prompting import (  # noqa: E402
    build_assistant_prompts,
    get_learning_profile_prompt,
    get_mode_prompt,
    sanitize_mode,
)


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    profile = get_learning_profile_prompt()
    check("profile includes big map teaching", "big map" in profile)
    check("profile includes active recall", "active recall" in profile)
    check("profile includes plain-language terms", "plain language" in profile)
    check("profile includes source care", "Do not fabricate citations" in profile)
    check("profile does not include secrets", "api_key" not in profile.lower())

    check("invalid mode falls back to ask", sanitize_mode("mystery") == "ask")
    check("legacy explain maps to teach", sanitize_mode("explain") == "teach")
    check("hyphenated source-check maps cleanly",
          sanitize_mode("source-check") == "source_check")

    check("drill mode asks for active recall",
          "active recall" in get_mode_prompt("drill").lower())
    check("source-check mode forbids fabricated references",
          "Do not fabricate" in get_mode_prompt("source_check"))

    mode, system_prompt, user_prompt = build_assistant_prompts(
        mode="teach",
        document_title="Cell Signaling",
        context_text="[p1_s1] Mechanism describes how a process happens.",
        question="I don't get mechanism versus regulation.",
        conversation_summary="## Thread focus\nMechanism confusion",
        weak_points=[
            {
                "title": "Mechanism vs regulation",
                "description": "User confuses process with control.",
                "mastery": "weak",
            }
        ],
        drill_items=[
            {"question": "Explain mechanism vs regulation in one sentence."}
        ],
        learning_profile_id="deep_learning",
        learning_profile_content="Prefer causal maps and active recall repair.",
        personal_context_content="Salim prefers direct prioritization and calm challenge.",
        tasks=[{"title": "Email professor", "status": "open", "priority": "normal", "due_date": "2026-05-20"}],
        obsidian_search_results=[
            {"title": "Placement Notes", "relative_path": "Zayn System/Placement.md", "snippet": "Research placement strategy."}
        ],
        briefing_context={"sections": [{"title": "Today's Focus", "items": [{"text": "One task due today."}]}]},
        route_intents=["planning", "obsidian_search"],
    )
    check("builder returns sanitized mode", mode == "teach")
    check("system prompt injects learning profile", "Zayn learning profile" in system_prompt)
    check("system prompt includes external profile content",
          "Prefer causal maps" in system_prompt)
    check("system prompt says to use profile silently",
          "Use the Markdown profile silently" in system_prompt)
    check("system prompt includes global personal context",
          "Global personal context about Salim" in system_prompt)
    check("system prompt says personal context is silent",
          "Do not quote or reveal the" in system_prompt)
    check("teach prompt asks for key terms", "Key terms" in system_prompt)
    check("user prompt includes document title", "Cell Signaling" in user_prompt)
    check("user prompt preserves messy question",
          "mechanism versus regulation" in user_prompt)
    check("user prompt includes thread memory", "Mechanism confusion" in user_prompt)
    check("thread memory is marked silent", "Use this memory silently" in user_prompt)
    check("user prompt includes open weak point",
          "Mechanism vs regulation" in user_prompt)
    check("user prompt includes queued drill",
          "Explain mechanism vs regulation" in user_prompt)
    check("weak point instruction avoids over-drilling solid concepts",
          "do not over-drill solid concepts" in user_prompt)
    check("user prompt includes local tasks when routed",
          "Email professor" in user_prompt)
    check("user prompt includes local note references",
          "Zayn System/Placement.md" in user_prompt)
    check("user prompt includes briefing context",
          "One task due today" in user_prompt)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
