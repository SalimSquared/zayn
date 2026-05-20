import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.integrations.apple import calendar, reminders  # noqa: E402
from engine.integrations.apple.schemas import applescript_string  # noqa: E402


def test_applescript_string_escapes_quotes_and_newlines():
    value = applescript_string('Say "hi"\nnow')

    assert value == '"Say \\"hi\\"\\nnow"'


def test_non_macos_status_unavailable(monkeypatch):
    monkeypatch.setattr(calendar, "is_macos", lambda: False)
    monkeypatch.setattr(reminders, "is_macos", lambda: False)

    assert calendar.status()["available"] is False
    assert reminders.status()["available"] is False


def test_create_reminder_uses_osascript_bridge(monkeypatch):
    calls = []
    monkeypatch.setattr(reminders, "run_osascript", lambda script, timeout=20: calls.append(script) or "rem_1")

    result = reminders.create_reminder(title="Follow up", notes="Local note", due_date=None)

    assert result["id"] == "rem_1"
    assert "Follow up" in calls[0]


def test_create_calendar_event_uses_osascript_bridge(monkeypatch):
    calls = []
    monkeypatch.setattr(calendar, "run_osascript", lambda script, timeout=20: calls.append(script) or "evt_1")

    result = calendar.create_event(
        title="Study block",
        start_datetime="2026-05-22T10:00:00",
        end_datetime="2026-05-22T11:00:00",
    )

    assert result["id"] == "evt_1"
    assert "Study block" in calls[0]


def main() -> int:
    failures = 0

    class Monkey:
        def setattr(self, target, name=None, value=None):
            if isinstance(target, str):
                module_path, attr = target.rsplit(".", 1)
                module = __import__(module_path, fromlist=[attr])
                setattr(module, attr, name)
            else:
                setattr(target, name, value)

    for label, fn in [
        ("AppleScript strings escape safely", lambda: test_applescript_string_escapes_quotes_and_newlines()),
        ("non-macOS reports unavailable", lambda: test_non_macos_status_unavailable(Monkey())),
        ("reminder bridge uses osascript", lambda: test_create_reminder_uses_osascript_bridge(Monkey())),
        ("calendar bridge uses osascript", lambda: test_create_calendar_event_uses_osascript_bridge(Monkey())),
    ]:
        try:
            fn()
            print(f"  PASS  {label}")
        except AssertionError:
            failures += 1
            print(f"  FAIL  {label}")
    if failures:
        return 1
    print("VALIDATION PASSED — all 4 checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
