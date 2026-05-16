"""Phase 1 PDF extraction audit tool for Zayn.

Parses a PDF with the existing PyMuPDF parser, analyses extraction quality,
optionally simulates a Reading Area crop / default filters, and writes a
human-readable Markdown report plus a machine-readable JSON report.

This is a diagnostic tool — it changes nothing in the pipeline. Use it to see
whether a document is well served by PyMuPDF + Reading Area, or whether it will
later need Docling (layout parsing) or OCR.

Run from the repo root:

    python3.11 -m engine.document_parser.audit path/to/file.pdf [flags]

Flags: --top --bottom --left --right (margin %), --apply-default-filters,
--sample-segments N, --output-dir DIR.
"""

from __future__ import annotations

import argparse
import html
import json
import statistics
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from engine.filters import DEFAULT_FILTER_SETTINGS, apply_filters
from engine.filters.reading_area import looks_like_page_number, normalize_edge_text

from .base import PARSER_DOCLING, PARSER_PYMUPDF, VALID_PARSERS, ParserError
from .parser_registry import parse_pdf

# engine/document_parser/audit.py -> parents[2] = repo root
REPO_ROOT = Path(__file__).parents[2]
DEFAULT_AUDIT_DIR = REPO_ROOT / "data" / "documents" / "audits"

_EDGE_BAND = 0.12  # fraction of page height treated as a top/bottom edge band

# Thresholds (deliberately conservative — this tool only suggests).
_SCANNED_CHARS_PER_PAGE = 90      # below this avg -> likely scanned/image-only
_NEAR_EMPTY_PAGE_CHARS = 60       # a page with fewer chars is "near-empty"
_WEIRD_RATIO_FLAG = 0.06          # weird-char ratio above this -> bad extraction
_EDGE_BLOCK_RATIO_FLAG = 0.35     # edge-block share above this -> margins help


# ---------------------------------------------------------------------------
# Small text helpers
# ---------------------------------------------------------------------------
def _count_scripts(text: str) -> tuple[int, int]:
    """Return (arabic_char_count, latin_char_count) for ``text``."""
    arabic = latin = 0
    for ch in text:
        if (
            "؀" <= ch <= "ۿ"
            or "ݐ" <= ch <= "ݿ"
            or "ﭐ" <= ch <= "﷿"
            or "ﹰ" <= ch <= "﻿"
        ):
            arabic += 1
        elif ch.isascii() and ch.isalpha():
            latin += 1
    return arabic, latin


def classify_language(text: str) -> str:
    """Classify a segment as 'arabic', 'english', or 'unknown'."""
    arabic, latin = _count_scripts(text)
    if arabic > 0 and arabic >= latin:
        return "arabic"
    if latin > 0:
        return "english"
    return "unknown"


def _is_weird_char(ch: str) -> bool:
    """True for replacement chars and control / unassigned code points."""
    if ch == "�":
        return True
    if ch in "\t\n\r ":
        return False
    return unicodedata.category(ch) in ("Cc", "Co", "Cs", "Cn")


def _block_center_y(block: dict) -> float:
    bbox = block.get("bbox") or {}
    return (bbox.get("y0", 0.0) + bbox.get("y1", 0.0)) / 2.0


def _is_edge_block(block: dict, page_height: float) -> bool:
    if page_height <= 0:
        return False
    center = _block_center_y(block)
    return center <= page_height * _EDGE_BAND or center >= page_height * (
        1.0 - _EDGE_BAND
    )


