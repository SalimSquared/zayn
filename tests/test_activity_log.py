import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.storage import activity_store  # noqa: E402


def test_activity_records_and_scrubs_private_fields(tmp_path, monkeypatch):
    path = tmp_path / "activity.json"
    monkeypatch.setattr(activity_store, "ACTIVITY_PATH", path)

    event = activity_store.record_activity(
        event_type="task_created",
        title="Created task",
        description="Useful local task",
        source={"document_id": "doc_1"},
        metadata={"api_key": "secret", "personal_context": "private", "safe": "ok"},
        status="completed",
    )

    assert event["type"] == "task_created"
    assert event["metadata"]["api_key"] == "[redacted]"
    assert event["metadata"]["personal_context"] == "[redacted]"
    assert event["metadata"]["safe"] == "ok"
    assert activity_store.get_activity(event["id"])["title"] == "Created task"


def test_activity_filters_by_document(tmp_path, monkeypatch):
    monkeypatch.setattr(activity_store, "ACTIVITY_PATH", tmp_path / "activity.json")
    activity_store.record_activity(event_type="task_created", title="A", source={"document_id": "doc_a"})
    activity_store.record_activity(event_type="task_created", title="B", source={"document_id": "doc_b"})

    events = activity_store.list_activity(document_id="doc_a")

    assert len(events) == 1
    assert events[0]["title"] == "A"


def main() -> int:
    import tempfile

    failures = 0
    with tempfile.TemporaryDirectory() as tmp:
        class Monkey:
            def setattr(self, obj, name, value):
                setattr(obj, name, value)

        try:
            test_activity_records_and_scrubs_private_fields(Path(tmp), Monkey())
            print("  PASS  activity scrubs private fields")
        except AssertionError:
            failures += 1
            print("  FAIL  activity scrubs private fields")
    with tempfile.TemporaryDirectory() as tmp:
        class Monkey:
            def setattr(self, obj, name, value):
                setattr(obj, name, value)

        try:
            test_activity_filters_by_document(Path(tmp), Monkey())
            print("  PASS  activity filters by document")
        except AssertionError:
            failures += 1
            print("  FAIL  activity filters by document")
    if failures:
        return 1
    print("VALIDATION PASSED — all 2 checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
