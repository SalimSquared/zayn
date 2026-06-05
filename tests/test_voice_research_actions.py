from pathlib import Path
import copy
import json
import os
import sys
import tempfile


ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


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


def test_backend_project_research_returns_source_grounded_results():
    with tempfile.TemporaryDirectory() as tmpdir:
        os.environ["ZAYN_DATA_DIR"] = tmpdir

        from fastapi.testclient import TestClient
        from engine.api.main import app
        from engine.db.repository import upsert_document
        from engine.db.schema import init_db
        from engine.projects import service
        from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

        vault = Path(tmpdir) / "Vault"
        settings = copy.deepcopy(DEFAULT_SETTINGS)
        settings["exports"]["write_to_obsidian"] = True
        settings["exports"]["obsidian_vault_path"] = str(vault)
        settings["llm"]["api_key"] = ""
        settings["llm"]["model"] = ""
        save_settings_file(settings)
        init_db()

        source_payloads = [
            (
                "doc_mihna_a",
                "Mihna Political Authority.txt",
                "The Mihna tied caliphal authority to doctrine. Political authority and religious authority overlapped in the Abbasid court.",
            ),
            (
                "doc_mihna_b",
                "Mihna Jurists Resistance.txt",
                "Jurists resisted the Mihna by framing scholarly authority as independent from coercive political authority.",
            ),
        ]
        for doc_id, filename, text in source_payloads:
            extracted = Path(tmpdir) / f"{doc_id}.json"
            extracted.write_text(
                json.dumps({
                    "segments": [{
                        "id": f"seg_{doc_id}",
                        "page_number": 1,
                        "original_text": text,
                        "display_text": text,
                        "is_skipped": False,
                    }]
                }),
                encoding="utf-8",
            )
            upsert_document({
                "document_id": doc_id,
                "original_filename": filename,
                "stored_pdf_path": str(Path(tmpdir) / filename),
                "extracted_json_path": str(extracted),
                "parser": "pymupdf",
                "page_count": 1,
                "block_count": 1,
                "segment_count": 1,
            })

        project = service.create_project("Abbasid Voice Research")
        project = service.link_document(project.project_id, "doc_mihna_a")
        project = service.link_document(project.project_id, "doc_mihna_b")
        assert project is not None

        client = TestClient(app)

        summary = client.post(f"/projects/{project.project_id}/tools/summarize-state", json={"question": "Mihna"})
        assert summary.status_code == 200
        summary_body = summary.json()
        assert summary_body["research"]["kind"] == "project_summary"
        assert summary_body["research"]["source_refs"]

        trace = client.post(f"/projects/{project.project_id}/tools/trace-term", json={"term": "Mihna"})
        assert trace.status_code == 200
        trace_body = trace.json()
        assert trace_body["research"]["kind"] == "trace_term"
        assert trace_body["research"]["total_hits"] >= 1
        assert "Mihna" in trace_body["markdown"]

        relevant = client.post(
            f"/projects/{project.project_id}/tools/relevant-sources",
            json={"question": "political authority"},
        )
        assert relevant.status_code == 200
        relevant_body = relevant.json()
        assert relevant_body["research"]["kind"] == "relevant_sources"
        assert relevant_body["research"]["sources"]
        assert "external" not in json.dumps(relevant_body).lower()

        compare = client.post(
            f"/projects/{project.project_id}/tools/compare-sources",
            json={"question": "political authority"},
        )
        assert compare.status_code == 200
        assert compare.json()["research"]["source_refs"]

        tensions = client.post(
            f"/projects/{project.project_id}/tools/find-tensions",
            json={"question": "Mihna political authority"},
        )
        assert tensions.status_code == 200
        tensions_body = tensions.json()
        assert tensions_body["research"]["kind"] == "tensions"
        assert tensions_body["research"]["tensions"]

        preview = client.post(
            f"/projects/{project.project_id}/tools/create-synthesis-preview",
            json={"user_goal": "Synthesize political authority in the Mihna"},
        )
        assert preview.status_code == 200
        preview_body = preview.json()
        assert preview_body["requires_apply"] is True
        assert preview_body["source_refs"]
        destination = vault / preview_body["destination_path"]
        assert not destination.exists()


if __name__ == "__main__":
    test_voice_research_actions_are_registered_and_routed()
    test_research_intent_resolver_prioritizes_source_search()
    test_voice_research_safety_copy_is_preview_first()
    test_voice_research_events_are_available()
    test_backend_project_research_returns_source_grounded_results()
    print("test_voice_research_actions passed")
