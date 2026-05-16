"""Tests for Assistant context building."""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.assistant.context_builder import build_context

def test_context_builder():
    segments = [
        {"id": f"s{i}", "original_text": f"Segment {i} text."}
        for i in range(20)
    ]
    
    # Mode summarize without active segment gets start of doc
    context, ids, retrieved = build_context(segments, document_id="doc_1", mode="summarize")
    assert "s0" in ids
    assert "s1" in ids
    
    # Ask mode with active segment targets neighborhood
    context, ids, retrieved = build_context(segments, document_id="doc_1", active_segment_id="s10", mode="ask")
    assert "s5" in ids  # 5 before
    assert "s10" in ids # the active one
    assert "s15" in ids # 5 after
    assert "s18" in ids # 8 after
    assert "s19" not in ids # max 8 after, so it shouldn't be included (10+8 = 18, so range goes up to 19, i.e. index 18)
    
def main() -> int:
    print("Running assistant context tests...")
    test_context_builder()
    print("  PASS  all context tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())