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
try:
    import pymupdf
except ImportError:
    import fitz as pymupdf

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


def _make_page_range_pdf(pdf_path: Path, page_start: int, page_end: int) -> Path:
    src = pymupdf.open(pdf_path)
    out = pymupdf.open()
    try:
        out.insert_pdf(src, from_page=page_start - 1, to_page=page_end - 1)
        tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
        tmp_path = Path(tmp.name)
        tmp.close()
        out.save(tmp_path)
        return tmp_path
    finally:
        out.close()
        src.close()


def _offset_docling_pages(parsed: dict, offset: int, full_page_count: int, source_pdf: Path) -> dict:
    if offset <= 0:
        return parsed
    for page in parsed.get("pages", []):
        old_page = int(page.get("page_number", 0))
        new_page = old_page + offset
        page["page_number"] = new_page
        for block in page.get("blocks", []):
            block_index = block.get("block_index") or 1
            old_block_id = block.get("id")
            new_block_id = f"p{new_page}_b{block_index}"
            block["id"] = new_block_id
            block["page_number"] = new_page
            for segment in parsed.get("segments", []):
                if segment.get("block_id") == old_block_id:
                    segment["block_id"] = new_block_id
                    segment["page_number"] = new_page
                    segment["id"] = f"{new_block_id}_s{segment.get('segment_index') or 1}"
    parsed.setdefault("document", {})
    parsed["document"]["page_count"] = full_page_count
    parsed["document"]["source_path"] = str(source_pdf)
    return parsed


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

    timeout_seconds = int(os.environ.get("ZAYN_DOCLING_TIMEOUT_SECONDS", "120"))
    parse_path = pdf_path
    temp_pdf: Path | None = None
    offset = 0
    full_page_count = 0
    if page_start is not None or page_end is not None:
        src = pymupdf.open(pdf_path)
        try:
            full_page_count = int(src.page_count)
        finally:
            src.close()
        start = max(1, int(page_start or 1))
        end = min(full_page_count, int(page_end or full_page_count))
        temp_pdf = _make_page_range_pdf(pdf_path, start, end)
        parse_path = temp_pdf
        offset = start - 1

    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tmp_out:
        out_path = Path(tmp_out.name)

    cmd = [
        worker_python,
        str(_WORKER_SCRIPT),
        "--input",
        str(parse_path),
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

        if temp_pdf is not None:
            parsed = _offset_docling_pages(parsed, offset, full_page_count, pdf_path)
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
        if temp_pdf is not None and temp_pdf.exists():
            try:
                temp_pdf.unlink()
            except OSError:
                pass
