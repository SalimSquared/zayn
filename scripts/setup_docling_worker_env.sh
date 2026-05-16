#!/usr/bin/env bash
set -e

WORKER_ENV="${1:-$HOME/.venvs/zayn-docling}"

echo "Setting up isolated Docling worker environment at: $WORKER_ENV"

python3.11 -m venv "$WORKER_ENV"
source "$WORKER_ENV/bin/activate"

pip install --upgrade pip
pip install -r requirements-docling.txt

echo "============================================================"
echo "Docling worker environment created successfully!"
echo "To enable Docling in Zayn, set the following environment variable:"
echo ""
echo "export ZAYN_DOCLING_PYTHON=\"$WORKER_ENV/bin/python\""
echo "============================================================"