"""Export utilities for Study Artifacts.

Generates Markdown files with YAML frontmatter for Obsidian/logseq compatibility.
"""

from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

from engine.settings.local_settings import get_settings
from engine.paths import REPO_ROOT, DATA_DIR
from engine.storage.obsidian_workspace import safe_filename

def _resolve_export_path(safe_artifact_type: str, document_title: str | None = None) -> Path:
    """Determine the correct export directory based on settings."""
    settings = get_settings().get("exports", {})
    
    if settings.get("write_to_obsidian") and settings.get("obsidian_vault_path"):
        vault = Path(settings["obsidian_vault_path"]).expanduser()
        doc_folder = safe_filename(document_title or "Document", "Document")
        document_base = vault / "Documents" / doc_folder
    else:
        export_dir = settings.get("markdown_export_dir", "data/exports/markdown")
        if Path(export_dir).is_absolute():
            base = Path(export_dir)
        else:
            base = REPO_ROOT / export_dir
            
    # Obsidian folder mapping
    type_folders = {
        "Study Guide": "Study Guides",
        "Summary": "Summaries",
        "Review Questions": "Review Questions",
        "Flashcards": "Flashcards",
        "Key Terms": "Key Terms",
        "Checklist": "Checklists",
        "Notes": "Notes",
        "Highlights": "Highlights"
    }
    
    folder_name = type_folders.get(safe_artifact_type, safe_artifact_type)
    if settings.get("write_to_obsidian") and settings.get("obsidian_vault_path"):
        if safe_artifact_type in {"Notes", "Highlights"}:
            return document_base / folder_name
        return document_base / "Artifacts" / folder_name
    return base / folder_name

def _sanitize_filename(name: str) -> str:
    """Keep only safe characters for filenames."""
    # Replace unsafe characters with spaces or dashes
    safe_name = re.sub(r'[^\w\-\s]', ' ', name)
    # Collapse multiple spaces
    safe_name = re.sub(r'\s+', ' ', safe_name)
    return safe_name.strip()

def export_artifact_to_markdown(
    artifact: dict,
    document_title: str,
    original_pdf_name: str,
    write_to_file: bool = False
) -> dict:
    """Generate markdown with frontmatter, and optionally write to file.
    
    Returns:
        {"markdown": "...", "suggested_filename": "...", "exported_path": "..."}
    """
    date_str = datetime.fromisoformat(artifact["created_at"]).strftime("%Y-%m-%d")
    
    safe_title = _sanitize_filename(document_title)
    if not safe_title:
        safe_title = "Document"
        
    safe_artifact_type = artifact["artifact_type"].replace("_", " ").title()
    suggested_filename = f"{safe_title} - {safe_artifact_type} - {date_str}.md"
    
    frontmatter = f"""---
source: Zayn
type: {artifact['artifact_type']}
document_id: "{artifact['document_id']}"
document_title: "{document_title}"
source_pdf: "{original_pdf_name}"
created: "{artifact['created_at']}"
tags:
  - zayn
  - study
---
"""
    
    # Optional metadata block
    meta_lines = []
    if artifact.get("active_segment_id"):
        meta_lines.append(f"- **Focused segment:** `{artifact['active_segment_id']}`")
    if artifact.get("query"):
        meta_lines.append(f"- **Search query:** `{artifact['query']}`")
    if artifact.get("context_segment_ids"):
        meta_lines.append(f"- **Segments used:** {len(artifact['context_segment_ids'])}")
        
    meta_block = ""
    if meta_lines:
        meta_block = "\n## Source Context\n\n" + "\n".join(meta_lines) + "\n\n---\n\n"
        
    title_block = f"# {artifact.get('title', safe_artifact_type)}\n\n"
    
    full_markdown = frontmatter + "\n" + title_block + meta_block + artifact["content"]
    
    exported_path = None
    if write_to_file:
        export_dir = _resolve_export_path(safe_artifact_type, document_title)
        export_dir.mkdir(parents=True, exist_ok=True)
        out_path = export_dir / suggested_filename
        
        # Avoid simple overwrites if user edited it, unless allowed in settings
        settings = get_settings().get("exports", {})
        if out_path.exists() and not settings.get("overwrite_existing", False):
            counter = 1
            while True:
                candidate = export_dir / f"{safe_title} - {safe_artifact_type} - {date_str} ({counter}).md"
                if not candidate.exists():
                    out_path = candidate
                    suggested_filename = out_path.name
                    break
                counter += 1
                
        out_path.write_text(full_markdown, encoding="utf-8")
        exported_path = str(out_path.resolve())
        
    return {
        "markdown": full_markdown,
        "suggested_filename": suggested_filename,
        "exported_path": exported_path
    }

