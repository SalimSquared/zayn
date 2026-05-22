"""Parser status API routes.

  GET /parsers/status    returns the status of all parser backends
"""

import subprocess
from pathlib import Path

from fastapi import APIRouter, HTTPException

from engine.document_parser.parser_registry import parser_status

router = APIRouter(prefix="/parsers", tags=["parsers"])


@router.get("/status")
def get_parser_status() -> dict:
    """Return the availability status of all parser backends."""
    from engine.document_parser.docling_parser import (
        DEFAULT_WORKER_PYTHON,
        docling_version,
        save_worker_path,
        unavailable_reason,
        worker_python_path,
    )
    from engine.document_parser.providers import mistral_ocr_provider
    status = parser_status()
    docling_available = status.get("docling", False)
    if docling_available:
        save_worker_path(worker_python_path())
    mistral_status = mistral_ocr_provider.status()
    
    return {
        "pymupdf": {
            "available": status.get("pymupdf", False),
            "label": "Fast · PyMuPDF"
        },
        "docling": {
            "available": docling_available,
            "label": "Advanced · Docling",
            "configured": docling_available,
            "worker_path": worker_python_path(),
            "default_worker_path": str(DEFAULT_WORKER_PYTHON),
            "version": docling_version() if docling_available else None,
            "setup_available": True,
            "reason": unavailable_reason() if not docling_available else ""
        },
        "mistral_ocr": mistral_status,
        "auto": {
            "available": status.get("auto", False),
            "label": "Auto"
        }
    }


@router.post("/docling/setup")
def setup_docling() -> dict:
    """Create the standard Docling worker environment, then verify it."""
    from engine.document_parser import docling_parser

    repo_root = Path(__file__).parents[3]
    script = repo_root / "scripts" / "setup_docling_worker_env.sh"
    if not script.is_file():
        raise HTTPException(status_code=500, detail="Docling setup script is missing.")

    try:
        result = subprocess.run(
            ["bash", str(script), str(docling_parser.DEFAULT_WORKER_PYTHON.parent.parent)],
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            timeout=900,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(
            status_code=500,
            detail="Docling setup timed out. Run bash scripts/setup_docling_worker_env.sh manually.",
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=f"Docling setup failed to start: {type(exc).__name__}",
        ) from exc

    logs = ((result.stdout or "") + "\n" + (result.stderr or "")).strip()
    if result.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail={
                "message": "Docling setup failed.",
                "logs": logs[-4000:],
            },
        )

    docling_parser.save_worker_path(docling_parser.DEFAULT_WORKER_PYTHON)
    if not docling_parser.is_docling_available():
        raise HTTPException(
            status_code=500,
            detail={
                "message": "Docling setup completed, but Docling could not be imported.",
                "reason": docling_parser.unavailable_reason(),
                "logs": logs[-4000:],
            },
        )

    return get_parser_status()
