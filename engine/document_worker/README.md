# engine/document_worker/

Isolated worker process for advanced layout parsing (Docling).

Because Docling requires a different set of ML dependencies (torch, torchvision,
numpy) than our TTS engine (Chatterbox), it cannot be installed in the main Zayn
Python environment.

Instead, we run Docling in a separate environment via a subprocess.

- `docling_worker.py`: The worker script. Takes `--input` (PDF) and `--output` (JSON).

## Setup

See `scripts/setup_docling_worker_env.sh`.