def export_notes_to_markdown(
    notes: list[dict],
    document_title: str,
    original_pdf_name: str,
    document_id: str,
    write_to_file: bool = False
) -> dict:
    safe_title = _sanitize_filename(document_title) or "Document"
    date_str = datetime.now().strftime("%Y-%m-%d")
    suggested_filename = f"{safe_title} - Notes - {date_str}.md"
    
    frontmatter = f"""---
source: Zayn
type: notes
document_id: "{document_id}"
document_title: "{document_title}"
source_pdf: "{original_pdf_name}"
created: "{datetime.now().isoformat()}"
tags:
  - zayn
  - notes
---

# {safe_title} Notes

"""
    lines = [frontmatter]
    for note in notes:
        seg_info = f"**Segment:** `{note.get('segment_id')}`\n" if note.get('segment_id') else ""
        lines.append(f"### {note.get('created_at', '')[:10]}\n{seg_info}{note.get('content', '')}\n\n---\n")
        
    full_markdown = "\n".join(lines)
    
    exported_path = None
    if write_to_file:
        export_dir = _resolve_export_path("Notes", document_title)
        export_dir.mkdir(parents=True, exist_ok=True)
        out_path = export_dir / suggested_filename
        
        settings = get_settings().get("exports", {})
        if out_path.exists() and not settings.get("overwrite_existing", False):
            counter = 1
            while True:
                candidate = export_dir / f"{safe_title} - Notes - {date_str} ({counter}).md"
                if not candidate.exists():
                    out_path = candidate
                    suggested_filename = out_path.name
                    break
                counter += 1
                
        out_path.write_text(full_markdown, encoding="utf-8")
        exported_path = str(out_path.resolve())
        
    return {
        "markdown": full_markdown,
        "suggested_filename": suggested_filename,
        "exported_path": exported_path
    }

def export_highlights_to_markdown(
    highlights: list[dict],
    segments_by_id: dict,
    document_title: str,
    original_pdf_name: str,
    document_id: str,
    write_to_file: bool = False
) -> dict:
    safe_title = _sanitize_filename(document_title) or "Document"
    date_str = datetime.now().strftime("%Y-%m-%d")
    suggested_filename = f"{safe_title} - Highlights - {date_str}.md"
    
    frontmatter = f"""---
source: Zayn
type: highlights
document_id: "{document_id}"
document_title: "{document_title}"
source_pdf: "{original_pdf_name}"
created: "{datetime.now().isoformat()}"
tags:
  - zayn
  - highlights
---

# {safe_title} Highlights

"""
    lines = [frontmatter]
    for hl in highlights:
        seg_id = hl.get("segment_id")
        text = segments_by_id.get(seg_id, {}).get("original_text", "[Text unavailable]")
        page = segments_by_id.get(seg_id, {}).get("page_number", "")
        
        lines.append(f"> {text}")
        lines.append(f"> — *Page {page}, {seg_id}*\n")
        if hl.get("note"):
            lines.append(f"**Note:** {hl['note']}\n")
        lines.append("---\n")
        
    full_markdown = "\n".join(lines)
    
    exported_path = None
    if write_to_file:
        export_dir = _resolve_export_path("Highlights", document_title)
        export_dir.mkdir(parents=True, exist_ok=True)
        out_path = export_dir / suggested_filename
        
        settings = get_settings().get("exports", {})
        if out_path.exists() and not settings.get("overwrite_existing", False):
            counter = 1
            while True:
                candidate = export_dir / f"{safe_title} - Highlights - {date_str} ({counter}).md"
                if not candidate.exists():
                    out_path = candidate
                    suggested_filename = out_path.name
                    break
                counter += 1
                
        out_path.write_text(full_markdown, encoding="utf-8")
        exported_path = str(out_path.resolve())
        
    return {
        "markdown": full_markdown,
        "suggested_filename": suggested_filename,
        "exported_path": exported_path
    }