# ---------------------------------------------------------------------------
# Analysis
# ---------------------------------------------------------------------------
def analyze_document(parsed: dict) -> dict:
    """Compute the full audit analysis (stats, flags, candidates) for a parse."""
    pages = parsed.get("pages", [])
    segments = parsed.get("segments", [])
    page_count = parsed.get("document", {}).get("page_count", len(pages))

    # --- per-page stats ---
    segments_by_page: Counter = Counter(s.get("page_number") for s in segments)
    page_rows: list[dict] = []
    total_chars = 0
    total_weird = 0
    multi_column_pages = 0
    for page in pages:
        blocks = page.get("blocks", [])
        height = float(page.get("height", 0))
        width = float(page.get("width", 0))
        text = "".join(b.get("text", "") for b in blocks)
        weird = sum(1 for ch in text if _is_weird_char(ch))
        total_chars += len(text)
        total_weird += weird
        edge_blocks = sum(1 for b in blocks if _is_edge_block(b, height))

        # crude 2-column hint: real text blocks both left-anchored and clearly
        # right-of-centre on the same page
        left_anchored = right_anchored = 0
        if width > 0:
            for block in blocks:
                bbox = block.get("bbox") or {}
                x0 = bbox.get("x0", 0.0)
                x1 = bbox.get("x1", 0.0)
                if x0 < 0.40 * width:
                    left_anchored += 1
                elif x0 > 0.52 * width and (x1 - x0) > 0.15 * width:
                    right_anchored += 1
        if left_anchored >= 2 and right_anchored >= 2:
            multi_column_pages += 1

        page_rows.append({
            "page_number": page.get("page_number"),
            "block_count": len(blocks),
            "segment_count": segments_by_page.get(page.get("page_number"), 0),
            "text_chars": len(text),
            "edge_block_count": edge_blocks,
        })

    block_count = sum(row["block_count"] for row in page_rows)
    edge_block_count = sum(row["edge_block_count"] for row in page_rows)

    # --- language mix ---
    language_counts = {"arabic": 0, "english": 0, "unknown": 0}
    for segment in segments:
        language_counts[classify_language(segment.get("original_text", ""))] += 1

    # --- per-page extraction outliers ---
    char_counts = [row["text_chars"] for row in page_rows]
    median_chars = statistics.median(char_counts) if char_counts else 0
    empty_pages = [
        row["page_number"] for row in page_rows
        if row["text_chars"] < _NEAR_EMPTY_PAGE_CHARS
    ]
    low_text_pages = [
        row["page_number"] for row in page_rows
        if median_chars > 0 and row["text_chars"] < 0.4 * median_chars
    ]
    high_text_pages = [
        row["page_number"] for row in page_rows
        if median_chars > 0 and row["text_chars"] > 2.5 * median_chars
    ]

    # --- repeated edge text (header/footer candidates) ---
    edge_pages_by_norm: dict[str, set] = {}
    edge_sample_text: dict[str, str] = {}
    for page in pages:
        height = float(page.get("height", 0))
        for block in page.get("blocks", []):
            if not _is_edge_block(block, height):
                continue
            norm = normalize_edge_text(block.get("text", ""))
            if not norm:
                continue
            edge_pages_by_norm.setdefault(norm, set()).add(
                page.get("page_number"))
            edge_sample_text.setdefault(norm, block.get("text", "").strip())
    repeated_headers_footers = sorted(
        (
            {"text": edge_sample_text[norm], "page_count": len(page_set)}
            for norm, page_set in edge_pages_by_norm.items()
            if len(page_set) >= 2
        ),
        key=lambda item: item["page_count"],
        reverse=True,
    )

    # --- page-number candidates ---
    page_number_candidates: list[dict] = []
    for page in pages:
        height = float(page.get("height", 0))
        for block in page.get("blocks", []):
            text = block.get("text", "")
            if _is_edge_block(block, height) and looks_like_page_number(text):
                page_number_candidates.append({
                    "text": text.strip(),
                    "page_number": page.get("page_number"),
                })

    # --- repeated short segments ---
    short_counter: Counter = Counter()
    for segment in segments:
        text = (segment.get("original_text", "") or "").strip()
        if 0 < len(text) <= 40:
            short_counter[text] += 1
    repeated_short_segments = [
        {"text": text, "count": count}
        for text, count in short_counter.most_common()
        if count >= 2
    ]

    weird_ratio = (total_weird / total_chars) if total_chars else 0.0
    avg_chars_per_page = (total_chars / page_count) if page_count else 0.0
    avg_segments_per_page = (
        len(segments) / page_count if page_count else 0.0
    )
    edge_block_ratio = (
        edge_block_count / block_count if block_count else 0.0
    )

    possible_scanned = (
        page_count > 0 and avg_chars_per_page < _SCANNED_CHARS_PER_PAGE
    )
    possible_multi_column = (
        page_count > 0 and multi_column_pages >= max(1, page_count // 2)
    )
    possible_bad_extraction = weird_ratio > _WEIRD_RATIO_FLAG
    many_edge_blocks = edge_block_ratio > _EDGE_BLOCK_RATIO_FLAG

    # --- warnings ---
    warnings: list[str] = []
    if possible_scanned:
        warnings.append(
            f"Very little text extracted ({avg_chars_per_page:.0f} chars/page)"
            " — the PDF may be scanned or image-only.")
    if possible_bad_extraction:
        warnings.append(
            f"High share of replacement/control characters "
            f"({weird_ratio * 100:.1f}%) — extraction may be corrupted.")
    if possible_multi_column:
        warnings.append(
            f"{multi_column_pages} of {page_count} pages look multi-column "
            "— reading order may be wrong.")
    if many_edge_blocks:
        warnings.append(
            f"{edge_block_ratio * 100:.0f}% of blocks sit near a page edge "
            "— headers/footers/page numbers are likely present.")
    if empty_pages:
        warnings.append(
            f"Near-empty page(s): {empty_pages}.")
    if low_text_pages:
        warnings.append(
            f"Unusually low text on page(s): {low_text_pages}.")
    if high_text_pages:
        warnings.append(
            f"Unusually high text on page(s): {high_text_pages}.")

    return {
        "stats": {
            "page_count": page_count,
            "block_count": block_count,
            "segment_count": len(segments),
            "avg_segments_per_page": round(avg_segments_per_page, 2),
            "total_text_chars": total_chars,
            "avg_chars_per_page": round(avg_chars_per_page, 1),
            "median_chars_per_page": median_chars,
            "weird_char_ratio": round(weird_ratio, 4),
            "edge_block_count": edge_block_count,
            "edge_block_ratio": round(edge_block_ratio, 3),
            "language_counts": language_counts,
        },
        "pages": page_rows,
        "extraction_flags": {
            "empty_pages": empty_pages,
            "low_text_pages": low_text_pages,
            "high_text_pages": high_text_pages,
            "possible_scanned": possible_scanned,
            "possible_bad_extraction": possible_bad_extraction,
            "possible_multi_column": possible_multi_column,
            "multi_column_pages": multi_column_pages,
            "many_edge_blocks": many_edge_blocks,
        },
        "warnings": warnings,
        "repeated_headers_footers": repeated_headers_footers,
        "page_number_candidates": page_number_candidates,
        "repeated_short_segments": repeated_short_segments,
    }


def _simulate_filters(parsed: dict, args: argparse.Namespace) -> dict | None:
    """Simulate a Reading Area crop / default filters, returning before/after
    counts — or None if no simulation was requested."""
    margins = {
        "top": float(args.top),
        "bottom": float(args.bottom),
        "left": float(args.left),
        "right": float(args.right),
    }
    any_margin = any(value > 0 for value in margins.values())
    if not any_margin and not args.apply_default_filters:
        return None

    if args.apply_default_filters:
        text_filters = dict(DEFAULT_FILTER_SETTINGS["text_filters"])
        layout_filters = dict(DEFAULT_FILTER_SETTINGS["layout_filters"])
    else:
        text_filters = {key: False for key in
                        DEFAULT_FILTER_SETTINGS["text_filters"]}
        layout_filters = {key: False for key in
                          DEFAULT_FILTER_SETTINGS["layout_filters"]}

    settings = {
        "reading_area": {
            "enabled": any_margin,
            "top_percent": margins["top"],
            "bottom_percent": margins["bottom"],
            "left_percent": margins["left"],
            "right_percent": margins["right"],
            "overlap_threshold": 0.5,
        },
        "text_filters": text_filters,
        "layout_filters": layout_filters,
    }
    result = apply_filters(parsed, settings)
    return {
        "requested": True,
        "settings": result["settings"],
        "applied_default_filters": bool(args.apply_default_filters),
        "segment_count_before": result["stats"]["segment_count_before"],
        "segment_count_after": result["stats"]["segment_count_after"],
        "skipped_segment_count": result["stats"]["skipped_segment_count"],
        "skip_reasons": result["stats"]["skip_reasons"],
    }


def recommend_from_analysis(analysis: dict, simulation: dict | None = None) -> dict:
    """Return a conservative recommendation based on the analysis."""
    flags = analysis["extraction_flags"]
    if flags["possible_scanned"] or flags["possible_bad_extraction"]:
        verdict = "Needs OCR/VLM fallback"
        reason = (
            "Text extraction is sparse or corrupted; PyMuPDF cannot recover "
            "this document. OCR (a later phase) will be required.")
    elif flags["possible_multi_column"]:
        verdict = "Needs Docling/layout parser"
        reason = (
            "The page layout looks multi-column; PyMuPDF's reading order may "
            "be wrong. A layout-aware parser (Docling) is recommended.")
    elif (
        analysis["repeated_headers_footers"]
        or analysis["page_number_candidates"]
        or flags["many_edge_blocks"]
    ):
        verdict = "Try Reading Area margins"
        reason = (
            "Extraction looks usable, but repeated headers/footers, page "
            "numbers, or edge clutter were detected. Enable a Reading Area "
            "crop and the layout filters to clean the reading stream.")
    else:
        verdict = "PyMuPDF likely sufficient"
        reason = (
            "Extraction looks clean with no obvious layout problems. The "
            "PyMuPDF fast path should serve this document well.")
    return {"verdict": verdict, "reason": reason, "simulation_run": simulation
            is not None}


# ---------------------------------------------------------------------------
# Reporting
# ---------------------------------------------------------------------------
def build_report(parsed: dict, args: argparse.Namespace) -> dict:
    """Assemble the full audit report dict for a parsed document."""
    analysis = analyze_document(parsed)
    simulation = _simulate_filters(parsed, args)
    recommendation = recommend_from_analysis(analysis, simulation)

    segments = parsed.get("segments", [])
    sample_n = max(0, int(args.sample_segments))
    sample_segments = [
        {
            "id": s.get("id"),
            "page_number": s.get("page_number"),
            "language": classify_language(s.get("original_text", "")),
            "text": s.get("display_text", s.get("original_text", "")),
        }
        for s in segments[:sample_n]
    ]
    arabic_segments = [
        {"id": s.get("id"), "text": s.get("original_text", "")}
        for s in segments
        if classify_language(s.get("original_text", "")) == "arabic"
    ][:sample_n]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "document": parsed.get("document", {}),
        "stats": analysis["stats"],
        "pages": analysis["pages"],
        "warnings": analysis["warnings"],
        "extraction_flags": analysis["extraction_flags"],
        "repeated_headers_footers": analysis["repeated_headers_footers"],
        "page_number_candidates": analysis["page_number_candidates"],
        "repeated_short_segments": analysis["repeated_short_segments"],
        "margin_simulation": simulation,
        "sample_segments": sample_segments,
        "arabic_segments": arabic_segments,
        "recommendation": recommendation,
    }


