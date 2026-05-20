import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.storage import activity_store

    client = TestClient(app)
    activity_store.record_activity(event_type="obsidian_search", title="Search notes", source={"document_id": "doc_1"})

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    resp = client.get("/activity")
    check("activity list returns 200", resp.status_code == 200)
    check("activity event returned", resp.json()["events"][0]["title"] == "Search notes")

    event_id = resp.json()["events"][0]["id"]
    resp = client.get(f"/activity/{event_id}")
    check("activity detail returns 200", resp.status_code == 200)
    check("activity detail is safe", "api_key" not in str(resp.json()))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
