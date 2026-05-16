"""Generate the synthetic two-page test PDF for the PyMuPDF parser spike.

Run from the repo root:

    python3.11 tests/fixtures/make_simple_pdf.py

This fixture exists to test parser SHAPE (document -> pages -> blocks ->
segments), not OCR or typography quality. Arabic text is placed only so the
parser's text extraction can be checked; it is NOT visually shaped or
RTL-correct, which does not matter for parser-shape testing.
"""

from __future__ import annotations

from pathlib import Path

try:
    import pymupdf
except ImportError:  # older PyMuPDF only exposes the legacy ``fitz`` name
    import fitz as pymupdf

OUTPUT_PATH = Path(__file__).parent / "pdfs" / "simple_two_page_test.pdf"

# Fonts with Arabic coverage. Arial Unicode also covers Latin, so the whole
# fixture is drawn with it. The first existing path wins.
ARABIC_FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
]

HEADER = "Zayn Sample Document"  # repeated on both pages

PAGE1_TITLE = "The Concept of Hijrah"
PAGE1_BODY = (
    "The word hijrah refers to migration. In Arabic, migration is written as:\n\n"
    "الهجرة\n\n"
    "The term tawhid means the oneness of God. Scholars have studied "
    "the hijrah for many centuries. This paragraph exists only to exercise "
    "the parser."
)
PAGE2_BODY = (
    "The second page continues the sample text. It contains an Arabic "
    "greeting:\n\n"
    "السلام عليكم\n\n"
    "The term tawhid appears here again. Parsing this "
    "document should produce several blocks and many segments. This is the "
    "final sentence of the test document."
)


def find_font() -> str:
    """Return the first available Arabic-capable font path."""
    for candidate in ARABIC_FONT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    raise FileNotFoundError(
        "No Arabic-capable font found. Tried: "
        + ", ".join(ARABIC_FONT_CANDIDATES))


def make_pdf(output_path: Path, font_path: str) -> None:
    """Write the two-page synthetic fixture PDF."""
    doc = pymupdf.open()
    doc.set_metadata({"title": HEADER})
    font_alias = "AU"  # alias for the embedded Arial Unicode font

    pages = [(PAGE1_TITLE, PAGE1_BODY), (None, PAGE2_BODY)]
    for page_number, (title, body) in enumerate(pages, start=1):
        page = doc.new_page()  # default US Letter, 612 x 792 pt
        page.insert_text((72, 54), HEADER, fontsize=10,
                         fontname=font_alias, fontfile=font_path)
        top = 96.0
        if title:
            page.insert_text((72, top), title, fontsize=18,
                             fontname=font_alias, fontfile=font_path)
            top += 36.0
        page.insert_textbox(pymupdf.Rect(72, top, 540, 680), body,
                            fontsize=12, fontname=font_alias,
                            fontfile=font_path)
        page.insert_text((72, 740), f"Page {page_number}", fontsize=10,
                         fontname=font_alias, fontfile=font_path)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(output_path))
    doc.close()


def main() -> int:
    try:
        font_path = find_font()
    except FileNotFoundError as exc:
        print(f"ERROR: {exc}")
        return 1
    make_pdf(OUTPUT_PATH, font_path)
    print(f"Created fixture: {OUTPUT_PATH}")
    print(f"Used font: {font_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
