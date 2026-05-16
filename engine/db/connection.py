"""Database connection management."""

import sqlite3
from pathlib import Path

# Repo root: engine/db/connection.py -> parents[2]
REPO_ROOT = Path(__file__).parents[2]
DATA_DIR = REPO_ROOT / "data"
DB_PATH = DATA_DIR / "zayn.sqlite3"

def get_connection() -> sqlite3.Connection:
    """Return a configured SQLite connection."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    # Use WAL mode for better concurrency
    conn.execute("PRAGMA journal_mode=WAL")
    # Return dict-like row objects
    conn.row_factory = sqlite3.Row
    return conn