def _preview(text: str, limit: int = 100) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def render_markdown(report: dict) -> str:
    """Render a human-readable Markdown audit report."""
    doc = report["document"]
    stats = report["stats"]
    lines: list[str] = []

    lines.append(f"# Zayn Extraction Audit — {doc.get('title', '')}")
    lines.append("")
    lines.append(f"- **Source PDF:** `{doc.get('source_path', '')}`")
    lines.append(f"- **Parser:** {doc.get('parser', 'pymupdf')}")
    lines.append(f"- **Generated:** {report['generated_at']}")
    lines.append("")

    lines.append("## Summary")
    lines.append("")
    lines.append("| Metric | Value |")
    lines.append("| --- | --- |")
    lines.append(f"| Pages | {stats['page_count']} |")
    lines.append(f"| Blocks | {stats['block_count']} |")
    lines.append(f"| Segments | {stats['segment_count']} |")
    lines.append(f"| Avg segments / page | {stats['avg_segments_per_page']} |")
    lines.append(f"| Avg characters / page | {stats['avg_chars_per_page']} |")
    lines.append(f"| Replacement/control char ratio | "
                 f"{stats['weird_char_ratio'] * 100:.2f}% |")
    langs = stats["language_counts"]
    lines.append(f"| Segments — English | {langs['english']} |")
    lines.append(f"| Segments — Arabic | {langs['arabic']} |")
    lines.append(f"| Segments — unknown | {langs['unknown']} |")
    lines.append("")

    lines.append("## Warnings")
    lines.append("")
    if report["warnings"]:
        for warning in report["warnings"]:
            lines.append(f"- {warning}")
    else:
        lines.append("No extraction warnings.")
    lines.append("")

    lines.append("## Per-page extraction")
    lines.append("")
    lines.append("| Page | Blocks | Segments | Text chars | Edge blocks |")
    lines.append("| --- | --- | --- | --- | --- |")
    for row in report["pages"]:
        lines.append(
            f"| {row['page_number']} | {row['block_count']} | "
            f"{row['segment_count']} | {row['text_chars']} | "
            f"{row['edge_block_count']} |")
    lines.append("")

    lines.append("## Suspected repeated headers / footers")
    lines.append("")
    if report["repeated_headers_footers"]:
        for item in report["repeated_headers_footers"]:
            lines.append(
                f"- \"{_preview(item['text'], 70)}\" — on "
                f"{item['page_count']} pages")
    else:
        lines.append("None detected.")
    lines.append("")

    lines.append("## Suspected page numbers")
    lines.append("")
    if report["page_number_candidates"]:
        for item in report["page_number_candidates"]:
            lines.append(
                f"- \"{item['text']}\" — page {item['page_number']}")
    else:
        lines.append("None detected.")
    lines.append("")

    if report["repeated_short_segments"]:
        lines.append("## Repeated short segments")
        lines.append("")
        for item in report["repeated_short_segments"]:
            lines.append(
                f"- \"{_preview(item['text'], 60)}\" — ×{item['count']}")
        lines.append("")

    lines.append("## Margin / filter simulation")
    lines.append("")
    sim = report["margin_simulation"]
    if sim is None:
        lines.append(
            "Not requested (pass `--top/--bottom/--left/--right` or "
            "`--apply-default-filters`).")
    else:
        area = sim["settings"]["reading_area"]
        lines.append(
            f"- Reading Area: enabled={area['enabled']}, "
            f"top={area['top_percent']}%, bottom={area['bottom_percent']}%, "
            f"left={area['left_percent']}%, right={area['right_percent']}%")
        lines.append(
            f"- Default text/layout filters applied: "
            f"{sim['applied_default_filters']}")
        lines.append(
            f"- Segments before: {sim['segment_count_before']} → after: "
            f"{sim['segment_count_after']} "
            f"(skipped {sim['skipped_segment_count']})")
        if sim["skip_reasons"]:
            reasons = ", ".join(
                f"{key}: {value}"
                for key, value in sim["skip_reasons"].items())
            lines.append(f"- Skip reasons: {reasons}")
    lines.append("")

    if report["sample_segments"]:
        lines.append(f"## Segment previews (first {len(report['sample_segments'])})")
        lines.append("")
        for index, seg in enumerate(report["sample_segments"], start=1):
            lines.append(
                f"{index}. `[{seg['id']}]` ({seg['language']}) "
                f"{_preview(seg['text'])}")
        lines.append("")

    if report["arabic_segments"]:
        lines.append("## Arabic segment previews")
        lines.append("")
        for seg in report["arabic_segments"]:
            lines.append(f"- `[{seg['id']}]` {_preview(seg['text'])}")
        lines.append("")

    rec = report["recommendation"]
    lines.append("## Recommendation")
    lines.append("")
    lines.append(f"**{rec['verdict']}**")
    lines.append("")
    lines.append(rec["reason"])
    lines.append("")

    return "\n".join(lines)


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def _repo_rel(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(REPO_ROOT.resolve()))
    except ValueError:
        return str(path)


