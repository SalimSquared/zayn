#!/usr/bin/env bash
set -e

if [ -z "$ZAYN_DOCLING_PYTHON" ]; then
  echo "ERROR: ZAYN_DOCLING_PYTHON is not set."
  echo "Please set up the worker environment and set the variable first."
  exit 1
fi

INPUT_PDF="tests/fixtures/pdfs/simple_two_page_test.pdf"
OUTPUT_JSON="data/documents/audits/docling_worker_test.json"

echo "Testing Docling worker..."
echo "Worker Python: $ZAYN_DOCLING_PYTHON"
echo "Input PDF:     $INPUT_PDF"

$ZAYN_DOCLING_PYTHON engine/document_worker/docling_worker.py \
  --input "$INPUT_PDF" \
  --output "$OUTPUT_JSON"

echo "Success! Output written to $OUTPUT_JSON"