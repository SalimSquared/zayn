import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.actions.executor import execute_action  # noqa: E402
from engine.storage import task_store  # noqa: E402


def test_create_apple_reminder_action_requires_action_executor_confirmation(monkeypatch, tmp_path):
    monkeypatch.setattr(task_store, "TASKS_PATH", tmp_path / "tasks.json")
    task = task_store.create_task(title="Email professor")
    created = []
    monkeypatch.setattr(
        "engine.actions.executor.apple_reminders.create_reminder",
        lambda **payload: created.append(payload) or {"id": "rem_1", **payload},
    )

    result = execute_action({
        "id": "act_1",
        "type": "create_apple_reminder",
        "title": "Email professor",
        "payload": {
            "title": "Email professor",
            "notes": "Follow up tomorrow",
            "linked_zayn_task_id": task["id"],
        },
        "source": {},
    })

    assert result["apple_reminder"]["id"] == "rem_1"
    assert created[0]["title"] == "Email professor"
    assert task_store.get_task(task["id"])["metadata"]["apple_reminder_created"] is True


def test_create_calendar_event_action_uses_calendar_bridge(monkeypatch):
    created = []
    monkeypatch.setattr(
        "engine.actions.executor.apple_calendar.create_event",
        lambda **payload: created.append(payload) or {"id": "evt_1", **payload},
    )

    result = execute_action({
        "id": "act_2",
        "type": "create_calendar_event",
        "title": "Study block",
        "payload": {
            "title": "Study block",
            "start_datetime": "2026-05-22T10:00:00",
            "end_datetime": "2026-05-22T11:00:00",
        },
        "source": {},
    })

    assert result["calendar_event"]["id"] == "evt_1"
    assert created[0]["start_datetime"] == "2026-05-22T10:00:00"


def main() -> int:
    import tempfile

    failures = 0

    class Monkey:
        def setattr(self, target, name=None, value=None):
            if isinstance(target, str):
                parts = target.split(".")
                module = __import__(".".join(parts[:3]), fromlist=[parts[3]])
                obj = module
                for attr in parts[3:-1]:
                    obj = getattr(obj, attr)
                setattr(obj, parts[-1], name)
            else:
                setattr(target, name, value)

    with tempfile.TemporaryDirectory() as tmp:
        try:
            test_create_apple_reminder_action_requires_action_executor_confirmation(Monkey(), Path(tmp))
            print("  PASS  create Apple Reminder action executes through bridge")
        except AssertionError:
            failures += 1
            print("  FAIL  create Apple Reminder action executes through bridge")
    try:
        test_create_calendar_event_action_uses_calendar_bridge(Monkey())
        print("  PASS  create Calendar event action executes through bridge")
    except AssertionError:
        failures += 1
        print("  FAIL  create Calendar event action executes through bridge")
    if failures:
        return 1
    print("VALIDATION PASSED — all 2 checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
