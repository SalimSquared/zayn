"""Settings and Export API routes.

  GET /settings
  POST /settings
  POST /settings/test-llm
  POST /settings/test-docling
  POST /settings/test-export-path
  
  POST /documents/{document_id}/notes/export-markdown
  POST /documents/{document_id}/highlights/export-markdown
"""

from fastapi import APIRouter, HTTPException, Body
from pydantic import BaseModel

from engine.settings.local_settings import get_public_settings, save_settings_file, get_settings
from engine.db import repository
from engine.storage import document_store
from engine.assistant.artifact_export import export_notes_to_markdown, export_highlights_to_markdown

router = APIRouter(tags=["settings", "exports"])

# --- Settings ---

@router.get("/settings")
def get_settings_api() -> dict:
    """Return local settings, with API key masked."""
    return get_public_settings()

@router.post("/settings")
def update_settings(payload: dict = Body(...)) -> dict:
    """Update settings in local JSON file."""
    # Start with existing settings (excluding env vars)
    from engine.settings.local_settings import load_settings_file
    current = load_settings_file()
    
    # Very basic nested merge
    for section in ["llm", "docling", "mistral_ocr", "knowledge_weaving", "model_roles", "learning_profiles", "personal_context", "apple_integrations", "tts", "voice_input", "voice_presence", "exports"]:
        if section in payload:
            if section not in current:
                current[section] = {}
            for k, v in payload[section].items():
                # Allow partial updates, including one nested level for tts.
                if isinstance(v, dict):
                    current[section].setdefault(k, {})
                    if isinstance(current[section][k], dict):
                        current[section][k].update(v)
                    else:
                        current[section][k] = v
                else:
                    current[section][k] = v
                
    save_settings_file(current)
    return get_public_settings()

@router.post("/settings/test-llm")
async def test_llm_settings() -> dict:
    """Test the configured assistant provider with a tiny real request."""
    from engine.assistant.providers import test_connection
    return await test_connection()

@router.get("/settings/model-roles")
def get_model_roles_settings() -> dict:
    """Return user-safe model role status for Zayn's brain layer."""
    from engine.assistant.model_roles import model_roles_status
    return model_roles_status()

@router.post("/settings/test-docling")
def test_docling_settings() -> dict:
    """Test if Docling worker path exists."""
    from engine.document_parser.docling_parser import (
        _get_worker_python,
        is_docling_available,
        unavailable_reason,
    )
    if is_docling_available():
        path = _get_worker_python()
        return {"status": "ok", "available": True, "path": path}
    return {
        "status": "error",
        "available": False,
        "detail": unavailable_reason(),
    }

@router.post("/settings/test-mistral-ocr")
def test_mistral_ocr_settings() -> dict:
    """Test Mistral OCR credentials without processing paid OCR pages."""
    from engine.document_parser.providers.mistral_ocr_provider import test_connection
    return test_connection()

@router.post("/settings/test-knowledge-weaving")
async def test_knowledge_weaving_settings() -> dict:
    """Test DeepSeek settings for Knowledge Weaving."""
    from engine.knowledge_weaving.deepseek_client import test_connection
    return await test_connection()

@router.post("/settings/test-export-path")
def test_export_path() -> dict:
    """Test if the configured export path is accessible."""
    from pathlib import Path

    from engine.paths import REPO_ROOT
    from engine.settings.local_settings import get_settings

    try:
        exports = get_settings().get("exports", {})
        if exports.get("write_to_obsidian") and exports.get("obsidian_vault_path"):
            base_dir = Path(exports["obsidian_vault_path"]).expanduser()
        else:
            export_dir = exports.get("markdown_export_dir", "data/exports/markdown")
            base_dir = Path(export_dir)
            if not base_dir.is_absolute():
                base_dir = REPO_ROOT / base_dir
        base_dir.mkdir(parents=True, exist_ok=True)
        # Test write access
        test_file = base_dir / ".write_test"
        test_file.write_text("test")
        test_file.unlink()
        return {"status": "ok", "path": str(base_dir)}
    except Exception as e:
        return {"status": "error", "detail": f"Cannot write to path: {e}"}

# --- Note & Highlight Exports ---

class ExportRequest(BaseModel):
    write_to_file: bool = False

class ObsidianCleanupRequest(BaseModel):
    dry_run: bool = True

@router.post("/documents/{document_id}/notes/export-markdown")
def export_notes(document_id: str, payload: ExportRequest) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Document not found.")
        
    notes = repository.get_notes(document_id)
    if not notes:
        raise HTTPException(status_code=400, detail="No notes found to export.")
        
    result = export_notes_to_markdown(
        notes=notes,
        document_title=entry.get("original_filename", "Document"),
        original_pdf_name=entry.get("original_filename", "Document"),
        document_id=document_id,
        write_to_file=payload.write_to_file
    )
    return {
        "status": "ok",
        "document_id": document_id,
        **result
    }

@router.post("/documents/{document_id}/highlights/export-markdown")
def export_highlights(document_id: str, payload: ExportRequest) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Document not found.")
        
    highlights = repository.get_highlights(document_id)
    if not highlights:
        raise HTTPException(status_code=400, detail="No highlights found to export.")
        
    # We need segments to get the text
    json_path = document_store.resolve_repo_path(entry["extracted_json_path"])
    try:
        parsed = document_store.load_extracted_json(json_path)
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to load document segments.")
        
    segments_by_id = {s["id"]: s for s in parsed.get("segments", [])}
        
    result = export_highlights_to_markdown(
        highlights=highlights,
        segments_by_id=segments_by_id,
        document_title=entry.get("original_filename", "Document"),
        original_pdf_name=entry.get("original_filename", "Document"),
        document_id=document_id,
        write_to_file=payload.write_to_file
    )
    return {
        "status": "ok",
        "document_id": document_id,
        **result
    }

@router.post("/settings/obsidian/cleanup-generated")
def cleanup_generated_obsidian(payload: ObsidianCleanupRequest) -> dict:
    """Archive old generated Obsidian clutter outside the vault."""
    from engine.storage.obsidian_workspace import (
        cleanup_generated_clutter,
        normalize_existing_artifact_filenames,
    )
    cleanup = cleanup_generated_clutter(dry_run=payload.dry_run)
    renamed = normalize_existing_artifact_filenames(dry_run=payload.dry_run)
    cleanup["renamed"] = renamed.get("renamed", [])
    return cleanup
