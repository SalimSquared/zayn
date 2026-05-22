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
import shutil

from .base import ParserError, ParserUnavailableError
from engine.settings.local_settings import get_settings, load_settings_file, save_settings_file

logger = logging.getLogger("zayn.documents")

_WORKER_SCRIPT = Path(__file__).parents[1] / "document_worker" / "docling_worker.py"
DEFAULT_WORKER_PYTHON = Path.home() / ".venvs" / "zayn-docling" / "bin" / "python"


def _get_worker_python() -> str:
    """Return configured worker Python path, if any."""
    env_path = os.environ.get("ZAYN_DOCLING_PYTHON")
    if env_path:
        return env_path
    configured = get_settings().get("docling", {}).get("python_path", "")
    if configured:
        return configured
    return str(DEFAULT_WORKER_PYTHON)


def worker_python_path() -> str:
    return _get_worker_python()


def save_worker_path(path: str | Path = DEFAULT_WORKER_PYTHON) -> None:
    current = load_settings_file()
    current.setdefault("docling", {})
    current["docling"]["python_path"] = str(path)
    save_settings_file(current)


def docling_version() -> str | None:
    worker_python = _get_worker_python()
    if not worker_python:
        return None
    try:
        result = subprocess.run(
            [
                worker_python,
                "-c",
                "import importlib.metadata as m; print(m.version('docling'))",
            ],
            capture_output=True,
            text=True,
            timeout=10,
        )
    except Exception:
        return None
    if result.returncode == 0:
        return result.stdout.strip() or None
    return None

def is_docling_available() -> bool:
    """True if a configured worker Python exists and can import Docling."""
    worker_python = _get_worker_python()
    if not worker_python:
        return False
    path = Path(worker_python)
    if not path.is_file() or not os.access(path, os.X_OK):
        return False
    try:
        result = subprocess.run(
            [worker_python, "-c", "import docling"],
            capture_output=True,
            text=True,
            timeout=10,
        )
    except Exception:
        return False
    return result.returncode == 0


def unavailable_reason() -> str:
    """Reason Docling is not available."""
    worker_python = _get_worker_python()
    path = Path(worker_python)
    if not path.exists():
        return "Docling worker environment not found."
    if not path.is_file() or not os.access(path, os.X_OK):
        return f"Docling worker Python is not executable: {worker_python}"
    if shutil.which(worker_python) is None and not path.is_absolute():
        return f"Docling worker Python is not on PATH: {worker_python}"
    try:
        result = subprocess.run(
            [worker_python, "-c", "import docling"],
            capture_output=True,
            text=True,
            timeout=10,
        )
    except subprocess.TimeoutExpired:
        return f"Docling import timed out in worker Python: {worker_python}"
    except Exception as exc:  # noqa: BLE001
        return f"Could not run Docling worker Python ({type(exc).__name__}): {exc}"
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip()
        return (
            f"Docling is not installed in {worker_python}. Install it with: "
            f"{worker_python} -m pip install -r requirements-docling.txt"
            + (f" ({detail})" if detail else "")
        )
    return ""


def parse_pdf_to_document_json_docling(
    pdf_path: str | Path,
    page_start: int | None = None,
    page_end: int | None = None,
) -> dict:
    """Call the isolated Docling worker to parse the PDF."""
    pdf_path = Path(pdf_path).resolve()
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    worker_python = _get_worker_python()
    if not worker_python:
        raise ParserUnavailableError(unavailable_reason())

    if not _WORKER_SCRIPT.exists():
        raise ParserError(f"Worker script missing at {_WORKER_SCRIPT}")

    timeout_seconds = int(os.environ.get("ZAYN_DOCLING_TIMEOUT_SECONDS", "900"))
    chunk_pages = int(os.environ.get("ZAYN_DOCLING_CHUNK_PAGES", "5"))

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
    if page_start is not None:
        cmd.extend(["--page-start", str(int(page_start))])
    if page_end is not None:
        cmd.extend(["--page-end", str(int(page_end))])
    if page_start is not None and page_end is not None and int(page_end) > int(page_start):
        cmd.extend(["--chunk-pages", str(max(1, chunk_pages))])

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

        parsed.setdefault("document", {})
        parsed["document"]["source_path"] = str(pdf_path)
        parsed["document"]["parser"] = "docling"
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
