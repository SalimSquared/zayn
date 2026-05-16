"""Isolated Docling worker script.

Runs in a separate Python environment containing Docling.
Outputs the parsed JSON to the requested file, then exits.
"""
import argparse
import json
import re
import sys
from pathlib import Path

# We duplicate a few tiny text helpers here to avoid importing
# engine.document_parser.pymupdf_parser, which would crash if
# PyMuPDF isn't installed in this isolated Docling environment.

_SEGMENT_RE = re.compile(r"[^.!?؛؟]+[.!?؛؟]*")
_ARABIC_RE = re.compile(r"[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]")

def clean_whitespace(text: str) -> str:
    return " ".join(text.split())

def split_into_segments(text: str) -> list[str]:
    text = clean_whitespace(text)
    if not text:
        return []
    return [part.strip() for part in _SEGMENT_RE.findall(text) if part.strip()]

def detect_language(text: str) -> str:
    return "arabic" if _ARABIC_RE.search(text) else "unknown"

_LABEL_TO_BLOCK_TYPE = {
    "text": "text",
    "paragraph": "text",
    "list_item": "text",
    "code": "text",
    "section_header": "heading",
    "title": "heading",
    "page_header": "header",
    "page_footer": "footer",
    "footnote": "footnote",
    "caption": "figure_caption",
    "formula": "formula",
}
_SKIP_LABELS = {"picture", "image", "table"}

def _label_str(text_item: object) -> str:
    label = getattr(text_item, "label", None)
    if label is None:
        return ""
    value = getattr(label, "value", None)
    return str(value if value is not None else label).lower()

def _convert_bbox(bbox: object, page_height: float) -> dict:
    if bbox is None:
        return {"x0": 0.0, "y0": 0.0, "x1": 0.0, "y1": 0.0}
    try:
        origin = getattr(bbox, "coord_origin", None)
        if origin is not None and str(origin).upper().endswith("BOTTOMLEFT") \
                and page_height > 0 and hasattr(bbox, "to_top_left_origin"):
            bbox = bbox.to_top_left_origin(page_height)
        return {
            "x0": round(float(bbox.l), 2),
            "y0": round(float(bbox.t), 2),
            "x1": round(float(bbox.r), 2),
            "y1": round(float(bbox.b), 2),
        }
    except Exception:
        return {"x0": 0.0, "y0": 0.0, "x1": 0.0, "y1": 0.0}

def parse_with_docling(pdf_path: Path) -> dict:
    from docling.document_converter import DocumentConverter
    result = DocumentConverter().convert(str(pdf_path))
    doc = result.document

    page_sizes: dict[int, tuple[float, float]] = {}
    for page_no, page_item in (getattr(doc, "pages", None) or {}).items():
        size = getattr(page_item, "size", None)
        width = float(getattr(size, "width", 0.0) or 0.0)
        height = float(getattr(size, "height", 0.0) or 0.0)
        page_sizes[int(page_no)] = (width, height)

    blocks_by_page: dict[int, list[dict]] = {}
    for text_item in (getattr(doc, "texts", None) or []):
        if _label_str(text_item) in _SKIP_LABELS:
            continue
        text = clean_whitespace(getattr(text_item, "text", "") or "")
        if not text:
            continue
        block_type = _LABEL_TO_BLOCK_TYPE.get(_label_str(text_item), "text")
        for prov in (getattr(text_item, "prov", None) or []):
            page_no = int(getattr(prov, "page_no", 0) or 0)
            if page_no <= 0:
                continue
            page_blocks = blocks_by_page.setdefault(page_no, [])
            index = len(page_blocks) + 1
            block_id = f"p{page_no}_b{index}"
            page_height = page_sizes.get(page_no, (0.0, 0.0))[1]
            page_blocks.append({
                "id": block_id,
                "page_number": page_no,
                "block_index": index,
                "block_type": block_type,
                "text": text,
                "bbox": _convert_bbox(getattr(prov, "bbox", None), page_height),
                "reading_order": index,
            })

    pages = []
    segments = []
    for page_no in sorted(set(page_sizes) | set(blocks_by_page)):
        width, height = page_sizes.get(page_no, (0.0, 0.0))
        page_blocks = blocks_by_page.get(page_no, [])
        for block in page_blocks:
            for seg_index, seg_text in enumerate(split_into_segments(block["text"]), start=1):
                segments.append({
                    "id": f"{block['id']}_s{seg_index}",
                    "page_number": page_no,
                    "block_id": block["id"],
                    "segment_index": seg_index,
                    "original_text": seg_text,
                    "display_text": seg_text,
                    "clean_tts_text": seg_text,
                    "language": detect_language(seg_text),
                    "is_skipped": False,
                    "skip_reason": None,
                })
        pages.append({
            "page_number": page_no,
            "width": round(width, 2),
            "height": round(height, 2),
            "blocks": page_blocks,
        })

    title = (str(getattr(doc, "name", "") or "")).strip() or pdf_path.stem
    document = {
        "source_path": str(pdf_path),
        "title": title,
        "parser": "docling",
        "page_count": len(pages),
    }
    return {"document": document, "pages": pages, "segments": segments}

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    try:
        parsed = parse_with_docling(Path(args.input))
    except Exception as exc:
        print(f"Docling worker failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)
    print(json.dumps({"status": "ok", "page_count": parsed["document"]["page_count"]}))
    return 0

if __name__ == "__main__":
    sys.exit(main())