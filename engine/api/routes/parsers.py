"""Parser status API routes.

  GET /parsers/status    returns the status of all parser backends
"""

from fastapi import APIRouter

from engine.document_parser.parser_registry import parser_status

router = APIRouter(prefix="/parsers", tags=["parsers"])


@router.get("/status")
def get_parser_status() -> dict:
    """Return the availability status of all parser backends."""
    from engine.document_parser.docling_parser import unavailable_reason
    status = parser_status()
    
    return {
        "pymupdf": {
            "available": status.get("pymupdf", False),
            "label": "Fast · PyMuPDF"
        },
        "docling": {
            "available": status.get("docling", False),
            "label": "Advanced · Docling",
            "reason": unavailable_reason() if not status.get("docling", False) else ""
        },
        "auto": {
            "available": status.get("auto", False),
            "label": "Auto"
        }
    }
