from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_voice_research_actions_are_registered_and_routed():
    registry = read("apps/web/src/assistant/actionRegistry.ts")
    router = read("apps/web/src/assistant/askZaynRouter.ts")
    controller = read("apps/web/src/assistant/useZaynCommandController.ts")
    action_types = read("apps/web/src/assistant/actionTypes.ts")

    for action_id in [
        "project.create_synthesis_preview",
        "project.find_relevant_sources",
        "document.answer_question",
        "voice.research_clarify_context",
    ]:
        assert action_id in action_types
        assert action_id in registry
        assert action_id in router

    assert "project.create_synthesis_preview" in controller
    assert "previewProjectSynthesis" in controller
    assert "project.find_relevant_sources" in controller
    assert "document.answer_question" in controller


def test_research_intent_resolver_prioritizes_source_search():
    resolver = read("apps/web/src/assistant/researchContextResolver.ts")

    source_branch = resolver.index('intent = "find_relevant_sources"')
    trace_branch = resolver.index('intent = "trace_term"')
    assert source_branch < trace_branch

    assert "find useful sources" in resolver
    assert "find relevant sources" in resolver
    assert "sources about" in resolver


def test_voice_research_safety_copy_is_preview_first():
    registry = read("apps/web/src/assistant/actionRegistry.ts")
    router = read("apps/web/src/assistant/askZaynRouter.ts")
    controller = read("apps/web/src/assistant/useZaynCommandController.ts")

    assert 'safety: "preview_only"' in registry
    assert 'safetyClass: "obsidian_preview_apply"' in registry
    assert 'safetyClass: "obsidian_preview_apply"' in router
    assert "Nothing is written to Obsidian or Project Memory" in router
    assert "No file was written" in controller


def test_voice_research_events_are_available():
    voice_types = read("apps/web/src/voice/voicePresenceTypes.ts")
    voice_events = read("apps/web/src/voice/useVoiceActionEvents.ts")
    controller = read("apps/web/src/assistant/useZaynCommandController.ts")

    for event_type in [
        "voice.research.context_resolving",
        "voice.research.sources_loading",
        "voice.research.searching_local_sources",
        "voice.research.synthesizing",
        "voice.research.preview_ready",
        "voice.research.done",
    ]:
        assert event_type in voice_types
        assert event_type in controller

    assert "markResearchResolving" in voice_events
    assert "markResearchSources" in voice_events
    assert "markResearchPreviewReady" in voice_events


if __name__ == "__main__":
    test_voice_research_actions_are_registered_and_routed()
    test_research_intent_resolver_prioritizes_source_search()
    test_voice_research_safety_copy_is_preview_first()
    test_voice_research_events_are_available()
    print("test_voice_research_actions passed")
