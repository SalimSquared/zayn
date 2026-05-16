"""Export utilities for Study Artifacts.

Generates Markdown files with YAML frontmatter for Obsidian/logseq compatibility.
"""

from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

# Repo root -> engine/assistant/artifact_export.py -> parents[2]
REPO_ROOT = Path(__file__).parents[2]
EXPORT_DIR = REPO_ROOT / "data" / "exports" / "markdown"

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
        EXPORT_DIR.mkdir(parents=True, exist_ok=True)
        out_path = EXPORT_DIR / suggested_filename
        
        # Avoid simple overwrites if user edited it
        if out_path.exists():
            counter = 1
            while True:
                candidate = EXPORT_DIR / f"{safe_title} - {safe_artifact_type} - {date_str} ({counter}).md"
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
