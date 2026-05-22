#!/usr/bin/env python3.11
"""Manual Mistral OCR smoke test.

This is a developer utility, not part of normal Zayn parsing. It reads the API
key from ``MISTRAL_API_KEY`` or ``ZAYN_MISTRAL_API_KEY`` and writes a local JSON
response only when you run it explicitly.

Usage:
    MISTRAL_API_KEY=... python scripts/test_mistral_ocr.py path/to/file.pdf
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

try:
    from mistralai import Mistral
except Exception:
    from mistralai.client import Mistral


def main() -> int:
    parser = argparse.ArgumentParser(description="Run a manual Mistral OCR smoke test.")
    parser.add_argument("pdf_path", help="PDF file to send to Mistral OCR.")
    parser.add_argument(
        "--model",
        default=os.environ.get("ZAYN_MISTRAL_OCR_MODEL", "mistral-ocr-latest"),
        help="OCR model to use. Default: mistral-ocr-latest.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Output JSON path. Default: <pdf>.mistral_ocr.json",
    )
    args = parser.parse_args()

    api_key = os.environ.get("MISTRAL_API_KEY") or os.environ.get("ZAYN_MISTRAL_API_KEY")
    if not api_key:
        raise SystemExit("Missing MISTRAL_API_KEY or ZAYN_MISTRAL_API_KEY.")

    pdf_path = Path(args.pdf_path).expanduser().resolve()
    if not pdf_path.exists():
        raise SystemExit(f"File not found: {pdf_path}")

    client = Mistral(api_key=api_key)
    uploaded = client.files.upload(
        file={
            "file_name": pdf_path.name,
            "content": pdf_path.read_bytes(),
        },
        purpose="ocr",
    )
    try:
        signed_url = client.files.get_signed_url(file_id=uploaded.id)
        ocr = client.ocr.process(
            model=args.model,
            document={
                "type": "document_url",
                "document_url": signed_url.url,
            },
        )
    finally:
        try:
            client.files.delete(file_id=uploaded.id)
        except Exception:
            pass

    out_path = args.out or pdf_path.with_suffix(".mistral_ocr.json")
    out_path.write_text(
        json.dumps(ocr.model_dump(), indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"Wrote OCR response JSON: {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