def _resolve_output_dir(args: argparse.Namespace) -> Path:
    output_dir = Path(args.output_dir)
    if not output_dir.is_absolute():
        output_dir = (Path.cwd() / output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    return output_dir


def run_audit(pdf_path: Path, args: argparse.Namespace) -> tuple[Path, Path]:
    """Parse, audit, and write the Markdown + JSON reports. Returns their paths."""
    parsed = parse_pdf(pdf_path, parser=getattr(args, "parser", PARSER_PYMUPDF))
    report = build_report(parsed, args)

    output_dir = _resolve_output_dir(args)
    stem = pdf_path.stem
    md_path = output_dir / f"{stem}__audit.md"
    json_path = output_dir / f"{stem}__audit.json"
    md_path.write_text(render_markdown(report), encoding="utf-8")
    json_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return md_path, json_path


def run_comparison(pdf_path: Path, args: argparse.Namespace) -> tuple[Path, Path]:
    """Parse with PyMuPDF and Docling, write a side-by-side comparison report."""
    comparison: dict = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source_path": str(pdf_path),
        "parsers": {},
    }
    for parser_name in (PARSER_PYMUPDF, PARSER_DOCLING):
        try:
            report = build_report(
                parse_pdf(pdf_path, parser=parser_name), args)
            comparison["parsers"][parser_name] = {
                "ok": True,
                "page_count": report["stats"]["page_count"],
                "block_count": report["stats"]["block_count"],
                "segment_count": report["stats"]["segment_count"],
                "avg_chars_per_page": report["stats"]["avg_chars_per_page"],
                "repeated_headers_footers":
                    len(report["repeated_headers_footers"]),
                "recommendation": report["recommendation"]["verdict"],
                "sample_segments": report["sample_segments"][:3],
            }
        except ParserError as exc:
            comparison["parsers"][parser_name] = {"ok": False,
                                                  "error": str(exc)}

    output_dir = _resolve_output_dir(args)
    stem = pdf_path.stem
    md_path = output_dir / f"{stem}__compare.md"
    json_path = output_dir / f"{stem}__compare.json"
    md_path.write_text(
        render_comparison_markdown(comparison), encoding="utf-8")
    json_path.write_text(
        json.dumps(comparison, ensure_ascii=False, indent=2), encoding="utf-8")
    return md_path, json_path


