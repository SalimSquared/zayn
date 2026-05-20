"""Shared helpers for Apple Calendar and Reminders integration."""

from __future__ import annotations

import json
import platform
import subprocess
from datetime import datetime
from typing import Any


class AppleIntegrationError(RuntimeError):
    """Raised when a local Apple integration command fails cleanly."""


def is_macos() -> bool:
    return platform.system().lower() == "darwin"


def run_osascript(script: str, timeout: int = 20) -> str:
    if not is_macos():
        raise AppleIntegrationError("Apple integrations are only available on macOS.")
    try:
        completed = subprocess.run(
            ["/usr/bin/osascript", "-e", script],
            check=False,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise AppleIntegrationError(str(exc)) from exc
    if completed.returncode != 0:
        message = (completed.stderr or completed.stdout or "AppleScript command failed.").strip()
        raise AppleIntegrationError(message)
    return completed.stdout.strip()


def applescript_string(value: str | None) -> str:
    text = value or ""
    text = text.replace("\\", "\\\\").replace('"', '\\"').replace("\r", " ").replace("\n", "\\n")
    return f'"{text}"'


def parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def applescript_date(value: str) -> str:
    parsed = parse_iso_datetime(value)
    if not parsed:
        raise AppleIntegrationError(f"Invalid date/time: {value}")
    # AppleScript accepts this consistently enough for local macOS automation.
    return f'date {applescript_string(parsed.strftime("%B %d, %Y %I:%M:%S %p"))}'


def parse_json_output(raw: str, fallback: Any) -> Any:
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        raise AppleIntegrationError(f"AppleScript returned unreadable data: {raw[:200]}") from exc
