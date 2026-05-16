"""Docling parser adapter for Zayn (Isolated Worker Architecture).

Docling cannot run in the same Python environment as Chatterbox-TTS due to
conflicting dependency requirements (e.g. torch versions). Therefore, Zayn
runs Docling in an isolated worker process.

If ZAYN_DOCLING_PYTHON is not set, this adapter degrades gracefully and
reports that Docling is unavailable.
"""

from __future__ import annotations

import json
import logging
import os
import subprocess
import tempfile
from pathlib import Path

from .base import ParserError, ParserUnavailableError

logger = logging.getLogger("zayn.documents")

_WORKER_SCRIPT = Path(__file__).parents[1] / "document_worker" / "docling_worker.py"


def is_docling_available() -> bool:
    """True if ZAYN_DOCLING_PYTHON is configured."""
    return bool(os.environ.get("ZAYN_DOCLING_PYTHON"))


def unavailable_reason() -> str:
    """Reason Docling is not available."""
    if not is_docling_available():
        return (
            "Docling worker is not configured. Set ZAYN_DOCLING_PYTHON to the "
            "Python executable in an isolated Docling environment."
        )
    return ""


def parse_pdf_to_document_json_docling(pdf_path: str | Path) -> dict:
    """Call the isolated Docling worker to parse the PDF."""
    pdf_path = Path(pdf_path).resolve()
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    worker_python = os.environ.get("ZAYN_DOCLING_PYTHON")
    if not worker_python:
        raise ParserUnavailableError(unavailable_reason())

    if not _WORKER_SCRIPT.exists():
        raise ParserError(f"Worker script missing at {_WORKER_SCRIPT}")

    timeout_seconds = int(os.environ.get("ZAYN_DOCLING_TIMEOUT_SECONDS", "120"))

    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tmp_out:
        out_path = Path(tmp_out.name)

    cmd = [
        worker_python,
        str(_WORKER_SCRIPT),
        "--input",
        str(pdf_path),
        "--output",
        str(out_path),
    ]

    try:
        logger.info("Running Docling worker: %s", " ".join(cmd))
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_seconds)

        if result.returncode != 0:
            stderr_msg = result.stderr.strip()
            raise ParserError(
                f"Docling worker failed (exit {result.returncode}): {stderr_msg}"
            )

        if not out_path.exists() or out_path.stat().st_size == 0:
            raise ParserError("Docling worker completed but produced no output file.")

        with open(out_path, "r", encoding="utf-8") as f:
            parsed = json.load(f)

        if "document" not in parsed or "pages" not in parsed or "segments" not in parsed:
            raise ParserError("Docling worker output is missing required Zayn fields.")

        return parsed
    except subprocess.TimeoutExpired as exc:
        raise ParserError(f"Docling worker timed out after {timeout_seconds} seconds.") from exc
    except ParserError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise ParserError(f"Failed to run Docling worker: {type(exc).__name__}: {exc}") from exc
    finally:
        if out_path.exists():
            try:
                out_path.unlink()
            except OSError:
                pass
