"""Validation for Obsidian workspace mirroring."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage import obsidian_workspace  # noqa: E402


def _settings(vault: Path, enabled: bool = True, **flags: bool) -> dict:
    return {
        "exports": {
            "write_to_obsidian": enabled,
            "obsidian_vault_path": str(vault),
            **flags,
        }
    }


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Zayn Vault"
        document = {
            "document_id": "doc_123",
            "original_filename": "A Hard: Document?.pdf",
            "parser": "pymupdf",
            "page_count": 12,
            "segment_count": 90,
            "created_at": "2026-05-17T12:00:00+00:00",
            "updated_at": "2026-05-17T12:00:00+00:00",
            "stored_pdf_path": "/safe/local/path.pdf",
        }
        conversation = {
            "id": "conv_123",
            "document_id": "doc_123",
            "title": "Benefit / Why?",
            "created_at": "2026-05-17T12:00:00+00:00",
            "updated_at": "2026-05-17T12:01:00+00:00",
            "metadata": {"learning_profile": "deep_learning"},
            "messages": [
                {
                    "role": "user",
                    "content": "What is the benefit?",
                    "created_at": "2026-05-17T12:00:00+00:00",
                    "context_segment_ids": [],
                },
                {
                    "role": "assistant",
                    "content": "It helps structure your reading.",
                    "created_at": "2026-05-17T12:01:00+00:00",
                    "context_segment_ids": ["p1_b1_s1"],
                },
            ],
        }

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            out_path = obsidian_workspace.mirror_conversation(document, conversation)
        check("conversation mirror is off by default", out_path is None)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True, mirror_conversations=True),
        ):
            out_path = obsidian_workspace.mirror_conversation(document, conversation)
        out = Path(out_path)
        check("conversation markdown is written", out.exists())
        check("document workspace folder is under 01 Sources",
              out.parent.parent.parent == vault / "01 Sources")
        check("conversation filename starts with stable id",
              out.name.startswith("conv_123 - "))
        content = out.read_text(encoding="utf-8")
        check("markdown includes frontmatter", "type: zayn-conversation" in content)
        check("markdown records learning profile",
              "learning_profile: deep_learning" in content)
        check("markdown includes assistant answer", "It helps structure your reading." in content)
        # Canonical source note lives at 01 Sources/{title}.md (sibling of companion folder)
        companion = out.parent.parent
        canonical_note = companion.parent / f"{companion.name}.md"
        check("source note was written", canonical_note.exists())
        check("metadata clutter is not written",
              not (out.parent.parent / "Metadata.md").exists())

        artifact = {
            "id": "art_123",
            "document_id": "doc_123",
            "conversation_id": "conv_123",
            "type": "driving_lecture",
            "title": "Lecture / One",
            "content_markdown": "A listenable explanation.",
            "source_message_ids": ["msg_123"],
            "metadata": {"learning_profile": "deep_learning"},
            "created_at": "2026-05-17T12:02:00+00:00",
            "updated_at": "2026-05-17T12:02:00+00:00",
        }
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            artifact_path = obsidian_workspace.mirror_artifact(document, artifact)
        artifact_out = Path(artifact_path)
        check("artifact markdown is written", artifact_out.exists())
        check("artifact path uses artifact folder",
              artifact_out.parent.name == "Lectures")
        check("artifact filename is human readable",
              artifact_out.name == "Lecture One.md")
        artifact_md = artifact_out.read_text(encoding="utf-8")
        check("artifact markdown records source message",
              "  - msg_123" in artifact_md)
        check("artifact markdown records learning profile",
              "learning_profile: deep_learning" in artifact_md)

        memory = {
            "document_id": "doc_123",
            "summary": "## Document Summary\n\nA compact memory.",
            "memory_items": [
                {"type": "insight", "text": "Key idea", "created_at": "now"}
            ],
            "updated_at": "2026-05-17T12:03:00+00:00",
        }
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            memory_path = obsidian_workspace.mirror_workspace_memory(document, memory)
        check("workspace memory mirror is off by default", memory_path is None)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True, mirror_workspace_memory=True),
        ):
            memory_path = obsidian_workspace.mirror_workspace_memory(document, memory)
        memory_out = Path(memory_path)
        check("workspace memory markdown is written", memory_out.exists())
        memory_md = memory_out.read_text(encoding="utf-8")
        check("workspace memory frontmatter is safe",
              "type: zayn-workspace-memory" in memory_md)
        check("workspace memory omits private profile content",
              "User learning-profile Markdown" not in memory_md)

        trace = {
            "document_id": "doc_123",
            "updated_at": "2026-05-17T12:04:00+00:00",
            "weak_points": [
                {
                    "id": "wp_123",
                    "title": "Mechanism vs regulation",
                    "description": "User confuses process with control.",
                    "status": "open",
                    "mastery": "weak",
                    "source_conversation_id": "conv_123",
                    "tags": ["contrast_pair"],
                }
            ],
            "drill_items": [
                {
                    "id": "drill_123",
                    "weak_point_id": "wp_123",
                    "question": "What is the difference between mechanism and regulation?",
                    "expected_answer": "Mechanism is how; regulation is control.",
                    "status": "queued",
                }
            ],
        }
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            miss_path = obsidian_workspace.mirror_learning_trace(document, trace)
        check("miss list mirror is off by default", miss_path is None)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True, mirror_learning_traces=True),
        ):
            miss_path = obsidian_workspace.mirror_learning_trace(document, trace)
        miss_out = Path(miss_path)
        check("miss list markdown is written", miss_out.exists())
        miss_md = miss_out.read_text(encoding="utf-8")
        check("miss list has frontmatter", "type: zayn-miss-list" in miss_md)
        check("miss list includes weak point", "Mechanism vs regulation" in miss_md)
        check("miss list includes drill question", "difference between mechanism" in miss_md)
        check("miss list omits private profile content",
              "User learning-profile Markdown" not in miss_md)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=False),
        ):
            skipped = obsidian_workspace.mirror_conversation(document, conversation)
        check("disabled Obsidian write returns None", skipped is None)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
