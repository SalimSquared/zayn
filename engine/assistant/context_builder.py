"""Context builder for Zayn Assistant.

Builds a limited context window from the document segments, and uses
full-text retrieval for 'ask' queries if requested.
"""

from __future__ import annotations

from engine.db.repository import search_document_segments

# Safe character limit for the context block
MAX_CONTEXT_CHARS = 10000

def build_context(
    segments: list[dict],
    document_id: str,
    active_segment_id: str | None = None,
    mode: str = "ask",
    question: str | None = None
) -> tuple[str, list[str], list[str]]:
    """Build a context string from a list of document segments.
    
    Returns:
        (context_text, list_of_segment_ids_included, list_of_retrieved_ids)
    """
    if not segments:
        return "", [], []
        
    target_index = 0
    if active_segment_id:
        for idx, seg in enumerate(segments):
            if seg.get("id") == active_segment_id:
                target_index = idx
                break
                
    context_pieces = []
    included_ids = []
    retrieved_ids = []
    current_chars = 0
    
    # Track added IDs to deduplicate
    seen_ids = set()
    
    def add_segment(seg_id: str, text: str, page_number: int | str = ""):
        nonlocal current_chars
        if seg_id in seen_ids:
            return True
            
        piece_len = len(text) + 30
        if current_chars + piece_len > MAX_CONTEXT_CHARS:
            return False
            
        page_str = f" [Page {page_number}]" if page_number else ""
        context_pieces.append(f"[{seg_id}]{page_str} {text}")
        included_ids.append(seg_id)
        seen_ids.add(seg_id)
        current_chars += piece_len
        return True

    # 1. Retrieval context (if asking a question)
    retrieval_modes = {
        "ask",
        "teach",
        "drill",
        "source_check",
        "notes",
        "driving_lecture",
    }
    if mode in retrieval_modes and question:
        search_results = search_document_segments(document_id, question, limit=10)
        for res in search_results:
            seg_id = res["segment_id"]
            retrieved_ids.append(seg_id)
            # Find the full segment in the loaded segments to get original text
            # if we wanted, or just use the text from the search result
            text = res.get("text", "")
            if text:
                add_segment(seg_id, text, res.get("page_number", ""))

    # 2. Neighborhood context (if active segment or fallback)
    if mode == "summarize" and not active_segment_id:
        # Just use the beginning of the document
        start_idx = 0
        end_idx = min(len(segments), 30)
    elif mode == "study_questions" and not active_segment_id:
        start_idx = 0
        end_idx = min(len(segments), 30)
    else:
        # Focus around the active segment
        start_idx = max(0, target_index - 5)
        end_idx = min(len(segments), target_index + 8 + 1)
        
    for idx in range(start_idx, end_idx):
        seg = segments[idx]
        seg_id = seg.get("id", "")
        text = seg.get("original_text", "")
        if text:
            if not add_segment(seg_id, text, seg.get("page_number", "")):
                break
        
    return "\n".join(context_pieces), included_ids, retrieved_ids