def render_comparison_markdown(comparison: dict) -> str:
    """Render a small side-by-side PyMuPDF vs Docling comparison report."""
    esc = html.escape
    lines: list[str] = []
    lines.append("# Zayn Parser Comparison — PyMuPDF vs Docling")
    lines.append("")
    lines.append(f"- **Source PDF:** `{comparison['source_path']}`")
    lines.append(f"- **Generated:** {comparison['generated_at']}")
    lines.append("")

    parsers = comparison["parsers"]
    ok_parsers = [p for p in (PARSER_PYMUPDF, PARSER_DOCLING)
                  if parsers.get(p, {}).get("ok")]

    lines.append("## Summary")
    lines.append("")
    lines.append("| Metric | PyMuPDF | Docling |")
    lines.append("| --- | --- | --- |")

    def cell(parser_name: str, key: str) -> str:
        info = parsers.get(parser_name, {})
        return str(info.get(key, "—")) if info.get("ok") else "—"

    for label, key in (
        ("Pages", "page_count"),
        ("Blocks", "block_count"),
        ("Segments", "segment_count"),
        ("Avg chars / page", "avg_chars_per_page"),
        ("Repeated header/footer candidates", "repeated_headers_footers"),
        ("Recommendation", "recommendation"),
    ):
        lines.append(
            f"| {label} | {cell(PARSER_PYMUPDF, key)} | "
            f"{cell(PARSER_DOCLING, key)} |")
    lines.append("")

    for parser_name in (PARSER_PYMUPDF, PARSER_DOCLING):
        info = parsers.get(parser_name, {})
        lines.append(f"## {parser_name}")
        lines.append("")
        if not info.get("ok"):
            lines.append(f"Parser unavailable / failed: {esc(info.get('error', ''))}")
            lines.append("")
            continue
        lines.append("First segments:")
        for seg in info.get("sample_segments", []):
            lines.append(
                f"- `[{seg['id']}]` ({seg['language']}) "
                f"{esc(_preview(seg['text']))}")
        lines.append("")

    if len(ok_parsers) < 2:
        lines.append("> Only one parser produced a result — the comparison is "
                     "partial. See the unavailable parser's note above.")
        lines.append("")
    return "\n".join(lines)


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Audit a PDF's extraction quality (PyMuPDF or Docling).")
    parser.add_argument("pdf_path", help="Path to the PDF file to audit.")
    parser.add_argument("--parser", default=PARSER_PYMUPDF, choices=VALID_PARSERS,
                        help="Parser backend to audit with (default: pymupdf).")
    parser.add_argument("--compare-parsers", action="store_true",
                        dest="compare_parsers",
                        help="Audit with PyMuPDF and Docling and compare them.")
    parser.add_argument("--top", type=float, default=0.0,
                        help="Top Reading Area margin percent to simulate.")
    parser.add_argument("--bottom", type=float, default=0.0,
                        help="Bottom Reading Area margin percent to simulate.")
    parser.add_argument("--left", type=float, default=0.0,
                        help="Left Reading Area margin percent to simulate.")
    parser.add_argument("--right", type=float, default=0.0,
                        help="Right Reading Area margin percent to simulate.")
    parser.add_argument("--apply-default-filters", action="store_true",
                        dest="apply_default_filters",
                        help="Also simulate the default text/layout filters.")
    parser.add_argument("--sample-segments", type=int, default=20,
                        dest="sample_segments",
                        help="How many segment previews to include (default 20).")
    parser.add_argument("--output-dir", default=str(DEFAULT_AUDIT_DIR),
                        dest="output_dir",
                        help="Directory for the audit reports.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    pdf_path = Path(args.pdf_path)
    if not pdf_path.exists():
        print(f"ERROR: PDF not found: {pdf_path}")
        return 1

    try:
        if args.compare_parsers:
            md_path, json_path = run_comparison(pdf_path, args)
            print(f"Compared parsers: {pdf_path}")
        else:
            md_path, json_path = run_audit(pdf_path, args)
            print(f"Audited ({args.parser}): {pdf_path}")
    except ParserError as exc:
        print(f"ERROR: {exc}")
        return 1
    except Exception as exc:  # noqa: BLE001 - report cleanly
        print(f"ERROR: audit failed for {pdf_path}: "
              f"{type(exc).__name__}: {exc}")
        return 1

    print(f"Markdown report: {_repo_rel(md_path)}")
    print(f"JSON report:     {_repo_rel(json_path)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
